import type { TimeScaleEntry } from "@services/time/time-service";

export function computeGameTimeElapsed(
    since: number,
    scaleHistory: TimeScaleEntry[],
    now: number = Date.now(),
): number {
    if (scaleHistory.length === 0) {
        return now - since;
    }

    let elapsed = 0;
    let currentTime = since;

    let activeScale = 1.0;
    for (const entry of scaleHistory) {
        if (entry.timestamp <= since) {
            activeScale = entry.scale;
        } else {
            break;
        }
    }

    for (const entry of scaleHistory) {
        if (entry.timestamp <= since) {
            continue;
        }

        if (entry.timestamp >= now) {
            break;
        }

        const interval = entry.timestamp - currentTime;
        elapsed += interval * activeScale;

        currentTime = entry.timestamp;
        activeScale = entry.scale;
    }

    const remaining = now - currentTime;
    elapsed += remaining * activeScale;

    return Math.max(0, elapsed);
}
