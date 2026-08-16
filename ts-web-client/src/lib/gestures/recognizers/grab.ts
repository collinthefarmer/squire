import { scan } from "rxjs/operators";
import { centroid, distance, angle, subtract, magnitude } from "../transform";
import { defineRecognizer, describe } from "../harness";
import type { Point } from "../transform";
import type { PointerFrame } from "../harness";
import type { Recognizer } from "./recognizer";

export type GrabEvent = {
    phase: "move" | "end";
    translation: Point;
    scale: number;
    rotation: number;
    rotating: boolean;
    scaling: boolean;
    timestamp: number;
};

export type GrabConfig = {
    threshold?: number;
    scaleThreshold?: number;
    rotationThreshold?: number;
    when?: () => boolean;
};

const DEFAULT_THRESHOLD = 10;
const DEFAULT_SCALE_THRESHOLD = 0.05;
const DEFAULT_ROTATION_THRESHOLD = 0.1;

const ROTATION_ACTIVE_EPSILON = 0.05;

const SCALE_ACTIVE_EPSILON = 0.025;

type Transform = { translation: Point; scale: number; rotation: number };
type Geometry = { center: Point; spread: number; angle: number };
type GrabState = {
    ref: Geometry;
    base: Transform;
    output: Transform;
    t: number;
};

const IDENTITY: Transform = { translation: { x: 0, y: 0 }, scale: 1, rotation: 0 };

function geometry(positions: Point[]): Geometry {
    const center = centroid(positions);
    if (positions.length < 2) return { center, spread: 0, angle: 0 };

    return {
        center,
        spread: distance(positions[0]!, positions[1]!),
        angle: angle(positions[0]!, positions[1]!),
    };
}

function grabReducer(state: GrabState, frame: PointerFrame): GrabState {
    const cur = geometry(frame.positions);

    if (frame.kind !== "move") {
        return { ref: cur, base: state.output, output: state.output, t: frame.t };
    }

    const hasSpread = state.ref.spread > 0 && cur.spread > 0;
    const translation = subtract(cur.center, state.ref.center);
    const scaleDelta = hasSpread ? cur.spread / state.ref.spread : 1;
    const rotationDelta = hasSpread ? cur.angle - state.ref.angle : 0;

    return {
        ...state,
        output: {
            translation: {
                x: state.base.translation.x + translation.x,
                y: state.base.translation.y + translation.y,
            },
            scale: state.base.scale * scaleDelta,
            rotation: state.base.rotation + rotationDelta,
        },
        t: frame.t,
    };
}

export function grab(config?: GrabConfig): Recognizer<GrabEvent> {
    const threshold = config?.threshold ?? DEFAULT_THRESHOLD;
    const scaleThreshold = config?.scaleThreshold ?? DEFAULT_SCALE_THRESHOLD;
    const rotationThreshold =
        config?.rotationThreshold ?? DEFAULT_ROTATION_THRESHOLD;

    return defineRecognizer(
        "grab",
        1,
        ({ initial, pointers$ }) => {
            const start = geometry(initial.map((p) => p.start));

            return describe(
                pointers$.pipe(
                    scan(grabReducer, {
                        ref: start,
                        base: IDENTITY,
                        output: IDENTITY,
                        t: 0,
                    }),
                ),
                {
                    decide(s) {
                        const moved = magnitude(s.output.translation) >= threshold;
                        const scaled = Math.abs(s.output.scale - 1) >= scaleThreshold;
                        const rotated = Math.abs(s.output.rotation) >= rotationThreshold;

                        return moved || scaled || rotated ? 1 : null;
                    },

                    toEvent: (s): GrabEvent => ({
                        phase: "move",
                        translation: s.output.translation,
                        scale: s.output.scale,
                        rotation: s.output.rotation,
                        rotating:
                            Math.abs(s.output.rotation - s.base.rotation) >
                            ROTATION_ACTIVE_EPSILON,
                        scaling:
                            Math.abs(s.output.scale / s.base.scale - 1) >
                            SCALE_ACTIVE_EPSILON,
                        timestamp: s.t,
                    }),

                    toEnd: (end, last): GrabEvent => ({
                        ...last,
                        phase: "end",
                        timestamp: end.t,
                    }),
                },
            );
        },
        { absorbs: true, when: config?.when },
    );
}
