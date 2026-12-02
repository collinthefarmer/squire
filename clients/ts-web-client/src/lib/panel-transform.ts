import type { DragEvent, PinchEvent, Point } from "@gestures";

export interface PanelTransformConfig {
    minScale?: number;
    maxScale?: number;
    baseWidth?: number;
    baseHeight?: number;
}

export class PanelTransform {
    private _position: Point = { x: 0, y: 0 };
    private _scale = 1;
    private dragOrigin: Point | null = null;
    private pinchBaseScale: number | null = null;

    private readonly minScale: number;
    private readonly maxScale: number;
    private readonly baseWidth: number;
    private readonly baseHeight: number;

    constructor(config?: PanelTransformConfig) {
        this.minScale = config?.minScale ?? 0.5;
        this.maxScale = config?.maxScale ?? 2.0;
        this.baseWidth = config?.baseWidth ?? 0;
        this.baseHeight = config?.baseHeight ?? 0;
    }

    get position(): Point {
        return this._position;
    }

    set position(value: Point) {
        this._position = { x: value.x, y: value.y };
    }

    get scale(): number {
        return this._scale;
    }

    set scale(value: number) {
        this._scale = Math.min(this.maxScale, Math.max(this.minScale, value));
    }

    get x(): number {
        return this._position.x;
    }

    get y(): number {
        return this._position.y;
    }

    get styles(): Record<string, string> {
        return {
            "--panel-x": `${this._position.x}px`,
            "--panel-y": `${this._position.y}px`,
            "--panel-scale": String(this._scale),
        };
    }

    applyDrag(event: DragEvent, displayScale: number): void {
        if (!this.dragOrigin) {
            this.dragOrigin = { x: this._position.x, y: this._position.y };
        }

        if (event.phase === "move") {
            this._position.x = this.dragOrigin.x + event.delta.x / displayScale;
            this._position.y = this.dragOrigin.y + event.delta.y / displayScale;
        }

        if (event.phase === "end") {
            this.dragOrigin = null;
        }
    }

    applyPinch(event: PinchEvent): void {
        if (this.pinchBaseScale === null) {
            this.pinchBaseScale = this._scale;
        }

        if (event.phase === "move") {
            const prevScale = this._scale;
            this._scale = Math.min(this.maxScale, Math.max(this.minScale, this.pinchBaseScale * event.scale));

            if (this.baseWidth > 0) {
                this._position.x -= this.baseWidth * (this._scale - prevScale) / 2;
            }

            if (this.baseHeight > 0) {
                this._position.y -= this.baseHeight * (this._scale - prevScale) / 2;
            }
        }

        if (event.phase === "end") {
            this.pinchBaseScale = null;
        }
    }
}

export const PANEL_TRANSFORM_CSS = `
.panel-transform {
    left: var(--panel-x, 0px);
    top: var(--panel-y, 0px);
    font-size: calc(1em * var(--panel-scale, 1));
}
`;
