# 06 — Typed event factory (chosen direction)

**Design point:** paradigm = concrete component `extends Component<E>(config)`, a generic factory; the base owns the native lifecycle hooks and calls a safe named `connected()` hook, so no subclass writes `connectedCallback` and there is no `super` to forget; reactivity = manual `update()`, auto-batched to one microtask; observable inputs = an `observe` lit-html directive, not a base method; element resources (ResizeObserver, listeners, viewport fit) = an `onMount` directive plus plain helpers, not base methods; events = enforced by the factory's type parameter; role boundary = convention (unaddressed here, composes with a `Container`/`Presentational` pair later).

This is 02's "declare the component's shape, let the base own lifecycle" spirit with the input machinery removed — no manifest, no generated accessors, no `this.inputs` bag. A component declares only its outward event map, as the type argument to the factory: a `static` field cannot be typed against a class's own type parameters, but a generic function can, so `E` binds at the `extends` site and types `emit` at every call — no phantom `events: {}` value, no cast on the parent side.

## How it sits against the Web Component APIs

A custom element is just an `HTMLElement` subclass handed to `customElements.define()`. The factory's anonymous base slots into that prototype chain; the concrete class is still `instanceof HTMLElement`, still `define`-able, still receives native lifecycle. The base is a thin adapter over the platform:

- **Lifecycle.** The platform calls one method per hook — the most-derived. It has no auto-chaining base lifecycle, which is why today's components must call `super.connectedCallback()` and silently lose their setup if they forget. This base removes that hazard by owning `connectedCallback`/`disconnectedCallback` outright and exposing a `protected connected()` and a symmetric `protected onDisconnect()` the subclass may implement. Both native callbacks are closed to the subclass, so the same "forgot `super`" leak cannot reappear on the teardown side: host-level resources acquired in `connected()` (a `setInterval`, a `wakeLock`, a document listener — anything that is not a `subscribe()` or an `onMount` return) release in `onDisconnect()`, never in a hand-written `disconnectedCallback`. Failing to call a hidden `super` is a silent no-op; not implementing a base-called method is either a no-op you chose or a compile error you can't miss.
- **Constructor.** The spec forbids touching attributes/children in the constructor (an element may be created and configured before upgrade). The base does only the one permitted thing there — attach the shadow root. Generating no input accessors sidesteps the upgrade-timing race that sank 02.
- **Shadow DOM + stylesheets** (`attachShadow`, `adoptedStyleSheets`, constructable `CSSStyleSheet`) are native; the base wraps them as a convenience, adopting `config.styles` once in fixed order.
- **Attributes are opted out.** The platform's attribute subsystem (`observedAttributes` / `attributeChangedCallback`) is unused; inputs arrive as JS properties via lit-html `.prop=`. These elements are wired by other components, never authored as static HTML — an accepted constraint.
- **Events and registration pass straight through.** `emit` wraps `dispatchEvent(new CustomEvent(...))` with `composed: true` (the native shadow-crossing mechanism); registration stays in each `main.ts`.

Rendering is the one non-native layer: `template()`/`update()` and lit-html's `render()` are a library the platform knows nothing about.

## Base primitives

```ts
import { render, type TemplateResult } from "lit-html";
import { Subject, type Observable, type Subscription } from "rxjs";
import { takeUntil } from "rxjs/operators";

export type EventMap = Record<string, unknown>;        // event name -> detail payload
export interface ComponentConfig { styles?: ReadonlyArray<CSSStyleSheet | string>; }

const toSheet = (s: CSSStyleSheet | string) => {
    if (s instanceof CSSStyleSheet) return s;
    const sheet = new CSSStyleSheet(); sheet.replaceSync(s); return sheet;
};

// Generic where a `static` field cannot be: E binds at `extends Component<E>(...)` and flows into emit.
export function Component<E extends EventMap = {}>(config: ComponentConfig = {}) {
    abstract class Base extends HTMLElement {
        declare readonly __events?: E;                 // phantom: lets a parent recover E (see EventDetail)

        private destroy$ = new Subject<void>();
        private subs: Subscription[] = [];
        private queued = false;

        constructor() { super(); this.attachShadow({ mode: "open" }); }

        protected abstract template(): TemplateResult;
        protected connected(): void {}                 // safe named hook — base calls it, no `super` needed
        protected onDisconnect(): void {}              // symmetric teardown hook — for host-level resources not owned by subscribe()/onMount

        // Typed intent-out — name and detail checked against E, no CustomEvent literal at call sites.
        protected emit<K extends keyof E & string>(name: K, detail: E[K]): void {
            this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
        }

        // Side-effecting subscription with auto-cleanup (containers poking non-template state).
        protected subscribe<T>(obs$: Observable<T>, handler: (v: T) => void): void {
            this.subs.push(obs$.pipe(takeUntil(this.destroy$)).subscribe(handler));
        }

        // Auto-batched: call it freely; renders coalesce to one microtask.
        protected update(): void {
            if (this.queued) return;
            this.queued = true;
            queueMicrotask(() => { this.queued = false; if (this.isConnected) render(this.template(), this.shadowRoot!); });
        }

        connectedCallback(): void {                     // base owns the native hook
            if (this.destroy$.closed) this.destroy$ = new Subject<void>();
            if (config.styles) this.shadowRoot!.adoptedStyleSheets = config.styles.map(toSheet);   // fixed order
            this.connected();
            this.update();
        }
        disconnectedCallback(): void {                  // base owns the native hook — subclasses never write it
            this.onDisconnect();                        // subclass teardown first, then base tears down its own
            this.destroy$.next();
            for (const s of this.subs) s.unsubscribe();
            this.subs = [];
        }
    }
    return Base;
}

// Parent-side: recover a component's event detail type — kills the `e as CustomEvent<T>` cast.
type EventsOf<T> = T extends { __events?: infer E } ? E : never;
export type EventDetail<T, K extends keyof EventsOf<T>> = EventsOf<T>[K];
```

```ts
// observe — an observable input, as a directive. Subscription, resubscribe-on-change, and
// teardown are lit-html's, exactly as onGesture already does it in lib/gestures/directive.ts.
import { noChange, type DirectiveResult } from "lit-html";
import { AsyncDirective, directive } from "lit-html/async-directive.js";

class Observe extends AsyncDirective {
    private sub: Subscription | null = null;
    private source: Observable<unknown> | null = null;
    private view: (v: unknown) => unknown = () => noChange;

    render<T>(source: Observable<T>, view: (v: T) => unknown) {
        this.view = view as (v: unknown) => unknown;
        if (source !== this.source) { this.source = source; this.listen(); }   // stable obs identity => no thrash
        return noChange;
    }
    private listen() {
        this.sub?.unsubscribe();                                               // drop prior observable
        this.sub = this.source!.subscribe((v) => this.setValue(this.view(v)));
    }
    protected disconnected() { this.sub?.unsubscribe(); this.sub = null; }
    protected reconnected() { this.listen(); }
}
export const observe = directive(Observe) as
    <T>(source: Observable<T>, view: (v: T) => unknown) => DirectiveResult;
```

`observe` is clean here because `layerService.layer$(id)` returns a cached `shareReplay(1)` observable per id (`layer-service.ts:29-39`), so its identity is stable across renders and the directive resubscribes only when the id changes.

Its other precondition is that the stream is next-only: `listen()` wires `subscribe(next)` with no `error`/`complete` handler, so an observable that errors throws out of `.subscribe()` and silently stops updating its part. This suits infinite UI streams (`layer$`, `clocks$`); a source that can fail needs an upstream `catchError` or a `{ pending, error, next }` variant of the directive.

## Example — sq-palette (events + gesture + styles)

```ts
type PaletteEvents = {
    "image-select": { imageRef: string; width: number; height: number };
    "dismiss": void;
};

export class SqPalette extends Component<PaletteEvents>({
    styles: [GESTURE_FEEDBACK_STYLES, paletteCss, PANEL_TRANSFORM_CSS],
}) {
    images: ImageAsset[] = [];                                   // plain value input — a field
    set position(p: Point) { this.transform.position = p; this.update(); }

    private readonly transform = new PanelTransform({ minScale: 0.5, maxScale: 2 });

    protected template(): TemplateResult {
        return html`
            <div class="backdrop" @pointerdown=${() => this.emit("dismiss", undefined)}></div>
            <div class="panel" style=${styleMap(this.transform.styles)}
                 ${onGesture(pinch(), (e) => { this.transform.applyPinch(e); this.update(); }, pinchVars)}
                 ${onGesture(drag({ touches: 2 }), (e) => { this.transform.applyDrag(e); this.update(); })}>
                ${map(this.images, (img) => html`
                    <img src=${img.name} ${onGesture(tap(), () =>
                        this.emit("image-select", { imageRef: img.name, width: img.width, height: img.height }))} />`)}
            </div>`;
    }
}
```

`emit("image-select", …)` is checked against `PaletteEvents`; a wrong name or detail shape is a compile error. The parent reads a typed `.detail` with no hand-written cast:

```ts
html`<sq-palette
    .images=${images}
    @image-select=${(e: CustomEvent<EventDetail<SqPalette, "image-select">>) => this.place(e.detail)}
    @dismiss=${() => this.close()}></sq-palette>`;
```

## Example — sq-layer (observable input via `observe`, no field, no events)

```ts
export class SqLayer extends Component({ styles: [layerCss] }) {   // E defaults to {} — emit unused
    state$!: Observable<LayerView | undefined>;                    // set once by the parent, stable identity
    protected template() {
        return html`${observe(this.state$, (l) =>
            l?.visible && l.imageUrl
                ? html`<div class="layer" style=${styleMap(buildLayerStyles(l).host)}><img src=${l.imageUrl} /></div>`
                : nothing)}`;
    }
}
```

No setter, no field write, no `update()` — the directive re-renders its own part on each emission and unsubscribes on disconnect. A handler-driven component (`sq-layer-handle`) either builds its gesture binding inside the `observe` view callback, capturing the current value in the render closure, or keeps a plain `subscribe(view$, v => { this.view = v; this.update(); })` in `connected()` when the value must be read far from the template.

## Element resources — items 6 and 9

The `ref` boilerplate and the duplicated viewport-fit cluster are the same problem: attach a resource to an element, tear it down on disconnect. Two small primitives cover both, and they reuse the base's existing lifecycle — nothing new lands on `Base`.

```ts
import { noChange, type DirectiveResult } from "lit-html";
import { AsyncDirective } from "lit-html/async-directive.js";
import { directive, type ElementPart } from "lit-html/directive.js";

// onMount(setup) — setup(el) runs once when the element connects; its returned fn runs on teardown.
class OnMount extends AsyncDirective {
    private cleanup: (() => void) | void;
    private el: Element | null = null;
    render(_setup: (el: Element) => (() => void) | void) { return noChange; }
    update(part: ElementPart, [setup]: [(el: Element) => (() => void) | void]) {
        if (part.element !== this.el) { this.cleanup?.(); this.el = part.element; this.cleanup = setup(part.element); }
        return noChange;
    }
    protected disconnected() { this.cleanup?.(); this.cleanup = undefined; }
}
export const onMount = directive(OnMount) as
    (setup: (el: Element) => (() => void) | void) => DirectiveResult;

// elementRef — capture-only sugar for the common "I just need the element" case.
export function elementRef<T extends Element>() {
    let el: T | null = null;
    return { set: (e: Element | undefined) => { el = (e as T) ?? null; }, get current() { return el; } };
}
```

**Item 9 dissolves.** `sq-palette`'s browser-scroll wiring drops from a ref callback plus a `disconnectedCallback` line to one self-cleaning place; passive captures use `elementRef`:

```ts
<div class="browser" ${onMount((el) => {
    const h = () => this.onScroll();
    el.addEventListener("scroll", h, { passive: true });
    return () => el.removeEventListener("scroll", h);
})}>
```

One caveat to document: `setup` runs once at mount and closes over first-mount values, so for values that change, read them off the element or a stable source rather than capturing them.

A second caveat, from the directive lifecycle: `onMount` has no `reconnected()`, so it is once-only-per-mount — a detach-then-reattach (list reorder, moved subtree) tears the resource down and does **not** re-run `setup`. `observe` deliberately restores on `reconnected()`; `onMount` deliberately does not. For a one-shot effect (`focusOn`) that is correct; for a binding that must survive reattachment (`onGesture`, a `listen`), use a reconnect-restoring variant that re-runs `setup` in `reconnected()`.

**Item 6, viewport math → `stageFit` (6A).** A plain object driven by `onMount`, keeping scale and offset in the parent so `sq-workspace` can still map a drop point with `toDisplay`:

```ts
export function stageFit(width: number, height: number, onChange: () => void) {
    let fit = { scale: 1, offsetX: 0, offsetY: 0 };
    return {
        mount: (el: Element) => {
            const ro = new ResizeObserver(([e]) => {
                if (!e) return;
                fit = fitScale(e.contentRect.width, e.contentRect.height, width, height);
                onChange();
            });
            ro.observe(el);
            return () => ro.disconnect();
        },
        get scale() { return fit.scale; },
        get frameStyle() { return { transform: `translate(${fit.offsetX}px, ${fit.offsetY}px) scale(${fit.scale})` }; },
        toDisplay: (p: Point): Point => ({
            x: Math.round((p.x - fit.offsetX) / fit.scale),
            y: Math.round((p.y - fit.offsetY) / fit.scale),
        }),
    };
}
```

`sq-stage` shrinks to its own differences; the observer teardown both containers kept in `disconnectedCallback` is gone, owned by `onMount`:

```ts
export class SqStage extends Component({ styles: [stageCss] }) {
    private fit = stageFit(DISPLAY.WIDTH, DISPLAY.HEIGHT, () => this.update());
    protected template() {
        return html`
            <div class="viewport" ${onMount(this.fit.mount)}>
                <div class="frame" style=${styleMap(this.fit.frameStyle)}>
                    <sq-display .layerService=${layerService} .clocks$=${store.clocks$}></sq-display>
                </div>
            </div>`;
    }
}
```

`sq-workspace` constructs the same `stageFit` and replaces its hand-rolled `clientToDisplay` with `this.fit.toDisplay(...)`; only its overlay, handles, and palette logic remain unique.

**Item 6, wiring cluster → dissolved, not extracted.** The `displayRef` that assigns `layerService` and pushes `clocks` every tick exists only because `sq-display` takes `clocks` as a pushed value. Give `sq-display` an observable `clocks$` input consumed with `observe`, and both parents just write `.clocks$=${store.clocks$}` — no `displayRef`, no clocks subscription, no `SqDisplay` field to keep in sync.

## Scorecard

| # | Item | This design |
|---|------|-------------|
| 1 | connect triplet + trailing `update()` | Closed — base owns both native callbacks; connect adopts styles, calls `connected()` + renders, disconnect calls `onDisconnect()` + tears down `destroy$`/`subs`; no `super` on either side. |
| 2 | three-way input choice | Reduced — observable inputs go through `observe`, value inputs are a plain field/setter; no reflected input system. |
| 3 | assign-field-then-`update()` bodies | Closed for observables (directive owns render); value setters keep the two lines. |
| 4 | leak on replaced observable property | Closed — the directive drops the prior observable on source change and on disconnect. |
| 5 | inconsistent `adoptStyles` order | Closed — `config.styles` is one ordered array adopted once. |
| 6 | duplicated stage/fit/displayRef cluster | Closed — viewport math is a `stageFit` helper driven by `onMount`; the `displayRef`/clocks wiring dissolves into an observable `clocks$` input on `sq-display`. |
| 7 | re-typed dispatch + `as CustomEvent` casts | Closed — `emit` typed off `E`; parent uses `EventDetail<>`, no cast. |
| 8 | presentational access to singletons | Not addressed — convention; a `Container`/`Presentational` factory pair would add it and composes with this. |
| 9 | `ref` callback boilerplate | Closed — `onMount(setup => teardown)` for element resources, `elementRef` for capture-only; no manual `disconnectedCallback` teardown. |

## Costs and open checks

- **A fresh base class per factory call.** Each `Component<E>(config)` builds a distinct anonymous class, so base methods are copied per component rather than shared on one prototype. Negligible at ~10 components; if it mattered, move the logic to a shared `CoreComponent` and have the factory add only the typed `emit`.
- **Abstract-mixin support.** `extends Component<E>({...})` extends a class-expression and relies on TypeScript's abstract-mixin handling (4.2+). Verify it compiles cleanly under the Bun/tsc config before committing — it is the one non-obvious language feature the design leans on.
- **Deliberately out of scope:** item 8, the structural role split. It composes with a `Container`/`Presentational` factory pair later without changing this base.
