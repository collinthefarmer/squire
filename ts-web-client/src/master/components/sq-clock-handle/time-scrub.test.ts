import { test, expect, describe } from "bun:test";
import {
    scrubRate,
    foldCarry,
    CARRY_SEED,
    type TimeScrubConfig,
} from "./time-scrub";

const CONFIG: TimeScrubConfig = {
    deadZone: 16,
    fullRange: 200,
    minRate: 1,
    maxRate: 61,
};

describe("scrubRate", () => {
    test("holds still inside the dead zone", () => {
        expect(scrubRate(0, CONFIG)).toBe(0);
        expect(scrubRate(-16, CONFIG)).toBe(0);
        expect(scrubRate(16, CONFIG)).toBe(0);
    });

    test("dragging up adds time, down subtracts", () => {
        expect(scrubRate(-100, CONFIG)).toBeGreaterThan(0);
        expect(scrubRate(100, CONFIG)).toBeLessThan(0);
    });

    test("is symmetric about the origin", () => {
        expect(scrubRate(-120, CONFIG)).toBe(-scrubRate(120, CONFIG));
    });

    test("just past the dead zone moves at minRate", () => {
        // deadZone + tiny: t ~ 0, speed ~ minRate
        expect(scrubRate(-17, CONFIG)).toBeCloseTo(1, 1);
    });

    test("reaches maxRate at the end of the range and clamps beyond", () => {
        expect(scrubRate(-(16 + 200), CONFIG)).toBeCloseTo(61, 5);
        expect(scrubRate(-1000, CONFIG)).toBeCloseTo(61, 5);
    });

    test("accelerates: rate grows faster than linearly with distance", () => {
        const near = scrubRate(-(16 + 50), CONFIG);
        const far = scrubRate(-(16 + 100), CONFIG);
        // doubling the distance past the dead zone more than doubles the rate
        expect(far - CONFIG.minRate).toBeGreaterThan(2 * (near - CONFIG.minRate));
    });
});

describe("foldCarry", () => {
    test("emits the whole part and holds the fraction back", () => {
        const s = foldCarry(CARRY_SEED, 12.7);
        expect(s.emit).toBe(12);
        expect(s.carry).toBeCloseTo(0.7, 10);
    });

    test("carried fractions accumulate into a later whole millisecond", () => {
        let s = foldCarry(CARRY_SEED, 0.6);
        expect(s.emit).toBe(0);
        s = foldCarry(s, 0.6);
        expect(s.emit).toBe(1);
        expect(s.carry).toBeCloseTo(0.2, 10);
    });

    test("loses nothing across a run of batches", () => {
        const batches = [2.5, 2.5, 2.5, 2.5];
        let state = CARRY_SEED;
        let emitted = 0;
        for (const batch of batches) {
            state = foldCarry(state, batch);
            emitted += state.emit;
        }
        // 10.0 total → 10 emitted, no residual whole millisecond
        expect(emitted).toBe(10);
        expect(state.carry).toBeCloseTo(0, 10);
    });

    test("works symmetrically for negative batches", () => {
        const s = foldCarry(CARRY_SEED, -5.4);
        expect(s.emit).toBe(-5);
        expect(s.carry).toBeCloseTo(-0.4, 10);
    });

    test("does not mutate the seed", () => {
        foldCarry(CARRY_SEED, 9.9);
        expect(CARRY_SEED).toEqual({ emit: 0, carry: 0 });
    });
});
