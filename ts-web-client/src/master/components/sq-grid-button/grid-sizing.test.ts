import { test, expect, describe } from "bun:test";
import { GRID_SIZES } from "@constants/grid";
import { pinchedGridSize, steppedGridSize } from "./grid-sizing";

const FINEST = GRID_SIZES[0]!;
const COARSEST = GRID_SIZES[GRID_SIZES.length - 1]!;

describe("pinchedGridSize", () => {
    test("snaps the scaled baseline to the nearest tiling size", () => {
        expect(pinchedGridSize(120, 1)).toBe(120);
        // 120 * 0.5 = 60, itself a stop.
        expect(pinchedGridSize(120, 0.5)).toBe(60);
        // 120 * 0.3 = 36 → nearest stop is 40.
        expect(pinchedGridSize(120, 0.3)).toBe(40);
    });

    test("can't grow past the coarsest tiling size", () => {
        // Nothing larger than the coarsest stop tiles the frame squarely.
        expect(pinchedGridSize(COARSEST, 2)).toBe(COARSEST);
    });

    test("bottoms out at the finest tiling size", () => {
        expect(pinchedGridSize(120, 0.01)).toBe(FINEST);
    });

    test("reads from the baseline, so a steady factor is idempotent", () => {
        const once = pinchedGridSize(120, 0.55);
        expect(pinchedGridSize(120, 0.55)).toBe(once);
    });
});

describe("steppedGridSize", () => {
    test("moves to the adjacent tiling size", () => {
        expect(steppedGridSize(60, 1)).toBe(120);
        expect(steppedGridSize(60, -1)).toBe(40);
    });

    test("clamps at the ends of the ladder", () => {
        expect(steppedGridSize(COARSEST, 1)).toBe(COARSEST);
        expect(steppedGridSize(FINEST, -1)).toBe(FINEST);
    });

    test("snaps an off-ladder current onto a stop before stepping", () => {
        // 100 is not a stop; nearest is 120, one down is 60.
        expect(steppedGridSize(100, -1)).toBe(60);
    });
});
