import { test, expect, describe } from "bun:test";
import { Subject } from "rxjs";
import { sustain } from "./operators";
import { grab, type GrabEvent } from "./recognizers/grab";
import { fakePointer, gestureOf } from "./gesture-fixture";
import type { PointerStream } from "./pointers";
import type { Recognition } from "./recognizers/recognizer";

type Frame = { timestamp: number; hot: boolean };

function frames(input: Frame[], windowMs: number) {
    const source = new Subject<Frame>();
    const seen: (Frame & { held: boolean })[] = [];

    source
        .pipe(sustain("held", (f) => f.hot, windowMs))
        .subscribe((f) => seen.push(f));

    input.forEach((f) => source.next(f));

    return seen;
}

describe("sustain", () => {
    test("holds the flag through the window after the condition drops", () => {
        const seen = frames(
            [
                { timestamp: 0, hot: false },
                { timestamp: 100, hot: true },
                { timestamp: 300, hot: false },
                { timestamp: 600, hot: false },
            ],
            300,
        );

        expect(seen.map((f) => f.held)).toEqual([false, true, true, false]);
    });

    test("the window is measured from the last true, not the first", () => {
        const seen = frames(
            [
                { timestamp: 0, hot: true },
                { timestamp: 200, hot: true },
                { timestamp: 400, hot: false },
                { timestamp: 600, hot: false },
            ],
            300,
        );

        // 400 is within 300ms of the second true; 600 is not.
        expect(seen.map((f) => f.held)).toEqual([true, true, true, false]);
    });

    test("re-arms when the condition comes back", () => {
        const seen = frames(
            [
                { timestamp: 0, hot: true },
                { timestamp: 1000, hot: false },
                { timestamp: 1100, hot: true },
                { timestamp: 1200, hot: false },
            ],
            300,
        );

        expect(seen.map((f) => f.held)).toEqual([true, false, true, true]);
    });

    test("a zero window is the bare condition", () => {
        const seen = frames(
            [
                { timestamp: 0, hot: true },
                { timestamp: 1, hot: false },
            ],
            0,
        );

        expect(seen.map((f) => f.held)).toEqual([true, false]);
    });

    test("carries the event through untouched", () => {
        const seen = frames([{ timestamp: 42, hot: true }], 300);
        expect(seen[0]).toEqual({ timestamp: 42, hot: true, held: true });
    });

    test("each subscription runs its own window", () => {
        const source = new Subject<Frame>();
        const piped = source.pipe(sustain("held", (f) => f.hot, 300));

        const first: boolean[] = [];
        piped.subscribe((f) => first.push(f.held));

        source.next({ timestamp: 0, hot: true });

        // A later subscriber starts cold — it never saw the true frame.
        const second: boolean[] = [];
        piped.subscribe((f) => second.push(f.held));

        source.next({ timestamp: 100, hot: false });

        expect(first).toEqual([true, true]);
        expect(second).toEqual([false]);
    });
});

describe("Recognizer.pipe", () => {
    /** Drives a grab to a claim and returns its (piped) event stream. */
    function claimGrab(windowMs: number) {
        const added$ = new Subject<PointerStream>();
        const p1 = fakePointer(1, { x: 0, y: 0 });

        const seen: Recognition<GrabEvent & { reshaping: boolean }>[] = [];
        grab()
            .pipe(
                sustain(
                    "reshaping",
                    (e: GrabEvent) => e.scaling || e.rotating,
                    windowMs,
                ),
            )
            .recognize([p1.stream], added$)
            .subscribe((r) => seen.push(r));

        p1.moveTo(20, 0, 0); // claim on one finger

        const events: (GrabEvent & { reshaping: boolean })[] = [];
        gestureOf(seen[0]!).subscribe((e) => events.push(e));

        return { p1, added$, events };
    }

    test("the operator's field rides along on the gesture's events", () => {
        const { p1, added$, events } = claimGrab(300);

        expect(events.at(-1)!.reshaping).toBe(false);

        const p2 = fakePointer(2, { x: 100, y: 0 });
        added$.next(p2.stream);
        p2.moveTo(140, 0, 100); // spread 80 → 120

        expect(events.at(-1)!.scaling).toBe(true);
        expect(events.at(-1)!.reshaping).toBe(true);

        // The second finger lifts: the grab rebases, so `scaling` falls
        // away at once and the window is what carries the flag on.
        p2.lift(140, 0, "up", 150);
        p1.moveTo(30, 0, 200);
        expect(events.at(-1)!.scaling).toBe(false);
        expect(events.at(-1)!.reshaping).toBe(true);

        // 400ms past the last scaling frame, the window has closed.
        p1.moveTo(40, 0, 500);
        expect(events.at(-1)!.reshaping).toBe(false);
    });

    test("a fresh gesture starts with a fresh window", () => {
        const first = claimGrab(300);
        const p2 = fakePointer(2, { x: 100, y: 0 });
        first.added$.next(p2.stream);
        p2.moveTo(140, 0, 100);
        expect(first.events.at(-1)!.reshaping).toBe(true);

        // A second gesture claimed while the first one's window would
        // still be open sees none of it.
        const second = claimGrab(300);
        expect(second.events.at(-1)!.reshaping).toBe(false);
    });
});
