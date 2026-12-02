import { Observable, from, merge, of, race, type OperatorFunction } from "rxjs";
import {
    filter,
    map,
    mergeMap,
    scan,
    shareReplay,
    take,
    takeUntil,
    withLatestFrom,
} from "rxjs/operators";
import type { PointerStream, PointerEnd } from "./pointers";
import type { Point } from "./transform";
import type { Recognition, Recognizer } from "./recognizers/recognizer";

const EMPTY = new Observable<never>((subscriber) => subscriber.complete());

export type PointerFrame =
    | { kind: "add"; positions: Point[]; t: number }
    | { kind: "move"; positions: Point[]; t: number }
    | { kind: "remove"; positions: Point[]; end: PointerEnd; t: number };

export type GestureContext = {
    initial: PointerStream[];
    pointers$: Observable<PointerFrame>;
};

export type RecognizerDescriptor<M, T> = {
    metrics$: Observable<M>;
    decide: (m: M) => number | false | null;
    toEvent: (m: M) => T;
    toEnd?: (end: PointerEnd, last: T) => T;
    usePointerEnd?: boolean;
};

export type RecognizerOptions = {
    absorbs?: boolean;
    when?: () => boolean;
};

export function describe<M, T>(
    metrics$: Observable<M>,
    spec: Omit<RecognizerDescriptor<M, T>, "metrics$">,
): RecognizerDescriptor<M, T> {
    return { metrics$, ...spec };
}

export function defineRecognizer<M, T>(
    name: string,
    touches: number,
    compete: (ctx: GestureContext) => RecognizerDescriptor<M, T> | null,
    options?: RecognizerOptions,
): Recognizer<T> {
    const absorbs = options?.absorbs ?? false;
    const when = options?.when;

    return composable<T>({
        name,
        touches,
        absorbs,
        recognize(pointers, added$) {
            const absorbed$ = absorbs ? added$ ?? EMPTY : EMPTY;
            const pointers$ = pointerFrames(pointers, absorbed$);
            const ended$ = endsBelow(pointers$, touches);

            const descriptor = compete({ initial: pointers, pointers$ });
            if (!descriptor) {
                return of<Recognition<T>>({ claimed: false });
            }

            return raceDecision(descriptor, ended$, when);
        },
    });
}

function composable<T>(recognizer: Omit<Recognizer<T>, "pipe">): Recognizer<T> {
    return {
        ...recognizer,
        pipe: <U>(op: OperatorFunction<T, U>): Recognizer<U> =>
            composable<U>({
                ...recognizer,
                recognize: (pointers, added$) =>
                    recognizer.recognize(pointers, added$).pipe(
                        map(
                            (r): Recognition<U> =>
                                r.claimed
                                    ? { ...r, gesture$: r.gesture$.pipe(op) }
                                    : r,
                        ),
                    ),
            }),
    };
}

function pointerFrames(
    initial: PointerStream[],
    added$: Observable<PointerStream>,
): Observable<PointerFrame> {
    type Change =
        | { kind: "add"; id: number; pos: Point; t: number }
        | { kind: "move"; id: number; pos: Point; t: number }
        | { kind: "remove"; id: number; end: PointerEnd; t: number };

    type State = { members: Map<number, Point>; frame: PointerFrame };

    const changes$ = merge(from(initial), added$).pipe(
        mergeMap((p) =>
            merge(
                of<Change>({ kind: "add", id: p.id, pos: p.start, t: p.startTime }),
                p.move$.pipe(
                    map((sample): Change => ({
                        kind: "move",
                        id: p.id,
                        pos: sample.position,
                        t: sample.t,
                    })),
                ),
                p.end$.pipe(
                    take(1),
                    map((end): Change => ({ kind: "remove", id: p.id, end, t: end.t })),
                ),
            ),
        ),
    );

    return changes$.pipe(
        scan<Change, State>(
            (state, change) => {
                const members = new Map(state.members);

                if (change.kind === "remove") {
                    members.delete(change.id);
                    return {
                        members,
                        frame: {
                            kind: "remove",
                            positions: [...members.values()],
                            end: change.end,
                            t: change.t,
                        },
                    };
                }

                members.set(change.id, change.pos);
                return {
                    members,
                    frame: {
                        kind: change.kind,
                        positions: [...members.values()],
                        t: change.t,
                    },
                };
            },
            {
                members: new Map<number, Point>(),
                frame: { kind: "add", positions: [], t: 0 },
            },
        ),
        map((state) => state.frame),
        shareReplay(1),
    );
}

function endsBelow(
    pointers$: Observable<PointerFrame>,
    touches: number,
): Observable<PointerEnd> {
    return pointers$.pipe(
        filter(
            (f): f is Extract<PointerFrame, { kind: "remove" }> =>
                f.kind === "remove" && f.positions.length < touches,
        ),
        map((f) => f.end),
        take(1),
        shareReplay(1),
    );
}

function raceDecision<M, T>(
    descriptor: RecognizerDescriptor<M, T>,
    ended$: Observable<PointerEnd>,
    when?: () => boolean,
): Observable<Recognition<T>> {
    const { decide, toEvent, toEnd } = descriptor;

    const metrics$ = descriptor.metrics$.pipe(shareReplay(1));

    const decided$ = metrics$.pipe(
        map((m): Recognition<T> | null => {
            const decision = decide(m);
            if (decision === null) return null;
            if (decision === false) return { claimed: false };

            if (when && !when()) return { claimed: false };

            return {
                claimed: true,
                confidence: decision,
                gesture$: gestureStream(m, metrics$, ended$, toEvent, toEnd),
            };
        }),
        filter((r): r is Recognition<T> => r !== null),
        take(1),
    );

    if (descriptor.usePointerEnd) return decided$;

    const rejected$: Observable<Recognition<T>> = ended$.pipe(
        map(() => ({ claimed: false as const })),
    );

    return race(decided$, rejected$);
}

function gestureStream<M, T>(
    firstMetrics: M,
    metrics$: Observable<M>,
    ended$: Observable<PointerEnd>,
    toEvent: (m: M) => T,
    toEnd?: (end: PointerEnd, last: T) => T,
): Observable<T> {
    if (!toEnd) return of(toEvent(firstMetrics));

    const move$ = metrics$.pipe(
        map((m) => toEvent(m)),
        takeUntil(ended$),
        shareReplay(1),
    );

    const end$ = ended$.pipe(
        withLatestFrom(move$),
        map(([end, last]) => toEnd(end, last)),
    );

    return merge(move$, end$);
}
