import { html, type TemplateResult } from "lit-html";
import { classMap } from "lit-html/directives/class-map.js";

import { BaseComponent } from "@components/base-component";
import { onAffordance, onGesture, pinch, tap } from "@gestures";
import { GESTURE_FEEDBACK_STYLES, pinchVars } from "@shared/styles/gesture-feedback";
import { settingsService } from "@master/services";
import { pinchedGridSize, steppedGridSize } from "./grid-sizing";
import gridButtonCss from "./sq-grid-button.css" with { type: "text" };

import type { PinchEvent } from "@gestures";

export class SqGridButton extends BaseComponent {
    private snapping = settingsService.gridSnap;
    private gridSize = settingsService.gridSize;

    private pinchBaseline: number | null = null;

    override connectedCallback(): void {
        super.connectedCallback();
        this.adoptStyles(GESTURE_FEEDBACK_STYLES, gridButtonCss);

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

    private face(): TemplateResult {
        return html`${GRID_ICON}<span class="size">${this.gridSize}</span>`;
    }

    private toggleSnapping(): void {
        settingsService.setGridSnap(!this.snapping);
    }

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

const SIZE_KEYS: Record<string, number> = {
    ArrowUp: 1,
    ArrowRight: 1,
    ArrowDown: -1,
    ArrowLeft: -1,
};

const GRID_ICON = html`
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <line x1="9" y1="4" x2="9" y2="20" />
        <line x1="15" y1="4" x2="15" y2="20" />
        <line x1="4" y1="9" x2="20" y2="9" />
        <line x1="4" y1="15" x2="20" y2="15" />
    </svg>
`;
