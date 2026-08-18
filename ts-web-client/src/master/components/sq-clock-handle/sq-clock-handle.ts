import { html, nothing, type TemplateResult } from "lit-html";
import { styleMap } from "lit-html/directives/style-map.js";
import { animationFrames, interval, Subject, type Subscription } from "rxjs";
import {
    bufferTime,
    filter,
    map,
    pairwise,
    scan,
    takeUntil,
} from "rxjs/operators";

import { BaseComponent } from "@components/base-component";
import { drag, onGesture } from "@gestures";
import { GESTURE_FEEDBACK_STYLES } from "@shared/styles/gesture-feedback";
import { getRemainingTime, formatTime } from "@state/clock-state";
import { resolveX, resolveY, buildTransform } from "@utils/layer-geometry";
import {
    scrubRate,
    foldCarry,
    CARRY_SEED,
    type TimeScrubConfig,
} from "./time-scrub";
import handleCss from "./sq-clock-handle.css" with { type: "text" };

import type { DragEvent } from "@gestures";
import type { ClockState } from "@state/clock-state";

const SCRUB: TimeScrubConfig = {
    deadZone: 16,
    fullRange: 220,
    minRate: 1,
    maxRate: 60,
};

/** How often batched adjustments are emitted while scrubbing. */
const BATCH_MS = 60;

/** How often the readout repaints so a running clock counts down live. */
const TICK_MS = 250;

export interface ClockAdjustIntent {
    delta: number;
}

/**
 * Master-side control for one clock, drawn over the display like a layer
 * handle. A vertical drag scrubs the remaining time: the further from the
 * grab point, the faster it changes, up to add and down to subtract. The
 * element owns no clock state — it emits "clock-adjust" deltas and re-renders
 * from whatever `clock` it is handed back.
 */
export class SqClockHandle extends BaseComponent {
    private _clock: ClockState | null = null;

    private rate = 0;
    private readonly stop$ = new Subject<void>();
    private scrubSub: Subscription | null = null;

    set clock(value: ClockState) {
        this._clock = value;
        this.update();
    }

    override connectedCallback(): void {
        super.connectedCallback();
        this.adoptStyles(handleCss, GESTURE_FEEDBACK_STYLES);

        this.subscribe(interval(TICK_MS), () => {
            const clock = this._clock;
            if (clock && clock.running && !clock.completed) this.update();
        });

        this.update();
    }

    override disconnectedCallback(): void {
        this.stopScrub();
        this.stop$.complete();
        super.disconnectedCallback();
    }

    protected template(): TemplateResult {
        const clock = this._clock;
        if (!clock) return html`${nothing}`;

        const remaining = getRemainingTime(clock);

        const styles: Record<string, string> = {
            zIndex: String(clock.zIndex),
            ...resolveX(clock.position.x),
            ...resolveY(clock.position.y),
        };
        const transform = buildTransform(clock.position, 1, 0);
        if (transform) styles.transform = transform;

        return html`
            <div
                class="handle"
                style=${styleMap(styles)}
                @pointerdown=${(e: PointerEvent) => e.stopPropagation()}
                ${onGesture(drag(), (e: DragEvent) => this.handleDrag(e))}
            >
                <span class="time">${formatTime(remaining)}</span>
                ${this.rate !== 0 ? this.rateBadge() : nothing}
            </div>
        `;
    }

    private rateBadge(): TemplateResult {
        const adding = this.rate > 0;
        const speed = Math.round(Math.abs(this.rate));
        return html`
            <span class="rate ${adding ? "add" : "subtract"}">
                ${adding ? "▲" : "▼"} ×${speed}
            </span>
        `;
    }

    private handleDrag(event: DragEvent): void {
        if (event.phase === "end") {
            this.rate = 0;
            this.stopScrub();
            this.removeAttribute("data-scrubbing");
            this.update();
            return;
        }

        this.setAttribute("data-scrubbing", "");
        this.rate = scrubRate(event.delta.y, SCRUB);
        this.startScrub();
        this.update();
    }

    /**
     * Integrate the live rate over real time (animation frames), batch the
     * accumulated milliseconds every BATCH_MS, and commit each whole delta.
     * `takeUntil(stop$)` sits before `bufferTime`, so ending the drag completes
     * the pre-buffer stream and `bufferTime` flushes its final partial batch —
     * the trailing emit is never dropped.
     */
    private startScrub(): void {
        if (this.scrubSub && !this.scrubSub.closed) return;

        this.scrubSub = animationFrames()
            .pipe(
                pairwise(),
                map(([prev, curr]) => (curr.elapsed - prev.elapsed) * this.rate),
                takeUntil(this.stop$),
                bufferTime(BATCH_MS),
                map((batch) => batch.reduce((sum, ms) => sum + ms, 0)),
                scan(foldCarry, CARRY_SEED),
                map((state) => state.emit),
                filter((delta) => delta !== 0),
            )
            .subscribe((delta) => this.commit(delta));
    }

    private stopScrub(): void {
        this.stop$.next();
        this.scrubSub?.unsubscribe();
        this.scrubSub = null;
    }

    private commit(delta: number): void {
        const clock = this._clock;
        if (!clock) return;

        let adjusted = delta;
        if (adjusted < 0) {
            const floor = -Math.floor(getRemainingTime(clock));
            adjusted = Math.max(adjusted, floor);
        }

        if (adjusted !== 0) this.emit(adjusted);
    }

    private emit(delta: number): void {
        this.dispatchEvent(
            new CustomEvent<ClockAdjustIntent>("clock-adjust", {
                detail: { delta },
                bubbles: true,
                composed: true,
            }),
        );
    }
}
