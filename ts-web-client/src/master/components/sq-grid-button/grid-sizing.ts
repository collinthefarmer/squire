/**
 * Pure grid-size arithmetic for the grid button — the two ways its
 * cell edge moves, kept DOM-free so they test without the component.
 *
 * Both quantise to GRID.STEP and clamp to the adjustable range, so the
 * committed size always lands on a clean cell edge inside bounds — the
 * grid's own quantum — never an arbitrary sub-pixel value.
 */

import { GRID } from "@constants/grid";

function quantise(value: number): number {
    const stepped = Math.round(value / GRID.STEP) * GRID.STEP;
    return Math.min(GRID.MAX, Math.max(GRID.MIN, stepped));
}

/**
 * The cell edge a pinch settles on: the size held when the pinch began,
 * scaled by the gesture's cumulative factor. Because it reads from a
 * fixed baseline (not the live size), repeated frames never compound.
 */
export function pinchedGridSize(baseline: number, scale: number): number {
    return quantise(baseline * scale);
}

/** The cell edge one keyboard step away, in the given direction (±1). */
export function steppedGridSize(current: number, direction: number): number {
    return quantise(current + direction * GRID.STEP);
}
