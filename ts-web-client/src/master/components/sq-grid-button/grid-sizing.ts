/**
 * Pure grid-size arithmetic for the grid button — the two ways its cell
 * edge moves, kept DOM-free so they test without the component.
 *
 * Both land on GRID_SIZES, the sizes that tile the display squarely: a
 * pinch snaps its scaled target to the nearest stop, a key step moves to
 * the adjacent one. So a committed size is always a whole-lattice edge,
 * never an arbitrary value that would leave a partial row or column.
 */

import { GRID_SIZES, nearestGridSize } from "@constants/grid";

/**
 * The cell edge a pinch settles on: the size held when the pinch began,
 * scaled by the gesture's cumulative factor, snapped to the nearest tiling
 * stop. Reading from a fixed baseline (not the live size) keeps repeated
 * frames from compounding.
 */
export function pinchedGridSize(baseline: number, scale: number): number {
    return nearestGridSize(baseline * scale);
}

/** The tiling size one stop away, in the given direction (±1). Snaps an
 *  off-ladder current onto the nearest stop first, then steps. */
export function steppedGridSize(current: number, direction: number): number {
    const index = GRID_SIZES.indexOf(nearestGridSize(current));
    const next = Math.min(GRID_SIZES.length - 1, Math.max(0, index + Math.sign(direction)));
    return GRID_SIZES[next] ?? current;
}
