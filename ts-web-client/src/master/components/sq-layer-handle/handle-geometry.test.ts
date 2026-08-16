import { test, expect, describe } from "bun:test";
import { layerId, imageRef } from "@types";
import {
    handleRect,
    snapToGrid,
    snapAngle,
    pointAtAngle,
    rotationGuideRadius,
    rotationTicks,
} from "./handle-geometry";
import type { LayerView } from "@services/layer-service";

const BASE: LayerView = {
    id: layerId("l"),
    imageRef: imageRef("x.png"),
    imageUrl: "img://x.png",
    aspectRatio: "native",
    position: { x: 800, y: 400 },
    scale: 1,
    rotation: 0,
    blendMode: "normal",
    opacity: 1,
    zIndex: 0,
    visible: true,
    effects: [],
};

function view(overrides: Partial<LayerView>): LayerView {
    return { ...BASE, ...overrides };
}

const DIMS = { width: 400, height: 200 };

describe("handleRect", () => {
    test("centres on position + natural/2, sizes by natural * scale", () => {
        const rect = handleRect(view({ scale: 0.5 }), DIMS);
        expect(rect).toEqual({ cx: 800 + 200, cy: 400 + 100, width: 200, height: 100, rotation: 0 });
    });

    test("carries rotation through", () => {
        expect(handleRect(view({ rotation: 30 }), DIMS)?.rotation).toBe(30);
    });

    test("centre is independent of scale (renderer scales about centre)", () => {
        const a = handleRect(view({ scale: 1 }), DIMS)!;
        const b = handleRect(view({ scale: 2 }), DIMS)!;
        expect({ cx: a.cx, cy: a.cy }).toEqual({ cx: b.cx, cy: b.cy });
        expect(b.width).toBe(a.width * 2);
    });

    test("null before the natural size is measured", () => {
        expect(handleRect(view({}), null)).toBeNull();
    });

    test("null for full-bleed layers", () => {
        expect(handleRect(view({ aspectRatio: "cover" }), DIMS)).toBeNull();
    });

    test("null for symbolic (non-numeric) positions", () => {
        expect(handleRect(view({ position: { x: "center", y: "center" } }), DIMS)).toBeNull();
    });

    test("null when image-less", () => {
        expect(handleRect(view({ imageUrl: null }), DIMS)).toBeNull();
    });

    test("still returns a rect for a hidden layer (the ghost handle)", () => {
        expect(handleRect(view({ visible: false }), DIMS)).not.toBeNull();
    });
});

describe("snapToGrid", () => {
    // 400×200 image. At scale 1 the visible corners are the natural box
    // corners: top-left, +400 in x, +200 in y.
    const DIMS = { width: 400, height: 200 };

    test("lands the nearest corner on the nearest grid node", () => {
        // Top-left 810,410 → corners 810/410, 1210/410, 810/610, 1210/610.
        // The bottom-right corner is closest to a node (1200,600), 10px off
        // each way, so the whole box slides by (-10,-10).
        expect(snapToGrid({ x: 810, y: 410 }, DIMS, 120, 1, 0)).toEqual({ x: 800, y: 400 });
    });

    test("a corner already on a node is left where it is", () => {
        // Top-left 800,400 → bottom-right corner 1200,600 is a node already.
        expect(snapToGrid({ x: 800, y: 400 }, DIMS, 120, 1, 0)).toEqual({ x: 800, y: 400 });
    });

    test("the closest corner wins, not the centre", () => {
        // Top-left 700,340 → top-left corner 700,340 snaps to 720,360 (20px
        // each way); no other corner is nearer, so the box slides by (20,20).
        expect(snapToGrid({ x: 700, y: 340 }, DIMS, 120, 1, 0)).toEqual({ x: 720, y: 360 });
    });

    test("uses the scaled box, so the visible corner aligns at any zoom", () => {
        // scale 0.5 → half-extents 100×50, corners 910/460, 1110/460,
        // 910/560, 1110/560. Top-right (1110,460) is closest to (1080,480),
        // 30px in x and 20px in y, so the box slides by (-30,+20).
        expect(snapToGrid({ x: 810, y: 410 }, DIMS, 120, 0.5, 0)).toEqual({ x: 780, y: 430 });
    });

    test("a quarter turn swaps the half-extents, so the turned box snaps", () => {
        // Same input as the first case, turned 90°: the corners are now
        // centre(1010,510) ± (100,200) — 910/310, 1110/310, 910/710,
        // 1110/710. The bottom-right of those is 30px and 10px from the node
        // (1080,720), the nearest any corner comes, so the box slides by
        // (-30,+10) — a different landing than the unturned box's (-10,-10).
        expect(snapToGrid({ x: 810, y: 410 }, DIMS, 120, 1, 90)).toEqual({ x: 780, y: 420 });
    });

    test("the snapped corner's own sides land on grid lines", () => {
        const snapped = snapToGrid({ x: 810, y: 410 }, DIMS, 120, 1, 90);

        // Turned a quarter turn the box measures 200×400 on screen, so its
        // edges sit at centre ± (100,200).
        const cx = snapped.x + DIMS.width / 2;
        const cy = snapped.y + DIMS.height / 2;

        expect((cx + 100) % 120).toBe(0);
        expect((cy + 200) % 120).toBe(0);
    });

    test("a half turn snaps like an upright box — same four corners", () => {
        expect(snapToGrid({ x: 810, y: 410 }, DIMS, 120, 1, 180)).toEqual(
            snapToGrid({ x: 810, y: 410 }, DIMS, 120, 1, 0),
        );
    });

    test("returns integer coordinates for odd natural sizes, scales and angles", () => {
        const odd = { width: 401, height: 201 };
        const snapped = snapToGrid({ x: 800, y: 400 }, odd, 120, 0.5, 37);
        expect(Number.isInteger(snapped.x)).toBe(true);
        expect(Number.isInteger(snapped.y)).toBe(true);
    });
});

describe("snapAngle", () => {
    test("pulls to the nearest detent", () => {
        expect(snapAngle(7, 15)).toBe(0);
        expect(snapAngle(8, 15)).toBe(15);
        expect(snapAngle(23, 15)).toBe(30);
    });

    test("leaves an exact detent untouched", () => {
        expect(snapAngle(45, 15)).toBe(45);
        expect(snapAngle(90, 15)).toBe(90);
    });

    test("detents are absolute, measured from zero", () => {
        // A layer starting at 7° that rotates a hair still snaps to 0/15,
        // not to 7 + a multiple.
        expect(snapAngle(7 + 2, 15)).toBe(15);
    });

    test("quantises negatives and angles past a full turn", () => {
        expect(snapAngle(-22, 15)).toBe(-15);
        expect(snapAngle(-40, 15)).toBe(-45);
        expect(snapAngle(370, 15)).toBe(375);
    });
});

describe("pointAtAngle", () => {
    test("zero degrees is straight up", () => {
        const p = pointAtAngle(100, 0);
        expect(p.x).toBeCloseTo(0);
        expect(p.y).toBeCloseTo(-100);
    });

    test("ninety degrees is to the right (clockwise)", () => {
        const p = pointAtAngle(100, 90);
        expect(p.x).toBeCloseTo(100);
        expect(p.y).toBeCloseTo(0);
    });
});

describe("rotationGuideRadius", () => {
    test("reaches the layer's corner plus a margin", () => {
        // 300×400 → diagonal 500 → half 250, + margin 40.
        expect(rotationGuideRadius({ width: 300, height: 400 }, 40, 540)).toBeCloseTo(290);
    });

    test("caps at the screen bound for an oversized layer", () => {
        expect(rotationGuideRadius({ width: 4000, height: 4000 }, 40, 540)).toBe(540);
    });
});

describe("rotationTicks", () => {
    test("one tick per detent, cardinals every quarter turn", () => {
        const ticks = rotationTicks(100, 15, 0);
        expect(ticks).toHaveLength(24);
        expect(ticks.filter((t) => t.cardinal)).toHaveLength(4);
    });

    test("flags the detent nearest the current heading", () => {
        // 44° rounds to the 45° detent — the third tick (0,15,30,45).
        const ticks = rotationTicks(100, 15, 44);
        const active = ticks.filter((t) => t.active);
        expect(active).toHaveLength(1);
        expect(active[0]).toBe(ticks[3]!);
    });

    test("wraps the active detent past a full turn", () => {
        // 359° rounds to 360 → detent 0, the first tick.
        const ticks = rotationTicks(100, 15, 359);
        expect(ticks[0]!.active).toBe(true);
    });

    test("cardinal ticks reach deeper than minor ticks", () => {
        const ticks = rotationTicks(100, 15, 0);
        const cardinal = ticks.find((t) => t.cardinal)!;
        const minor = ticks.find((t) => !t.cardinal)!;
        // Inner endpoint sits closer to centre for the longer tick.
        expect(Math.hypot(cardinal.x1, cardinal.y1)).toBeLessThan(Math.hypot(minor.x1, minor.y1));
    });
});
