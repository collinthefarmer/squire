import { merge, timer } from "rxjs";
import { map, scan } from "rxjs/operators";
import { centroid, magnitude, subtract } from "../transform";
import { defineRecognizer, describe } from "../harness";
import type { Point } from "../transform";
import type { Recognizer } from "./recognizer";

export type LongPressEvent = {
    position: Point;
    duration: number;
    timestamp: number;
};

export type LongPressConfig = {
    touches?: number;
    duration?: number;
    threshold?: number;
    when?: () => boolean;
};

const DEFAULT_DURATION = 350;
const DEFAULT_THRESHOLD = 10;

type PressState = {
    displacement: number;
    position: Point;
    held: boolean;
    timestamp: number;
};

export function longPress(config?: LongPressConfig): Recognizer<LongPressEvent> {
    const duration = config?.duration ?? DEFAULT_DURATION;
    const threshold = config?.threshold ?? DEFAULT_THRESHOLD;

    return defineRecognizer("long-press", config?.touches ?? 1, ({ initial, pointers$ }) => {
        const origin = centroid(initial.map((p) => p.start));

        const moves$ = pointers$.pipe(
            map((frame): Partial<PressState> => ({
                displacement: Math.max(
                    0,
                    ...frame.positions.map((pos) => magnitude(subtract(pos, origin))),
                ),
                position: centroid(frame.positions),
                timestamp: frame.t,
            })),
        );

        const held$ = timer(duration).pipe(map((): Partial<PressState> => ({ held: true })));

        const metrics$ = merge(moves$, held$).pipe(
            scan<Partial<PressState>, PressState>(
                (state, patch) => ({ ...state, ...patch }),
                { displacement: 0, position: origin, held: false, timestamp: 0 },
            ),
        );

        return describe(metrics$, {
            decide(m) {
                if (m.displacement >= threshold) return false;
                if (m.held) return 1.0;

                return null;
            },

            toEvent: (m): LongPressEvent => ({
                position: m.position,
                duration,
                timestamp: m.timestamp,
            }),
        });
    }, { when: config?.when });
}
