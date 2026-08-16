import { DISPLAY } from "./display";

/**
 * The workspace's snapping parameters — the two detents a grab quantises
 * a layer to.
 *
 * The spatial one, GRID.SIZE, is a cell size in display pixels shared by
 * two readers that must never drift apart: the CSS that *draws* the grid
 * on the editing overlay, and the math that *snaps* a layer's nearest
 * corner to it. The drawing side receives it as the `--grid-size` custom
 * property; the snapping side imports the number. Change it here and both
 * move together.
 *
 * A square cell tiles the fixed display with no partial row or column only
 * at a *common divisor* of its width and height, so the cell edge is not
 * free — it moves between GRID_SIZES, the divisors of 1920×1080 inside the
 * adjustable band. 120 gives the coarsest whole lattice (16×9); the finer
 * stops subdivide it. Both readers take the committed size, so the drawn
 * grid always reaches the frame's edge exactly.
 *
 * The angular one, ROTATION_SNAP_DEGREES, is a rotation detent. It has no
 * CSS counterpart: a snapped angle needs no overlay because the handle's
 * outline already rotates to it, clicking through the detents in view.
 */
export const GRID = {
    /** Cell edge in display px — the default the settings service starts at. */
    SIZE: 120,
    /** Bounds the adjustable band; GRID_SIZES is the divisors within it. */
    MIN: 20,
    MAX: 240,
} as const;

/**
 * Cell edges that tile the display squarely — its common divisors within
 * the adjustable band, ascending. The only sizes at which a square cell
 * fits a whole number of times along both 1920 and 1080, so the grid never
 * spills past the frame. For 1920×1080 / [20,240]: 20, 24, 30, 40, 60, 120.
 */
export const GRID_SIZES: readonly number[] = divisors(gcd(DISPLAY.WIDTH, DISPLAY.HEIGHT))
    .filter((d) => d >= GRID.MIN && d <= GRID.MAX);

/**
 * The tiling size nearest a requested one. Every committed cell edge
 * passes through here, so the grid is always one of GRID_SIZES and always
 * divides the screen evenly.
 */
export function nearestGridSize(value: number): number {
    return GRID_SIZES.reduce((best, size) =>
        Math.abs(size - value) < Math.abs(best - value) ? size : best,
    );
}

function gcd(a: number, b: number): number {
    return b === 0 ? a : gcd(b, a % b);
}

function divisors(n: number): number[] {
    const out: number[] = [];
    for (let d = 1; d <= n; d++) {
        if (n % d === 0) out.push(d);
    }
    return out;
}

/** Rotation detent in degrees — a grab's angle snaps to multiples of this. */
export const ROTATION_SNAP_DEGREES = 15;

/** Adjustable range the settings panel offers for the rotation detent. */
export const ROTATION_SNAP_MIN = 5;
export const ROTATION_SNAP_MAX = 90;
export const ROTATION_SNAP_STEP = 5;
