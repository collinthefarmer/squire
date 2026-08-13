import { test, expect, describe } from "bun:test";
import { GRID } from "@constants/grid";
import { pinchedGridSize, steppedGridSize } from "./grid-sizing";

describe("pinchedGridSize", () => {
    test("scales the baseline by the pinch factor", () => {
        expect(pinchedGridSize(120, 1)).toBe(120);
        expect(pinchedGridSize(120, 1.5)).toBe(180);
    });

    test("quantises to the grid step, so the size stays on clean edges", () => {
        // 120 * 1.04 = 124.8 → nearest 10 is 120.
        expect(pinchedGridSize(120, 1.04)).toBe(120);
        // 120 * 1.1 = 132 → nearest 10 is 130.
        expect(pinchedGridSize(120, 1.1)).toBe(130);
    });

    test("clamps to the adjustable range at both ends", () => {
        expect(pinchedGridSize(120, 0.05)).toBe(GRID.MIN);
        expect(pinchedGridSize(120, 5)).toBe(GRID.MAX);
    });

    test("reads from the baseline, so a steady factor is idempotent", () => {
        const once = pinchedGridSize(120, 1.25);
        expect(pinchedGridSize(120, 1.25)).toBe(once);
    });
});

describe("steppedGridSize", () => {
    test("moves one step in the given direction", () => {
        expect(steppedGridSize(120, 1)).toBe(120 + GRID.STEP);
        expect(steppedGridSize(120, -1)).toBe(120 - GRID.STEP);
    });

    test("clamps at the bounds", () => {
        expect(steppedGridSize(GRID.MAX, 1)).toBe(GRID.MAX);
        expect(steppedGridSize(GRID.MIN, -1)).toBe(GRID.MIN);
    });
});
