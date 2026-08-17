import { nothing } from "lit-html";
import { AsyncDirective } from "lit-html/async-directive.js";
import { directive, type ElementPart } from "lit-html/directive.js";
import { merge, type Observable, type Subscription } from "rxjs";
import { finalize, ignoreElements, share, tap } from "rxjs/operators";
import { gestures } from "./coordination";
import { pointers$ } from "./pointers";
import type { GestureSource, Recognizer } from "./recognizers/recognizer";

/**
 * Carries the name of the gesture currently recognizing on an element, or is
 * absent when none is. Styling it is the consumer's business — this library
 * ships the signal, not a look.
 */
export const GESTURE_ATTR = "data-gesture";

type ElementBinding = {
    source: GestureSource;
    reflect$: Observable<never>;
    vars: Set<string>;
};

const bindings = new WeakMap<Element, ElementBinding>();

function bindingFor(el: HTMLElement): ElementBinding {
    let binding = bindings.get(el);

    if (!binding) {
        const source = gestures(pointers$(el, { gate: true }));
        const vars = new Set<string>();

        binding = { source, vars, reflect$: reflectAttribute(source, el, vars) };
        bindings.set(el, binding);
    }

    return binding;
}

function reflectAttribute(
    source: GestureSource,
    el: HTMLElement,
    vars: Set<string>,
): Observable<never> {
    return source.active$.pipe(
        tap((name) => {
            clearVars(el, vars);

            if (name === null) {
                el.removeAttribute(GESTURE_ATTR);
                return;
            }

            el.setAttribute(GESTURE_ATTR, name);
        }),
        finalize(() => {
            clearVars(el, vars);
            el.removeAttribute(GESTURE_ATTR);
        }),
        ignoreElements(),
        share(),
    );
}

function writeVars(
    el: HTMLElement,
    vars: Set<string>,
    next: Record<string, string>,
): void {
    for (const [property, value] of Object.entries(next)) {
        el.style.setProperty(property, value);
        vars.add(property);
    }
}

function clearVars(el: HTMLElement, vars: Set<string>): void {
    for (const property of vars) {
        el.style.removeProperty(property);
    }

    vars.clear();
}

class GestureDirective extends AsyncDirective {
    private subscription: Subscription | null = null;
    private element: HTMLElement | null = null;
    private recognizer: Recognizer<unknown> | null = null;
    private handler: ((event: unknown) => void) | null = null;
    private toCssVars: ((event: unknown) => Record<string, string>) | null =
        null;

    override render<T>(
        _recognizer: Recognizer<T>,
        _handler: (event: T) => void,
        _toCssVars?: (event: T) => Record<string, string>,
    ) {
        return nothing;
    }

    override update<T>(
        part: ElementPart,
        [recognizer, handler, toCssVars]: [
            Recognizer<T>,
            (event: T) => void,
            ((event: T) => Record<string, string>)?,
        ],
    ) {
        const el = part.element as HTMLElement;

        this.handler = handler as (event: unknown) => void;
        this.toCssVars =
            (toCssVars as ((event: unknown) => Record<string, string>)) ?? null;

        if (this.subscription && el === this.element) {
            return nothing;
        }

        this.recognizer = recognizer;

        if (el !== this.element) {
            this.teardown();
            this.element = el;
        }

        this.bind();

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

        if (!this.element || !this.recognizer || !this.handler) return;

        const el = this.element;
        const { source, reflect$, vars } = bindingFor(el);

        const gesture$ = source.on(this.recognizer);

        this.subscription = merge(reflect$, gesture$).subscribe((event) => {
            if (this.toCssVars) writeVars(el, vars, this.toCssVars(event));

            this.handler?.(event);
        });
    }

    private teardown(): void {
        this.subscription?.unsubscribe();
        this.subscription = null;
    }
}

const _onGesture = directive(GestureDirective);

export const onGesture = _onGesture as <T>(
    recognizer: Recognizer<T>,
    handler: (event: T) => void,
    toCssVars?: (event: T) => Record<string, string>,
) => ReturnType<typeof _onGesture>;
