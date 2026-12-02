import { Observable, Subject, concat, merge, of, pipe } from "rxjs";
import type { OperatorFunction } from "rxjs";
import {
    buffer,
    catchError,
    debounceTime,
    distinctUntilChanged,
    filter,
    finalize,
    ignoreElements,
    map,
    mergeMap,
    scan,
    share,
    startWith,
    switchMap,
    take,
    tap,
} from "rxjs/operators";
import { Logger } from "@utils/logger";
import type { PointerStream } from "./pointers";
import type {
    Recognizer,
    Recognition,
    GestureSource,
} from "./recognizers/recognizer";

const CONCURRENT_WINDOW_MS = 50;
const CONFIDENCE_THRESHOLD = 0.5;

const logger = new Logger("gestures");

const EMPTY = new Observable<never>((subscriber) => subscriber.complete());

type ScoredClaim = {
    recognizer: Recognizer<unknown>;
    recognition: Recognition<unknown> & { claimed: true };
    score: number;
};

type CompetitionState = {
    pending: number;
    winner: ScoredClaim | null;
    settled: boolean;
};

type PointerGroup = {
    pointers: PointerStream[];
    candidates: Recognizer<unknown>[];
};

type CompetitionResult = {
    winner: ScoredClaim | null;
    pointers: PointerStream[];
    added$: Subject<PointerStream>;
};

type ResolvedResult = {
    winner: ScoredClaim;
    pointers: PointerStream[];
    added$: Subject<PointerStream>;
};

export function gestures(
    source$: Observable<PointerStream>,
    options?: { concurrentWindowMs?: number },
): GestureSource {
    const windowMs = options?.concurrentWindowMs ?? CONCURRENT_WINDOW_MS;
    const recognizers: Recognizer<unknown>[] = [];

    let absorber: Subject<PointerStream> | null = null;

    const pointerSource$ = source$.pipe(share());

    const free$ = pointerSource$.pipe(
        mergeMap((p) => {
            if (!absorber) return of(p);

            p.capture();
            absorber.next(p);
            return EMPTY;
        }),
        share(),
    );

    const competition$ = free$.pipe(
        buffer(free$.pipe(debounceTime(windowMs))),
        filter((group) => group.length > 0),
        matchCandidates(recognizers),
        raceRecognizers(),
        resolveWinner(),
        tap((resolved) => {
            if (!resolved.winner.recognizer.absorbs) return;

            const channel = resolved.added$;
            absorber = channel;

            for (const p of resolved.pointers.slice(resolved.winner.recognizer.touches)) {
                channel.next(p);
            }

            resolved.winner.recognition.gesture$
                .pipe(
                    ignoreElements(),
                    finalize(() => {
                        if (absorber === channel) absorber = null;
                        channel.complete();
                    }),
                )
                .subscribe();
        }),
        share(),
    );

    return {
        active$: activeGesture(competition$),

        on<T>(recognizer: Recognizer<T>): Observable<T> {
            recognizers.push(recognizer);

            return competition$.pipe(
                claimGesture(recognizer),
                unregisterOnTeardown(recognizer, recognizers),
            );
        },
    };
}

function activeGesture(
    competition$: Observable<ResolvedResult>,
): Observable<string | null> {
    return competition$.pipe(
        switchMap(({ winner }) =>
            concat(
                of(winner.recognizer.name),
                winner.recognition.gesture$.pipe(ignoreElements()),
                of(null),
            ),
        ),
        startWith(null),
        distinctUntilChanged(),
        share(),
    );
}

function claimGesture<T>(
    recognizer: Recognizer<T>,
): OperatorFunction<ResolvedResult, T> {
    return pipe(
        filter(
            ({ winner }: ResolvedResult) => winner.recognizer === recognizer,
        ),
        mergeMap(
            ({ winner }: ResolvedResult) =>
                winner.recognition.gesture$ as Observable<T>,
        ),
    );
}

function unregisterOnTeardown<T>(
    recognizer: Recognizer<T>,
    recognizers: Recognizer<unknown>[],
): OperatorFunction<T, T> {
    return finalize(() => {
        const idx = recognizers.indexOf(recognizer);
        if (idx >= 0) recognizers.splice(idx, 1);
    });
}

function matchCandidates(
    recognizers: Recognizer<unknown>[],
): OperatorFunction<PointerStream[], PointerGroup> {
    return pipe(
        map((pointers: PointerStream[]) => ({
            pointers,
            candidates: recognizers.filter((r) => r.touches <= pointers.length),
        })),
        tap(({ pointers, candidates }) => {
            if (candidates.length === 0) releaseAll(pointers);
        }),
        filter(({ candidates }) => candidates.length > 0),
    );
}

function raceRecognizers(): OperatorFunction<PointerGroup, CompetitionResult> {
    return mergeMap(({ pointers, candidates }) => {
        const added$ = new Subject<PointerStream>();

        const recognitions$ = candidates.map((recognizer) => {
            const given = pointers.slice(0, recognizer.touches);

            return recognizer.recognize(given, added$).pipe(
                take(1),
                map((recognition) => ({ recognizer, recognition })),
            );
        });

        const accumulate = competitionReducer(pointers.length);

        return merge(...recognitions$).pipe(
            scan(accumulate, {
                pending: candidates.length,
                winner: null,
                settled: false,
            }),
            filter((state) => state.settled),
            take(1),
            map((state) => ({ winner: state.winner, pointers, added$ })),
            catchError((error: unknown) => {
                logger.error("recognizer failed during competition", {
                    error: String(error),
                });
                releaseAll(pointers);
                return EMPTY;
            }),
        );
    });
}

function resolveWinner(): OperatorFunction<CompetitionResult, ResolvedResult> {
    return pipe(
        tap(({ winner, pointers }: CompetitionResult) => {
            if (winner) {
                for (const p of pointers) p.capture();
            } else {
                releaseAll(pointers);
            }
        }),
        filter(
            (result: CompetitionResult): result is ResolvedResult =>
                result.winner !== null,
        ),
    );
}

type RecognitionResult = {
    recognizer: Recognizer<unknown>;
    recognition: Recognition<unknown>;
};

function competitionReducer(pointerCount: number) {
    return (
        state: CompetitionState,
        { recognizer, recognition }: RecognitionResult,
    ): CompetitionState => {
        const pending = state.pending - 1;

        if (!recognition.claimed) {
            return { ...state, pending, settled: pending === 0 };
        }

        const score =
            recognition.confidence * (recognizer.touches / pointerCount);

        const winner =
            !state.winner || score > state.winner.score
                ? { recognizer, recognition, score }
                : state.winner;

        const earlyWinner =
            score >= CONFIDENCE_THRESHOLD && recognizer.touches >= pointerCount;

        return { pending, winner, settled: pending === 0 || earlyWinner };
    };
}

function releaseAll(pointers: PointerStream[]): void {
    for (const p of pointers) p.release();
}
