import type { ImagePosition } from "@types";

export const PLACED_LAYER_WIDTH = 268;

const MIN_SCALE = 0.1;
const MAX_SCALE = 5.0;

export interface Placement {
    position: ImagePosition;
    scale: number;
}

export function computeLayerPlacement(
    image: { width: number; height: number },
    center: { x: number; y: number },
    previewSize: number,
): Placement {
    const scale = clamp(previewSize / Math.min(image.width, image.height), MIN_SCALE, MAX_SCALE);

    const position: ImagePosition = {
        x: Math.round(center.x - image.width / 2),
        y: Math.round(center.y - image.height / 2),
    };

    return { position, scale };
}

function clamp(value: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, value));
}
