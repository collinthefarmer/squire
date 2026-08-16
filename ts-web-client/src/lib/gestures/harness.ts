/**
 * Gesture recognizer harness — lifecycle bridge between raw
 * pointer input and recognized gestures.
 *
 * The harness owns everything the recognizer shouldn't think about:
 * the live pointer set, the temporal race (pointers ending before a
 * decision), stream termination, last-known-state tracking for end
 * events, and claim assembly for the coordination layer.
 *
 * The set is exposed as one stream — `pointers$` — of frames carrying
 * the current positions plus what changed (a pointer joined, moved, or
 * left). Positions, the end signal, and (for a rebasing gesture) the
 * membership signal all derive from it. A recognizer that opts into
 * `absorbs` gets a set that grows as the coordination layer feeds it
 * pointers; otherwise the set is exactly its starting pointers.
 *
 * The metrics type M is captured via inference in `describe()`
 * and erased at the `defineRecognizer()` boundary. It never
 * appears in any shared interface.
 */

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

/**
 * A locally built empty stream, standing in for RxJS's `EMPTY`. Bun's HMR
 * dev bundler resolves the barrel's `EMPTY` re-export (an instance const)
 * to `undefined`, so a non-absorbing recognizer's `absorbed$` became
 * `undefined` and `merge(from(initial), undefined)` threw on subscribe.
 * Constructed from the `Observable` class, which does resolve.
 */
const EMPTY = new Observable<never>((subscriber) => subscriber.complete());

/**
 * One tick of the live pointer set: the current positions after a
 * change, tagged with the kind of change. `remove` carries the end of
 * the pointer that left. `t` is the event time that drove the change
 * (DOMHighResTimeStamp, ms) — the sample clock the recognizers stamp
 * their events with, and the basis any downstream velocity differences.
 */
export type PointerFrame =
    | { kind: "add"; positions: Point[]; t: number }
    | { kind: "move"; positions: Point[]; t: number }
    | { kind: "remove"; positions: Point[]; end: PointerEnd; t: number };

/**
 * What the harness hands a recognizer instead of a raw pointer array.
 *
 * - `initial`: the pointers the gesture started with — read for
 *   reference geometry (origin, initial spacing), captured once.
 * - `pointers$`: the live set as a stream of frames.
 */
export type GestureContext = {
    initial: PointerStream[];
    pointers$: Observable<PointerFrame>;
};

export type RecognizerDescriptor<M, T> = {
    metrics$: Observable<M>;
    decide: (m: M) => number | false | null;
    toEvent: (m: M) => T;
    toEnd?: (end: PointerEnd, last: T) => T;
    /**
     * When true, pointer-end events flow into metrics$ instead of
     * auto-rejecting. The recognizer's metrics$ is responsible for
     * including end data, and decide() evaluates it like any other
     * metric. Used by gestures like tap that decide at pointer end.
     */
    usePointerEnd?: boolean;
};

export type RecognizerOptions = {
    /** Grow the set with pointers absorbed while active (default false). */
    absorbs?: boolean;
    /**
     * Availability guard, re-evaluated at the instant the recognizer would
     * claim. Returning false declines the claim, so the gesture stays bound
     * but yields the pointer sequence to any competitor — the switch a
     * component flips to make a gesture contextually (un)available without
     * unbinding it. Default: always available.
     */
    when?: () => boolean;
};

/**
 * Captures the metrics type M via inference from the observable
 * and checks the remaining descriptor fields against it.
 */
export function describe<M, T>(
    metrics$: Observable<M>,
    spec: Omit<RecognizerDescriptor<M, T>, "metrics$">,
): RecognizerDescriptor<M, T> {
    return { metrics$, ...spec };
}

/**
 * Builds a Recognizer from a declarative descriptor. The name is a
 * stable identifier surfaced to styling; the compete callback
 * receives the gesture context and returns a descriptor (or null to
 * reject immediately).
 */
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

/**
 * Gives a recognizer its `pipe`, and gives the same to whatever `pipe`
 * returns, so composition chains.
 *
 * The operator reaches each claim's own `gesture$` rather than a stream
 * flattened across gestures. That placement is the whole point: a
 * stateful operator (a latch, a settling window, a running average)
 * gets one instance per gesture, so nothing it accumulated during one
 * grab can leak into the next.
 */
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

/**
 * The live set as a stream of frames. Every pointer — initial or
 * absorbed — joins at its start (so a new finger is present before it
 * moves), updates on move, and leaves on end. Shared, because absorbed
 * pointers arrive on a hot channel: every consumer must see one set.
 */
function pointerFrames(
    initial: PointerStream[],
    added$: Observable<PointerStream>,
): Observable<PointerFrame> {
    type Change =
        | { kind: "add"; id: number; pos: Point; t: number }
        | { kind: "move"; id: number; pos: Point; t: number }
        | { kind: "remove"; id: number; end: PointerEnd; t: number };

    type State = { members: Map<number, Point>; frame: PointerFrame };

    // Each change carries the event time that produced it: a pointer's
    // start time on add, the move sample's time on move, the end's time
    // on remove. The frame simply inherits it — no accumulation needed.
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

/** The pointer-end that drops the active count below `touches`. */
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

    // Shared so the decision pass and the gesture stream observe the
    // same metrics — and, for a stateful (scan-based) metrics$, the
    // same accumulator. shareReplay also lets the gesture stream, which
    // subscribes just after the claim, replay the claiming metric.
    const metrics$ = descriptor.metrics$.pipe(shareReplay(1));

    const decided$ = metrics$.pipe(
        map((m): Recognition<T> | null => {
            const decision = decide(m);
            if (decision === null) return null;
            if (decision === false) return { claimed: false };

            // The claim is the moment the guard applies: a recognizer that
            // would otherwise claim declines when it reads false, yielding
            // to any competitor still in the running.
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
    // No end mapping → the gesture is a single emission (e.g. tap).
    // Return it directly: tap claims *at* the pointer end, so `ended$`
    // has already fired and a takeUntil path would complete first.
    if (!toEnd) return of(toEvent(firstMetrics));

    // metrics$ is shared and replays its latest, so a subscriber here
    // receives the claiming metric immediately without a startWith.
    // For a continuous gesture `ended$` hasn't fired yet at the claim,
    // so takeUntil doesn't race it.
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
