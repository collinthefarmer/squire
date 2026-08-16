import type { Event } from "@types";
import type { TimeScaleEntry } from "@services/time/time-service";
import { computeGameTimeElapsed } from "./game-time";

export function computeGameTimestamp(
    originalTimestamp: number,
    scaleHistory: TimeScaleEntry[],
    now: number = Date.now(),
): number {
    const gameElapsed = computeGameTimeElapsed(
        originalTimestamp,
        scaleHistory,
        now,
    );
    return now - gameElapsed;
}

export function withGameTimestamp(
    event: Event,
    scaleHistory: TimeScaleEntry[],
    now: number = Date.now(),
): Event {
    return {
        ...event,
        metadata: {
            ...event.metadata,
            gameTimestamp: computeGameTimestamp(
                event.metadata.timestamp,
                scaleHistory,
                now,
            ),
        },
    };
}

export interface RunInterval {
    start: number;
    end: number;
}

export function extractRunIntervals(
    sequence: Event[],
    startTypes: string[],
    pauseTypes: string[],
    autoStartCheck?: (event: Event) => boolean,
): { intervals: RunInterval[]; running: boolean } {
    const intervals: RunInterval[] = [];
    let start: number | null = null;

    for (const event of sequence) {
        if (autoStartCheck && autoStartCheck(event)) {
            start = event.metadata.timestamp;
        } else if (startTypes.includes(event.type)) {
            start = event.metadata.timestamp;
        } else if (pauseTypes.includes(event.type) && start !== null) {
            intervals.push({ start, end: event.metadata.timestamp });
            start = null;
        }
    }

    const running = start !== null;
    if (running) {
        intervals.push({ start: start!, end: Date.now() });
    }

    return { intervals, running };
}

export function sumIntervals(
    intervals: RunInterval[],
    scaleHistory: TimeScaleEntry[],
    respectsScale: boolean,
): number {
    return intervals.reduce(
        (total, { start, end }) =>
            total +
            (respectsScale
                ? computeGameTimeElapsed(start, scaleHistory, end)
                : end - start),
        0,
    );
}
