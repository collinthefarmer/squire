import { DISPLAY } from "./display";

export const GRID = {
    SIZE: 120,
    MIN: 20,
    MAX: 240,
} as const;

export const GRID_SIZES: readonly number[] = divisors(gcd(DISPLAY.WIDTH, DISPLAY.HEIGHT))
    .filter((d) => d >= GRID.MIN && d <= GRID.MAX);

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

export const ROTATION_SNAP_DEGREES = 15;

export const ROTATION_SNAP_MIN = 5;
export const ROTATION_SNAP_MAX = 90;
export const ROTATION_SNAP_STEP = 5;
