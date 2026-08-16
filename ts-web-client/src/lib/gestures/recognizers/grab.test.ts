import { test, expect, describe } from "bun:test";
import { Subject } from "rxjs";
import { grab, type GrabEvent } from "./grab";
import { fakePointer, gestureOf } from "../gesture-fixture";
import type { PointerStream } from "../pointers";
import type { Recognition } from "./recognizer";

describe("grab (escalating manipulation)", () => {
    test("one finger translates; a second adds scale with no jump; lift rebases", () => {
        const added$ = new Subject<PointerStream>();
        const p1 = fakePointer(1, { x: 0, y: 0 });

        const seen: Recognition<GrabEvent>[] = [];
        grab().recognize([p1.stream], added$).subscribe((r) => seen.push(r));

        p1.moveTo(20, 0);
        expect(seen).toHaveLength(1);
        expect(seen[0]!.claimed).toBe(true);

        const events: GrabEvent[] = [];
        let completed = false;
        gestureOf(seen[0]!).subscribe({
            next: (e) => events.push(e),
            complete: () => {
                completed = true;
            },
        });

        expect(events.at(-1)!.translation.x).toBeCloseTo(20);
        expect(events.at(-1)!.scale).toBeCloseTo(1);
        expect(events.at(-1)!.rotating).toBe(false);
        expect(events.at(-1)!.scaling).toBe(false);

        const p2 = fakePointer(2, { x: 100, y: 0 });
        added$.next(p2.stream);
        expect(events.at(-1)!.translation.x).toBeCloseTo(20);
        expect(events.at(-1)!.scale).toBeCloseTo(1);
        expect(events.at(-1)!.scaling).toBe(false);

        p2.moveTo(140, 0);
        expect(events.at(-1)!.scale).toBeCloseTo(1.5);
        expect(events.at(-1)!.scaling).toBe(true);
        expect(events.at(-1)!.rotating).toBe(false);

        p1.lift();
        p2.moveTo(160, 0);
        expect(events.at(-1)!.scale).toBeCloseTo(1.5);
        expect(events.at(-1)!.scaling).toBe(false);
        expect(events.at(-1)!.rotating).toBe(false);
        expect(completed).toBe(false);

        p2.lift();
        expect(completed).toBe(true);
    });

    test("rotating tracks an actual twist, read from the transform", () => {
        const added$ = new Subject<PointerStream>();
        const p1 = fakePointer(1, { x: 0, y: 0 });

        const seen: Recognition<GrabEvent>[] = [];
        grab().recognize([p1.stream], added$).subscribe((r) => seen.push(r));

        p1.moveTo(20, 0);

        const events: GrabEvent[] = [];
        gestureOf(seen[0]!).subscribe((e) => events.push(e));

        const p2 = fakePointer(2, { x: 100, y: 0 });
        added$.next(p2.stream);
        expect(events.at(-1)!.rotating).toBe(false);

        p2.moveTo(20, 100);
        expect(events.at(-1)!.rotating).toBe(true);
        expect(Math.abs(events.at(-1)!.rotation)).toBeCloseTo(Math.PI / 2);
    });

    test("a twist that holds its spread does not read as scaling", () => {
        const added$ = new Subject<PointerStream>();
        const p1 = fakePointer(1, { x: 0, y: 0 });

        const seen: Recognition<GrabEvent>[] = [];
        grab().recognize([p1.stream], added$).subscribe((r) => seen.push(r));

        p1.moveTo(20, 0);

        const events: GrabEvent[] = [];
        gestureOf(seen[0]!).subscribe((e) => events.push(e));

        const p2 = fakePointer(2, { x: 120, y: 0 });
        added$.next(p2.stream);

        p1.moveTo(70, -50);
        p2.moveTo(70, 50);

        expect(events.at(-1)!.scale).toBeCloseTo(1);
        expect(events.at(-1)!.scaling).toBe(false);
        expect(events.at(-1)!.rotating).toBe(true);
    });
});
