import { GRID_SIZES, nearestGridSize } from "@constants/grid";

export function pinchedGridSize(baseline: number, scale: number): number {
    return nearestGridSize(baseline * scale);
}

export function steppedGridSize(current: number, direction: number): number {
    const index = GRID_SIZES.indexOf(nearestGridSize(current));
    const next = Math.min(GRID_SIZES.length - 1, Math.max(0, index + Math.sign(direction)));
    return GRID_SIZES[next] ?? current;
}
