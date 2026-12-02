import { html, svg, nothing, type TemplateResult } from "lit-html";
import { classMap } from "lit-html/directives/class-map.js";
import { styleMap } from "lit-html/directives/style-map.js";

import { BaseComponent } from "@components/base-component";
import { DISPLAY } from "@constants/display";
import { grab, longPress, sustain, onGesture } from "@gestures";
import { GESTURE_FEEDBACK_STYLES, grabVars } from "@shared/styles/gesture-feedback";
import { settingsService } from "@master/services";
import {
    handleRect,
    snapToGrid,
    snapAngle,
    pointAtAngle,
    rotationGuideRadius,
    rotationTicks,
    type HandleRect,
} from "./handle-geometry";
import handleCss from "./sq-layer-handle.css" with { type: "text" };

import type { Observable } from "rxjs";
import type { GrabEvent } from "@gestures";
import type { LayerView } from "@services/layer-service";
import type { ImagePosition } from "@types";

const MIN_SCALE = 0.1;
const MAX_SCALE = 5.0;
const RAD_TO_DEG = 180 / Math.PI;

const SNAP_SETTLE_MS = 150;

type ReshapingGrab = GrabEvent & { reshaping: boolean };

const ROTATION_GUIDE_MARGIN = 40;
const ROTATION_GUIDE_MAX_RADIUS = Math.min(DISPLAY.WIDTH, DISPLAY.HEIGHT) / 2;

export interface LayerTransformIntent {
    position?: ImagePosition;
    scale?: number;
    rotation?: number;
}

export interface LayerVisibilityIntent {
    visible: boolean;
}

export class SqLayerHandle extends BaseComponent {
    private _view: LayerView | undefined;
    private _state$: Observable<LayerView | undefined> | null = null;
    private _displayScale = 1;
    private _natural: { width: number; height: number } | null = null;

    private grabBaseline: {
        x: number;
        y: number;
        scale: number;
        rotation: number;
    } | null = null;

    set state$(value: Observable<LayerView | undefined>) {
        if (value === this._state$) return;

        this._state$ = value;
        this.subscribe(value, (v) => {
            this._view = v;
            this.update();
        });
    }

    set displayScale(value: number) {
        this._displayScale = value;
    }

    override connectedCallback(): void {
        super.connectedCallback();
        this.adoptStyles(handleCss, GESTURE_FEEDBACK_STYLES);
        this.update();
    }

    protected template(): TemplateResult {
        const view = this._view;
        if (!view || !view.imageUrl) return html`${nothing}`;

        const rect = handleRect(view, this._natural);

        return html`
            <img
                class="probe"
                src=${view.imageUrl}
                @load=${this.onProbeLoad}
                alt=""
                aria-hidden="true"
            />
            ${rect
                ? html` ${this.guideTemplate(rect, view.zIndex)}
                      <div
                          class=${classMap({
                              outline: true,
                              ghost: !view.visible,
                          })}
                          style=${styleMap({
                              left: `${rect.cx}px`,
                              top: `${rect.cy}px`,
                              width: `${rect.width}px`,
                              height: `${rect.height}px`,
                              zIndex: String(view.zIndex),
                              transform: `translate(-50%, -50%) rotate(${rect.rotation}deg)`,
                          })}
                          @pointerdown=${(e: PointerEvent) =>
                              e.stopPropagation()}
                          ${view.visible
                              ? onGesture(
                                    grab({ touches: 2 }).pipe(
                                        sustain(
                                            "reshaping",
                                            (e) => e.scaling || e.rotating,
                                            SNAP_SETTLE_MS,
                                        ),
                                    ),
                                    (e: ReshapingGrab) => this.handleGrab(e),
                                    grabVars,
                                )
                              : nothing}
                          ${onGesture(longPress(), () =>
                              this.toggleVisibility(),
                          )}
                      ></div>`
                : nothing}
        `;
    }

    private guideTemplate(rect: HandleRect, zIndex: number): TemplateResult {
        const radius = rotationGuideRadius(
            rect,
            ROTATION_GUIDE_MARGIN,
            ROTATION_GUIDE_MAX_RADIUS,
        );
        const size = radius * 2;
        const ticks = rotationTicks(
            radius,
            settingsService.rotationSnap,
            rect.rotation,
        );
        const needle = pointAtAngle(radius, rect.rotation);

        return html`<svg
            class="rot-guide"
            viewBox="${-radius} ${-radius} ${size} ${size}"
            style=${styleMap({
                left: `${rect.cx}px`,
                top: `${rect.cy}px`,
                width: `${size}px`,
                height: `${size}px`,
                zIndex: String(zIndex),
            })}
            aria-hidden="true"
        >
            <circle class="rot-ring" cx="0" cy="0" r=${radius}></circle>
            <line
                class="rot-needle"
                x1="0"
                y1="0"
                x2=${needle.x}
                y2=${needle.y}
            ></line>
            ${ticks.map(
                (t) => svg`<line
                class=${classMap({ "rot-tick": true, cardinal: t.cardinal, active: t.active })}
                x1=${t.x1} y1=${t.y1} x2=${t.x2} y2=${t.y2}
            ></line>`,
            )}
        </svg>`;
    }

    private onProbeLoad = (e: Event): void => {
        const img = e.target as HTMLImageElement;
        if (
            this._natural?.width === img.naturalWidth &&
            this._natural?.height === img.naturalHeight
        )
            return;

        this._natural = { width: img.naturalWidth, height: img.naturalHeight };
        this.update();
    };

    private handleGrab(event: ReshapingGrab): void {
        const view = this._view;
        if (
            !view ||
            typeof view.position.x !== "number" ||
            typeof view.position.y !== "number"
        )
            return;

        if (event.phase === "end") {
            this.grabBaseline = null;
            this.removeAttribute("data-manipulating");
            this.removeAttribute("data-rotating");
            this.removeAttribute("data-reshaping");
            return;
        }

        this.setAttribute("data-manipulating", "");
        this.toggleAttribute("data-rotating", event.rotating);
        this.toggleAttribute("data-reshaping", event.reshaping);

        if (!this.grabBaseline) {
            this.grabBaseline = {
                x: view.position.x,
                y: view.position.y,
                scale: view.scale,
                rotation: view.rotation,
            };
        }

        const b = this.grabBaseline;

        const raw = {
            x: b.x + event.translation.x / this._displayScale,
            y: b.y + event.translation.y / this._displayScale,
        };

        const {
            gridSnap: snapEnabled,
            gridSize,
            rotationSnap,
        } = settingsService;

        const scale = clamp(b.scale * event.scale, MIN_SCALE, MAX_SCALE);

        const turned = b.rotation + event.rotation * RAD_TO_DEG;
        const rotation = snapEnabled ? snapAngle(turned, rotationSnap) : turned;

        const position =
            snapEnabled && !event.reshaping && this._natural
                ? snapToGrid(raw, this._natural, gridSize, scale, rotation)
                : { x: Math.round(raw.x), y: Math.round(raw.y) };

        this.emit({ position, scale, rotation });
    }

    private emit(detail: LayerTransformIntent): void {
        this.dispatchEvent(
            new CustomEvent("layer-transform", {
                detail,
                bubbles: true,
                composed: true,
            }),
        );
    }

    private toggleVisibility(): void {
        const view = this._view;
        if (!view) return;

        this.dispatchEvent(
            new CustomEvent<LayerVisibilityIntent>("layer-visibility", {
                detail: { visible: !view.visible },
                bubbles: true,
                composed: true,
            }),
        );
    }
}

function clamp(value: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, value));
}
