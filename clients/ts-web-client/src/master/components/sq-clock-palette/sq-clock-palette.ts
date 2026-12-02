import { html, type TemplateResult } from "lit-html";
import { classMap } from "lit-html/directives/class-map.js";
import { map } from "lit-html/directives/map.js";
import { styleMap } from "lit-html/directives/style-map.js";

import { BaseComponent } from "@components/base-component";
import { PanelTransform, PANEL_TRANSFORM_CSS } from "@lib/panel-transform";
import { drag, onGesture, pinch, tap } from "@gestures";
import {
    GESTURE_FEEDBACK_STYLES,
    pinchVars,
} from "@shared/styles/gesture-feedback";
import paletteCss from "./sq-clock-palette.css" with { type: "text" };

import type { DragEvent, PinchEvent, Point } from "@gestures";
import type { ScrubChange } from "../sq-scrub-input";
import type { ClockVisibility, ClockCompletionBehavior } from "@types";

const PANEL_W = 260;
const PANEL_H = 320;

/** Server rejects clocks shorter than this, so the palette must not emit one. */
const MIN_DURATION_MS = 1000;

type DurationPart = "hr" | "min" | "sec";

const DURATION_SEGMENTS: ReadonlyArray<{ part: DurationPart; max: number }> = [
    { part: "hr", max: 99 },
    { part: "min", max: 59 },
    { part: "sec", max: 59 },
];

const VISIBILITY_OPTIONS: ReadonlyArray<{
    value: ClockVisibility;
    label: string;
}> = [
    { value: "always", label: "Always" },
    { value: "dm-only", label: "DM only" },
    { value: "hidden", label: "Hidden" },
];

const COMPLETION_OPTIONS: ReadonlyArray<{
    value: ClockCompletionBehavior;
    label: string;
}> = [
    { value: "persist", label: "Persist" },
    { value: "auto-hide", label: "Hide" },
    { value: "auto-destroy", label: "Destroy" },
];

export interface ClockDraft {
    durationMs: number;
    autoStart: boolean;
    respectTimeScale: boolean;
    visibility: ClockVisibility;
    onComplete: ClockCompletionBehavior;
}

const DEFAULT_DRAFT: ClockDraft = {
    durationMs: 60_000,
    autoStart: false,
    respectTimeScale: true,
    visibility: "always",
    onComplete: "persist",
};

function splitDuration(ms: number): Record<DurationPart, number> {
    const total = Math.floor(ms / 1000);
    return {
        hr: Math.floor(total / 3600),
        min: Math.floor((total % 3600) / 60),
        sec: total % 60,
    };
}

function joinDuration(parts: Record<DurationPart, number>): number {
    return (parts.hr * 3600 + parts.min * 60 + parts.sec) * 1000;
}

export class SqClockPalette extends BaseComponent {
    private draft: ClockDraft = { ...DEFAULT_DRAFT };
    private displayScale = 1;

    private readonly transform = new PanelTransform({
        minScale: 0.5,
        maxScale: 2.0,
        baseWidth: PANEL_W,
        baseHeight: PANEL_H,
    });

    set position(value: Point) {
        this.transform.position = value;
        this.update();
    }

    set scale(value: number) {
        this.displayScale = value;
    }

    override connectedCallback(): void {
        super.connectedCallback();
        this.adoptStyles(
            GESTURE_FEEDBACK_STYLES,
            paletteCss,
            PANEL_TRANSFORM_CSS,
        );
        this.update();
    }

    protected template(): TemplateResult {
        return html`
            <div class="backdrop" @pointerdown=${this.handleBackdropTap}></div>
            ${this.panelTemplate()}
        `;
    }

    private panelTemplate(): TemplateResult {
        return html`
            <div
                class="panel panel-transform"
                @pointerdown=${(e: PointerEvent) => e.stopPropagation()}
                ${onGesture(
                    pinch(),
                    (e: PinchEvent) => this.handlePinch(e),
                    pinchVars,
                )}
                ${onGesture(drag({ touches: 2 }), (e: DragEvent) =>
                    this.handleDrag(e),
                )}
                style=${styleMap(this.transform.styles)}
            >
                <header class="head">New clock</header>
                ${this.durationTemplate()} ${this.togglesTemplate()}
                ${this.field(
                    "Visibility",
                    this.segmented(
                        VISIBILITY_OPTIONS,
                        this.draft.visibility,
                        (v) => this.patch({ visibility: v }),
                    ),
                )}
                ${this.field(
                    "On complete",
                    this.segmented(
                        COMPLETION_OPTIONS,
                        this.draft.onComplete,
                        (v) => this.patch({ onComplete: v }),
                    ),
                )}
                <button
                    class="create"
                    type="button"
                    ?disabled=${this.draft.durationMs < MIN_DURATION_MS}
                    ${onGesture(tap(), () => this.create())}
                >
                    Create clock
                </button>
            </div>
        `;
    }

    private durationTemplate(): TemplateResult {
        const parts = splitDuration(this.draft.durationMs);

        return html`
            <div class="duration" role="group" aria-label="Duration">
                ${map(
                    DURATION_SEGMENTS,
                    (segment) => html`
                        <sq-scrub-input
                            .value=${parts[segment.part]}
                            .min=${0}
                            .max=${segment.max}
                            .step=${1}
                            .pad=${2}
                            .resetValue=${0}
                            .unit=${segment.part}
                            @scrub-change=${(e: CustomEvent<ScrubChange>) =>
                                this.setDurationPart(
                                    segment.part,
                                    e.detail.value,
                                )}
                        ></sq-scrub-input>
                    `,
                )}
            </div>
        `;
    }

    private setDurationPart(part: DurationPart, value: number): void {
        const parts = { ...splitDuration(this.draft.durationMs), [part]: value };
        this.patch({ durationMs: joinDuration(parts) });
    }

    private togglesTemplate(): TemplateResult {
        return html`
            ${this.toggle("Auto-start", this.draft.autoStart, () =>
                this.patch({ autoStart: !this.draft.autoStart }),
            )}
            ${this.toggle(
                "Respect time scale",
                this.draft.respectTimeScale,
                () =>
                    this.patch({
                        respectTimeScale: !this.draft.respectTimeScale,
                    }),
            )}
        `;
    }

    private field(label: string, control: TemplateResult): TemplateResult {
        return html`
            <div class="field">
                <span class="label">${label}</span>
                ${control}
            </div>
        `;
    }

    private toggle(
        label: string,
        value: boolean,
        onToggle: () => void,
    ): TemplateResult {
        return html`
            <div class="row">
                <span class="label">${label}</span>
                <button
                    class=${classMap({ switch: true, on: value })}
                    type="button"
                    role="switch"
                    aria-checked=${value}
                    aria-label=${label}
                    ${onGesture(tap(), onToggle)}
                >
                    <span class="knob"></span>
                </button>
            </div>
        `;
    }

    private segmented<T extends string>(
        options: ReadonlyArray<{ value: T; label: string }>,
        current: T,
        onSelect: (value: T) => void,
    ): TemplateResult {
        return html`
            <div class="segmented" role="group">
                ${map(
                    options,
                    (opt) => html`
                        <button
                            class=${classMap({
                                seg: true,
                                active: opt.value === current,
                            })}
                            type="button"
                            aria-pressed=${opt.value === current}
                            ${onGesture(tap(), () => onSelect(opt.value))}
                        >
                            ${opt.label}
                        </button>
                    `,
                )}
            </div>
        `;
    }

    private patch(changes: Partial<ClockDraft>): void {
        this.draft = { ...this.draft, ...changes };
        this.update();
    }

    private handleDrag(event: DragEvent): void {
        this.transform.applyDrag(event, this.displayScale);
        this.update();
    }

    private handlePinch(event: PinchEvent): void {
        this.transform.applyPinch(event);
        this.update();
    }

    private create(): void {
        if (this.draft.durationMs < MIN_DURATION_MS) return;

        this.dispatchEvent(
            new CustomEvent<ClockDraft>("clock-create", {
                detail: { ...this.draft },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private handleBackdropTap = (e: PointerEvent): void => {
        e.stopPropagation();

        this.dispatchEvent(
            new CustomEvent("dismiss", {
                bubbles: true,
                composed: true,
            }),
        );
    };
}
