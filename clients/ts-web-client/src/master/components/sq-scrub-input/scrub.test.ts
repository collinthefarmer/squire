import { test, expect, describe } from "bun:test";
import { scrubbedValue, type ScrubConfig } from "./scrub";

const CONFIG: ScrubConfig = {
    min: 0,
    max: 59,
    step: 1,
    pixelsPerStep: 8,
};

describe("scrubbedValue", () => {
    test("dragging up raises the value one step per pixelsPerStep", () => {
        expect(scrubbedValue(10, -8, CONFIG)).toBe(11);
        expect(scrubbedValue(10, -24, CONFIG)).toBe(13);
    });

    test("dragging down lowers the value", () => {
        expect(scrubbedValue(10, 8, CONFIG)).toBe(9);
        expect(scrubbedValue(10, 32, CONFIG)).toBe(6);
    });

    test("holds the baseline until a full detent is crossed", () => {
        expect(scrubbedValue(10, -3, CONFIG)).toBe(10);
        expect(scrubbedValue(10, -5, CONFIG)).toBe(11);
    });

    test("clamps to the max", () => {
        expect(scrubbedValue(58, -80, CONFIG)).toBe(59);
    });

    test("clamps to the min", () => {
        expect(scrubbedValue(2, 80, CONFIG)).toBe(0);
    });

    test("respects a step larger than one", () => {
        expect(scrubbedValue(0, -16, { ...CONFIG, step: 5, max: 100 })).toBe(10);
    });

    test("reads from the baseline, so a steady delta is idempotent", () => {
        const once = scrubbedValue(30, -20, CONFIG);
        expect(scrubbedValue(30, -20, CONFIG)).toBe(once);
    });
});
