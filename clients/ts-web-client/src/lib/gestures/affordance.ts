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

export const AFFORDS_ATTR = "data-affords";
export const AFFORDANCE_ACTIVE_ATTR = "data-affordance-active";

const PULSE_MS = 700;

const HOLD_MS = DEFAULT_TAP_MAX_DURATION;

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

const _onAffordance = directive(AffordanceDirective);

export const onAffordance = _onAffordance as (
    gesture: string,
    available: boolean,
) => ReturnType<typeof _onAffordance>;
