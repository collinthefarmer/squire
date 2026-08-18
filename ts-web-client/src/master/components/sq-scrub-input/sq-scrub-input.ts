import { html, type TemplateResult } from "lit-html";

import { BaseComponent } from "@components/base-component";
import { drag, onAffordance, onGesture, tap } from "@gestures";
import { GESTURE_FEEDBACK_STYLES, dragVars } from "@shared/styles/gesture-feedback";
import { scrubbedValue, type ScrubConfig } from "./scrub";
import scrubInputCss from "./sq-scrub-input.css" with { type: "text" };

import type { DragEvent } from "@gestures";

const DEFAULT_PIXELS_PER_STEP = 8;

export interface ScrubChange {
    value: number;
}

/**
 * A number field driven by a vertical drag: up raises the bound value, down
 * lowers it. A press resets to `resetValue`. The value is controlled — the
 * element renders whatever `value` it is given and emits "scrub-change" with
 * the requested value; the owner decides what to store and bind back.
 */
export class SqScrubInput extends BaseComponent {
    private _value = 0;
    private _min = 0;
    private _max = 99;
    private _step = 1;
    private _pixelsPerStep = DEFAULT_PIXELS_PER_STEP;
    private _resetValue = 0;
    private _unit = "";
    private _pad = 1;

    private dragBaseline: number | null = null;

    set value(v: number) {
        this._value = v;
        this.update();
    }

    set min(v: number) {
        this._min = v;
    }

    set max(v: number) {
        this._max = v;
    }

    set step(v: number) {
        this._step = v;
    }

    set pixelsPerStep(v: number) {
        this._pixelsPerStep = v;
    }

    set resetValue(v: number) {
        this._resetValue = v;
    }

    set unit(v: string) {
        this._unit = v;
        this.update();
    }

    set pad(v: number) {
        this._pad = v;
        this.update();
    }

    override connectedCallback(): void {
        super.connectedCallback();
        this.adoptStyles(GESTURE_FEEDBACK_STYLES, scrubInputCss);
        this.update();
    }

    protected template(): TemplateResult {
        return html`
            <button
                class="btn"
                role="spinbutton"
                aria-valuenow=${this._value}
                aria-valuemin=${this._min}
                aria-valuemax=${this._max}
                aria-label=${this._unit || "value"}
                @keydown=${this.onKey}
                ${onGesture(tap(), () => this.reset())}
                ${onGesture(drag(), (e: DragEvent) => this.onDrag(e), dragVars)}
                ${onAffordance("drag", true)}
            >
                ${this.face()}
            </button>
        `;
    }

    private face(): TemplateResult {
        const shown = String(this._value).padStart(this._pad, "0");
        return html`
            <span class="value">${shown}</span>
            ${this._unit ? html`<span class="unit">${this._unit}</span>` : null}
        `;
    }

    private config(): ScrubConfig {
        return {
            min: this._min,
            max: this._max,
            step: this._step,
            pixelsPerStep: this._pixelsPerStep,
        };
    }

    private onDrag(event: DragEvent): void {
        if (event.phase === "end") {
            this.dragBaseline = null;
            return;
        }

        if (this.dragBaseline === null) {
            this.dragBaseline = this._value;
        }

        const next = scrubbedValue(
            this.dragBaseline,
            event.delta.y,
            this.config(),
        );

        if (next !== this._value) this.emit(next);
    }

    private reset(): void {
        if (this._value === this._resetValue) return;
        this.emit(this._resetValue);
    }

    private onKey = (event: KeyboardEvent): void => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            this.reset();
            return;
        }

        const direction = STEP_KEYS[event.key];
        if (direction === undefined) return;

        event.preventDefault();
        const next = scrubbedValue(
            this._value,
            -direction * this._pixelsPerStep,
            this.config(),
        );
        if (next !== this._value) this.emit(next);
    };

    private emit(value: number): void {
        this.dispatchEvent(
            new CustomEvent<ScrubChange>("scrub-change", {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
    }
}

const STEP_KEYS: Record<string, number> = {
    ArrowUp: 1,
    ArrowRight: 1,
    ArrowDown: -1,
    ArrowLeft: -1,
};
