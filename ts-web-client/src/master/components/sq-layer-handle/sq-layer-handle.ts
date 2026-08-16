import { html, svg, nothing, type TemplateResult } from "lit-html";
import { classMap } from "lit-html/directives/class-map.js";
import { styleMap } from "lit-html/directives/style-map.js";

import { BaseComponent } from "@components/base-component";
import { DISPLAY } from "@constants/display";
import {
    grab,
    longPress,
    sustain,
    GESTURE_STYLES,
    grabVars,
    onGesture,
} from "@gestures";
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

/**
 * How long a grab keeps its hands off the grid after the last frame that
 * read as scaling or rotating.
 *
 * The grab rebases when a finger leaves, so `scaling` and `rotating` fall
 * away the instant a two-finger resize drops back to one. Snapping
 * straight off that edge would jerk the layer to a node in the same
 * moment the finger lifts; the window lets the hand settle into a plain
 * drag first, and is short enough that the grid is back while the drag is
 * still going.
 */
const SNAP_SETTLE_MS = 300;

/** A grab frame carrying the settling window (see the binding below). */
type ReshapingGrab = GrabEvent & { reshaping: boolean };

/** Gap between the layer's corner and the guide ring, in display px. */
const ROTATION_GUIDE_MARGIN = 40;
/** The ring is capped so it always fits on the display. */
const ROTATION_GUIDE_MAX_RADIUS = Math.min(DISPLAY.WIDTH, DISPLAY.HEIGHT) / 2;

/** Detail of the `layer-transform` event the handle emits upward. */
export interface LayerTransformIntent {
    position?: ImagePosition;
    scale?: number;
    rotation?: number;
}

/** Detail of the `layer-visibility` event the handle emits upward. */
export interface LayerVisibilityIntent {
    visible: boolean;
}

/**
 * A master-only manipulation handle that mirrors one layer's placement
 * and turns a direct grab into live transform intents: one finger moves,
 * a second finger (absorbed mid-gesture) adds scale and rotation.
 *
 * It renders from an injected `LayerView` stream and signals intent
 * through a `layer-transform` CustomEvent; the workspace dispatches. Snap
 * settings it reads straight from the settings service — it needs them
 * only at grab time, so it reads rather than takes them as props. Grid
 * snapping is a moving grab's alone: scale or rotation puts the position
 * back under the finger, and it returns to the grid once the reshaping
 * settles. The rotation detents stay throughout, since those are what a
 * twist is aiming for. It
 * measures the image's natural size with a hidden probe `<img>` (already
 * cached by the display), so it needs no dimension plumbing. Scale and
 * rotation carry no position correction because the renderer transforms
 * about the layer's centre.
 */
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
        this.adoptStyles(handleCss, GESTURE_STYLES);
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
                                    grab().pipe(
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

    /**
     * The rotation dial, centred on the layer and drawn beneath the
     * outline (which renders after it and so paints on top). It does not
     * rotate with the layer — the detent ticks mark absolute headings —
     * while the needle and the highlighted tick track the layer's current
     * angle, so a snap reads as the needle settling onto a tick.
     *
     * Always rendered when the handle has a rectangle; the CSS reveals it
     * only under `:host([data-rotating])`, so its presence is a styling
     * concern the grab handler flips with one attribute — no component
     * state, no render on toggle.
     */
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

        // All three states are reflected onto the host (which lives in the
        // workspace's shadow tree, unlike the recognizer's own data-gesture
        // buried in ours), so pure CSS can react: data-manipulating lights
        // the workspace grid, data-rotating reveals this handle's dial, and
        // data-reshaping dims the grid back down because the layer is not
        // snapping to it for now. Every one of them is stated by the event
        // — nothing to derive, nothing to track: the attribute is the state.
        this.setAttribute("data-manipulating", "");
        this.toggleAttribute("data-rotating", event.rotating);
        this.toggleAttribute("data-reshaping", event.reshaping);

        // Capture the layer's transform at grab start (no "start" phase is
        // emitted) and apply the grab's cumulative transform on top. The
        // baseline stays fixed, so the store echo can't drift.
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

        // Snap settings are read live from the service — the handle needs
        // them only here, at grab time, so it reads rather than subscribes.
        const {
            gridSnap: snapEnabled,
            gridSize,
            rotationSnap,
        } = settingsService;

        // Corner snapping works off the box as it stands on screen, so its
        // size and heading resolve first and the position snaps against
        // them — a layer turned a quarter turn snaps by its turned sides.
        const scale = clamp(b.scale * event.scale, MIN_SCALE, MAX_SCALE);

        // The snapped angle is the value that reaches every display, so it
        // quantises here, not in CSS. Its feedback rides the render loop —
        // the outline rotates to the detent — so no overlay is needed to
        // make it legible.
        const turned = b.rotation + event.rotation * RAD_TO_DEG;
        const rotation = snapEnabled ? snapAngle(turned, rotationSnap) : turned;

        // Snapping quantises the numeric position itself — the value that
        // is broadcast to every display — not just the master's view; a
        // CSS-only snap would leave the displays showing the raw drift.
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

    /** A long-press flips the layer's visibility; the workspace dispatches. */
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
