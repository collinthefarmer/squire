/**
 * Gesture-affordance directive — the *detection* of when a control should
 * advertise a contextual gesture. Presentation is deliberately not here.
 *
 * A control that hosts a *contextual* gesture — one available only in
 * some state, gated by a recognizer's `when` — needs to advertise that
 * gesture when it becomes relevant. This is the presentation peer of
 * `when`: `when` decides whether the gesture fires; this decides when the
 * control should *look* ready for it. It computes that "when" and reflects
 * it as attributes; how it then looks is the control's own stylesheet.
 *
 * It reads two signals and needs no more:
 *
 *   - availability — the same predicate the gesture's `when` reads
 *   - held         — a pointer has stayed down longer than a tap
 *
 * and drives one derived state, `active`:
 *
 *   active = available && (held OR a pulse on availability's rising edge)
 *
 * so both faces of "activated" fall out of the same rule: dwelling on a
 * primed control holds it active; toggling it into availability pulses it
 * active briefly. Gating on `held` — a press that outlives a tap — keeps
 * a quick toggle tap from flashing the affordance; only a deliberate hold
 * or drag summons it.
 *
 * It reflects `data-affords="<gesture>"` while available and
 * `data-affordance-active` while active. The control styles those however
 * it likes — the swell, the mark, and (critically) keeping the growth out
 * of normal flow so it never reflows siblings all live with the control,
 * which is the only layer that knows its own layout. Positioning belongs
 * to the parent; a shared sheet dictating it would only fight the host.
 */

import { nothing } from "lit-html";
import { AsyncDirective } from "lit-html/async-directive.js";
import { directive, type ElementPart } from "lit-html/directive.js";
import { BehaviorSubject, combineLatest, merge, of, timer, type Observable, Subscription } from "rxjs";
import {
    distinctUntilChanged,
    filter,
    map,
    mergeMap,
    pairwise,
    startWith,
    scan,
    switchMap,
    take,
    takeUntil,
} from "rxjs/operators";
import { pointers$ } from "./pointers";
import { DEFAULT_TAP_MAX_DURATION } from "./recognizers/tap";

/** Attribute naming the afforded gesture while it is available. */
export const AFFORDS_ATTR = "data-affords";
/** Attribute present while the control is active (swollen, marked). */
export const AFFORDANCE_ACTIVE_ATTR = "data-affordance-active";

/** How long the rising-edge pulse holds the control active (ms). */
const PULSE_MS = 700;

/**
 * How long a press must last to count as a hold rather than a tap. Tied
 * to the tap recognizer's own ceiling, so "longer than a tap" tracks the
 * tap's definition and the two can't drift apart.
 */
const HOLD_MS = DEFAULT_TAP_MAX_DURATION;

/**
 * True while at least one pointer has stayed down on the element longer
 * than a tap. A press that lifts before HOLD_MS was a tap and contributes
 * nothing; only one that outlives the tap window flips it — so the
 * affordance never flashes on a quick toggle tap. Built from the same
 * capture-aware pointer lifecycle the recognizers use, so a finger that
 * slides off the element still counts as held until it lifts.
 */
function held$(el: HTMLElement): Observable<boolean> {
    return pointers$(el).pipe(
        mergeMap((pointer) =>
            timer(HOLD_MS).pipe(
                takeUntil(pointer.end$),
                mergeMap(() =>
                    merge(of(1), pointer.end$.pipe(take(1), map(() => -1))),
                ),
            ),
        ),
        scan((count, delta) => count + delta, 0),
        map((count) => count > 0),
        startWith(false),
        distinctUntilChanged(),
    );
}

/**
 * A true window opened by each false→true transition of `available$` and
 * closed after PULSE_MS — the "just made available" pulse. Starts closed.
 */
function pulse$(available$: Observable<boolean>): Observable<boolean> {
    return available$.pipe(
        startWith(false),
        pairwise(),
        filter(([prev, next]) => !prev && next),
        switchMap(() => merge(of(true), timer(PULSE_MS).pipe(map(() => false)))),
        startWith(false),
    );
}

class AffordanceDirective extends AsyncDirective {
    private subscription: Subscription | null = null;
    private element: HTMLElement | null = null;
    private gesture = "";

    // Availability arrives as a plain value each render; funnel it into a
    // subject so the reactive graph below can watch it for edges.
    private readonly available$ = new BehaviorSubject<boolean>(false);

    override render(_gesture: string, _available: boolean) {
        return nothing;
    }

    override update(part: ElementPart, [gesture, available]: [string, boolean]) {
        const el = part.element as HTMLElement;
        this.gesture = gesture;
        this.available$.next(available);

        if (el !== this.element) {
            this.teardown();
            this.element = el;
            this.bind();
        }

        return nothing;
    }

    protected override disconnected(): void {
        this.teardown();
    }

    protected override reconnected(): void {
        this.bind();
    }

    private bind(): void {
        this.subscription?.unsubscribe();
        if (!this.element) return;

        const el = this.element;
        const available$ = this.available$.pipe(distinctUntilChanged());

        const active$ = combineLatest([
            held$(el),
            pulse$(available$),
            available$,
        ]).pipe(
            map(([held, pulsing, available]) => available && (held || pulsing)),
            distinctUntilChanged(),
        );

        this.subscription = new Subscription();

        this.subscription.add(
            available$.subscribe((available) => {
                if (available) el.setAttribute(AFFORDS_ATTR, this.gesture);
                else el.removeAttribute(AFFORDS_ATTR);
            }),
        );

        this.subscription.add(
            active$.subscribe((active) =>
                el.toggleAttribute(AFFORDANCE_ACTIVE_ATTR, active),
            ),
        );
    }

    private teardown(): void {
        this.subscription?.unsubscribe();
        this.subscription = null;

        this.element?.removeAttribute(AFFORDS_ATTR);
        this.element?.removeAttribute(AFFORDANCE_ACTIVE_ATTR);
    }
}

/**
 * Advertise a contextual gesture on the element that hosts it. Bind it
 * beside the gesture itself, passing the same availability the gesture's
 * `when` reads:
 *
 *   ${onGesture(pinch({ when: () => this.primed }), (e) => this.onPinch(e), pinchVars)}
 *   ${onAffordance("pinch", this.primed)}
 */
const _onAffordance = directive(AffordanceDirective);

export const onAffordance = _onAffordance as (
    gesture: string,
    available: boolean,
) => ReturnType<typeof _onAffordance>;
