import type { LayerView } from "@services/layer-service";

export interface HandleRect {
    cx: number;
    cy: number;
    width: number;
    height: number;
    rotation: number;
}

const FULL_BLEED = new Set(["cover", "contain", "fill"]);

const DEG_TO_RAD = Math.PI / 180;

export function handleRect(
    view: LayerView,
    naturalSize: { width: number; height: number } | null,
): HandleRect | null {
    if (!view.imageUrl) return null;
    if (FULL_BLEED.has(view.aspectRatio)) return null;
    if (!naturalSize) return null;

    const { x, y } = view.position;
    if (typeof x !== "number" || typeof y !== "number") return null;

    return {
        cx: x + naturalSize.width / 2,
        cy: y + naturalSize.height / 2,
        width: naturalSize.width * view.scale,
        height: naturalSize.height * view.scale,
        rotation: view.rotation,
    };
}

function nearest(value: number, size: number): number {
    return Math.round(value / size) * size;
}

export function snapToGrid(
    topLeft: { x: number; y: number },
    naturalSize: { width: number; height: number },
    size: number,
    scale: number,
    rotation: number,
): { x: number; y: number } {
    const cx = topLeft.x + naturalSize.width / 2;
    const cy = topLeft.y + naturalSize.height / 2;
    const hx = (naturalSize.width * scale) / 2;
    const hy = (naturalSize.height * scale) / 2;

    const radians = rotation * DEG_TO_RAD;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    const corners = [
        { x: -hx, y: -hy },
        { x: hx, y: -hy },
        { x: -hx, y: hy },
        { x: hx, y: hy },
    ].map((offset) => ({
        x: cx + offset.x * cos - offset.y * sin,
        y: cy + offset.x * sin + offset.y * cos,
    }));

    let move = { dx: 0, dy: 0 };
    let shortest = Infinity;

    for (const corner of corners) {
        const dx = nearest(corner.x, size) - corner.x;
        const dy = nearest(corner.y, size) - corner.y;
        const distance = Math.hypot(dx, dy);

        if (distance < shortest) {
            shortest = distance;
            move = { dx, dy };
        }
    }

    return {
        x: Math.round(topLeft.x + move.dx),
        y: Math.round(topLeft.y + move.dy),
    };
}

export function snapAngle(degrees: number, step: number): number {
    return Math.round(degrees / step) * step;
}

const MINOR_TICK = 0.08;
const CARDINAL_TICK = 0.14;

export interface GuideTick {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    cardinal: boolean;
    active: boolean;
}

export function pointAtAngle(radius: number, degrees: number): { x: number; y: number } {
    const r = degrees * DEG_TO_RAD;
    return { x: radius * Math.sin(r), y: -radius * Math.cos(r) };
}

export function rotationGuideRadius(
    size: { width: number; height: number },
    margin: number,
    max: number,
): number {
    const halfDiagonal = 0.5 * Math.hypot(size.width, size.height);
    return Math.min(halfDiagonal + margin, max);
}

export function rotationTicks(radius: number, step: number, currentDeg: number): GuideTick[] {
    const minor = radius * MINOR_TICK;
    const cardinal = radius * CARDINAL_TICK;
    const activeDetent = (((Math.round(currentDeg / step) * step) % 360) + 360) % 360;

    const ticks: GuideTick[] = [];

    for (let deg = 0; deg < 360; deg += step) {
        const isCardinal = deg % 90 === 0;
        const outer = pointAtAngle(radius, deg);
        const inner = pointAtAngle(radius - (isCardinal ? cardinal : minor), deg);

        ticks.push({
            x1: inner.x,
            y1: inner.y,
            x2: outer.x,
            y2: outer.y,
            cardinal: isCardinal,
            active: deg === activeDetent,
        });
    }

    return ticks;
}
