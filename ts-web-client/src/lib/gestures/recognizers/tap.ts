import { map } from "rxjs/operators";
import { centroid, magnitude, subtract } from "../transform";
import { defineRecognizer, describe } from "../harness";
import type { Point } from "../transform";
import type { Recognizer } from "./recognizer";

export type TapEvent = {
    position: Point;
    duration: number;
    timestamp: number;
};

export type TapConfig = {
    touches?: number;
    maxDuration?: number;
    threshold?: number;
    when?: () => boolean;
};

export const DEFAULT_TAP_MAX_DURATION = 270;
const DEFAULT_TAP_THRESHOLD = 10;

export function tap(config?: TapConfig): Recognizer<TapEvent> {
    const maxDuration = config?.maxDuration ?? DEFAULT_TAP_MAX_DURATION;
    const threshold = config?.threshold ?? DEFAULT_TAP_THRESHOLD;

    return defineRecognizer(
        "tap",
        config?.touches ?? 1,
        ({ initial, pointers$ }) => {
            const origin = centroid(initial.map((p) => p.start));

            const startTime = initial[0]?.startTime ?? 0;

            const metrics$ = pointers$.pipe(
                map((frame) =>
                    frame.kind === "remove"
                        ? {
                              displacement: magnitude(
                                  subtract(frame.end.position, origin),
                              ),
                              position: frame.end.position,
                              ended: true as const,
                              duration: frame.end.t - startTime,
                              reason: frame.end.reason,
                              timestamp: frame.end.t,
                          }
                        : {
                              displacement: Math.max(
                                  ...frame.positions.map((pos) =>
                                      magnitude(subtract(pos, origin)),
                                  ),
                              ),
                              position: centroid(frame.positions),
                              ended: false as const,
                              duration: 0,
                              reason: "up" as "up" | "cancel",
                              timestamp: frame.t,
                          },
                ),
            );

            return describe(metrics$, {
                usePointerEnd: true,

                decide(m) {
                    if (m.displacement >= threshold) return false;
                    if (!m.ended) return null;
                    if (m.reason === "cancel") return false;
                    if (m.duration > maxDuration) return false;
                    return 1.0;
                },

                toEvent: (m): TapEvent => ({
                    position: m.position,
                    duration: m.duration,
                    timestamp: m.timestamp,
                }),
            });
        },
        { when: config?.when },
    );
}
