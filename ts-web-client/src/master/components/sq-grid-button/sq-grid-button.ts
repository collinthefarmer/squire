import { html, type TemplateResult } from "lit-html";
import { classMap } from "lit-html/directives/class-map.js";

import { BaseComponent } from "@components/base-component";
import {
    GESTURE_STYLES,
    onAffordance,
    onGesture,
    pinch,
    pinchVars,
    tap,
} from "@gestures";
import { settingsService } from "@master/services";
import { pinchedGridSize, steppedGridSize } from "./grid-sizing";
import gridButtonCss from "./sq-grid-button.css" with { type: "text" };

import type { PinchEvent } from "@gestures";

/**
 * A button whose gestures are contextual to its own state — the first
 * consumer of the recognizers' `when` guard.
 *
 * Tapping toggles grid snapping on or off. While it is on, pinching the
 * button dials the grid's cell size, and the arrow keys nudge it a step
 * at a time. Turn snapping off and the sizing gestures go with it: the
 * pinch declines to claim (`pinch({ when: () => snapping })`) and the
 * arrows no-op, so a control that can't do anything offers nothing to
 * do. One finger toggles; two fingers size — the split falls out of the
 * touch count, no modes.
 *
 * A container: it reads and writes the master-local settings service
 * directly, the same source the workspace grid and the layer handles
 * read. Nothing here reaches the server or the players.
 */
export class SqGridButton extends BaseComponent {
    private snapping = settingsService.gridSnap;
    private gridSize = settingsService.gridSize;

    /** Grid size held at the pinch's first frame; the scale rides on it. */
    private pinchBaseline: number | null = null;

    override connectedCallback(): void {
        super.connectedCallback();
        this.adoptStyles(GESTURE_STYLES, gridButtonCss);

        this.subscribe(settingsService.gridSnap$, (on) => {
            this.snapping = on;
            this.update();
        });
        this.subscribe(settingsService.gridSize$, (size) => {
            this.gridSize = size;
            this.update();
        });

        this.update();
    }

    protected template(): TemplateResult {
        return html`
            <div class="frame">
                <div class="face spacer" aria-hidden="true">${this.face()}</div>
                <button
                    class=${classMap({
                        face: true,
                        btn: true,
                        on: this.snapping,
                    })}
                    role="switch"
                    aria-checked=${this.snapping}
                    aria-label="Grid snapping — pinch or arrow keys to size"
                    @keydown=${this.onKey}
                    ${onGesture(tap(), () => this.toggleSnapping())}
                    ${onGesture(
                        pinch({ when: () => this.snapping }),
                        (e: PinchEvent) => this.onPinch(e),
                        pinchVars,
                    )}
                    ${onAffordance("pinch", this.snapping)}
                >
                    ${this.face()}
                </button>
            </div>
        `;
    }

    /** The chip's face — the glyph and the current size, shared by the
     *  in-flow spacer (which reserves the slot) and the floating button. */
    private face(): TemplateResult {
        return html`${GRID_ICON}<span class="size">${this.gridSize}</span>`;
    }

    private toggleSnapping(): void {
        settingsService.setGridSnap(!this.snapping);
    }

    /**
     * Scale the grid from the size the pinch opened on. Capturing the
     * baseline once — cleared on the end frame — keeps the cumulative
     * pinch scale from compounding across frames, the same rebasing the
     * layer handle does for a grab.
     */
    private onPinch(event: PinchEvent): void {
        if (event.phase === "end") {
            this.pinchBaseline = null;
            return;
        }

        if (this.pinchBaseline === null) {
            this.pinchBaseline = settingsService.gridSize;
        }

        settingsService.setGridSize(
            pinchedGridSize(this.pinchBaseline, event.scale),
        );
    }

    /** Enter/Space toggles; arrows size — the keyboard peer of the gestures. */
    private onKey = (event: KeyboardEvent): void => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            this.toggleSnapping();
            return;
        }

        if (!this.snapping) return;

        const direction = SIZE_KEYS[event.key];
        if (direction === undefined) return;

        event.preventDefault();
        settingsService.setGridSize(steppedGridSize(this.gridSize, direction));
    };
}

/** Arrow keys that nudge the size, mapped to a step direction. */
const SIZE_KEYS: Record<string, number> = {
    ArrowUp: 1,
    ArrowRight: 1,
    ArrowDown: -1,
    ArrowLeft: -1,
};

/** A 3×3 lattice — the grid the button governs. */
const GRID_ICON = html`
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <line x1="9" y1="4" x2="9" y2="20" />
        <line x1="15" y1="4" x2="15" y2="20" />
        <line x1="4" y1="9" x2="20" y2="9" />
        <line x1="4" y1="15" x2="20" y2="15" />
    </svg>
`;
