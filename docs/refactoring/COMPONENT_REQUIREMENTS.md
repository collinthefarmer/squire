# Component Requirements

A stable statement of what every web-client component must do, independent of how any one of them does it today. It exists to anchor a redesign: the concerns listed here are permanent, so a new component authoring model succeeds when it satisfies each one with less per-component code than the nine components carry now.

Scope: the nine components under `clients/ts-web-client/src/**/components/` that extend `BaseComponent`. Each requirement states the behavior, then the friction the current implementation pays for it — the friction is what a redesign should remove.

## The component contract

A component owns a region of the screen. It renders a pure function of its current inputs, reacts when those inputs change, signals user intent outward, and cleans up everything it started when it leaves the DOM. Every component handles the eight concerns below. They differ only in which subset applies: a leaf like `sq-layer` uses four, the root container `sq-workspace` uses all eight.

Two roles recur and should stay distinct (see `CLIENT_STANDARDS.md` §5.4):

- **Container** — knows the system. Reads services, dispatches events, coordinates children. `sq-stage`, `sq-workspace`.
- **Presentational** — knows the user. Receives inputs, emits intent, never touches a service. `sq-layer`, `sq-palette`, `sq-settings-panel`.

The split is currently leaky: `sq-layer-handle` is property-driven yet reaches directly for the `settingsService` singleton, and `sq-grid-button` calls `settingsService.set*` instead of emitting intent. A redesign should make the correct role the path of least resistance.

## 1. Lifecycle and rendering

**Required.** On entering the DOM a component adopts its styles, establishes its reactive inputs, and renders once. On leaving, it releases every subscription, observer, timer, and listener it created. Rendering is a pure `template()` diffed by lit-html; nothing caches DOM or branches on what changed.

**Current friction.** Every one of the nine components repeats the same `connectedCallback` triplet — `super.connectedCallback()` → `adoptStyles(...)` → `this.update()` — with subscriptions optionally between the second and third step. The trailing `this.update()` is present in all nine even though every reactive path also calls `update()`; there is no batching, so each state mutation is manually followed by its own `update()` (~30 hand-written call sites). Containers that own a `ResizeObserver` or `setTimeout` must mirror teardown by hand in `disconnectedCallback` and remember to call `super.disconnectedCallback()`.

## 2. Styles

**Required.** A component's own look is isolated in its shadow root. Theme primitives (surfaces, accent ramp, spacing, display geometry) reach it through inherited CSS custom properties without an import. A component may adopt shared stylesheets alongside its own.

**Current friction.** Style adoption is uniform in shape — every component imports one `.css` via `with { type: "text" }` and calls `adoptStyles` — but `adoptStyles` replaces the whole `adoptedStyleSheets` array in one call, so all sheets must be passed together and their **order is the cascade order**. That order is applied inconsistently: `sq-grid-button` and `sq-palette` put the shared `GESTURE_FEEDBACK_STYLES` first, `sq-layer-handle` puts its own sheet first (`sq-layer-handle.ts:76`), changing precedence for the same shared rules. A redesign should make "adopt the theme-aware base + these sheets" a single declared fact, not an ordered argument list each author re-types.

## 3. Service access

**Required.** Containers read state and dispatch events through the per-app service singletons (`store`, `layerService`, `settingsService`, `imageService`), imported directly — there is no DI container on the client. Presentational components receive whatever they need as inputs and never import a service.

**Current friction.** The direct-import model works but leaves role leaks with no guard rail: `sq-layer-handle` and `sq-grid-button` import `settingsService` despite being nominally presentational, and `sq-grid-button` mutates it directly rather than emitting intent. State read at construction (`sq-grid-button` seeds fields from `settingsService.gridSnap`/`gridSize` before subscribing) duplicates the initial value the subscription will deliver anyway. The redesign target is a clear boundary: a presentational component should have no syntactic way to reach a singleton.

## 4. Reactive inputs

**Required.** A component re-renders when the state it depends on changes, and stops listening when it disconnects. `BaseComponent.subscribe()` already guarantees auto-cleanup via `takeUntil(destroy$)`.

**Current friction.** Three different mechanisms deliver reactive data, and authors must choose among them per input:

1. **Direct service subscription** in `connectedCallback` — `subscribe(service.x$, v => { this.field = v; this.update(); })`. `sq-workspace` does this four times.
2. **An observable passed as a property** that the component subscribes to internally — `set state$(obs) { … this.subscribe(obs, …) }` (`sq-layer`, `sq-layer-handle`, `sq-display`).
3. **A plain value property** whose setter stores and calls `update()` (`sq-palette` `.images`, `.position`).

Every instance of pattern 1 and 2 has the same body: assign a field, then `update()`. Pattern 2 guards re-subscription with `if (value === this._x$) return;` but never unsubscribes the previous observable when the property is replaced while connected — a latent leak. A redesign should collapse "an input that is an observable" and "an input that is a value" into one declaration where the field, the subscription, and the re-render are implied, not written.

## 5. Intent output

**Required.** A child signals user intent upward as a DOM `CustomEvent` with `{ bubbles: true, composed: true }` so it crosses the shadow boundary to the coordinating parent. The parent binds `@event` and reads `.detail`. A child never reaches into a sibling or calls a parent method.

**Current friction.** The dispatch site re-types the same option literal each time (`sq-palette`, `sq-layer-handle`, four events total), and every parent handler re-types the inverse: `(e as CustomEvent<T>).detail`. The event name and its detail type are declared in two places (dispatch and handler) with no shared contract tying them together, so a typo in either is a silent miss. A redesign should let a component declare its outward events once, typed, and have both the dispatch and the parent binding derive from that declaration.

## 6. Runtime values to CSS

**Required.** When a runtime value drives appearance — a panel's live scale, a gesture's magnitude — the component forwards it as a CSS custom property named by concept (`--panel-scale`, `--gesture-scale`) and a stylesheet consumes it with a `var(--x, fallback)`. Durable component state flows through the render loop via `styleMap`; ephemeral or shared-infra signals reflect straight to the element outside the loop, as the `onGesture` directive does. This split is specified in `CLIENT_STANDARDS.md` §7.1 and should survive any redesign unchanged.

**Current friction.** Low — this concern is the cleanest of the eight. The `onGesture(recognizer, handler, toCssVars)` directive already packages gesture recognition, the `data-gesture` attribute reflection, and CSS-var writing behind one call. The gap is only that gesture wiring, the `pinch()` + `pinchVars` pairing, and the `PanelTransform` + `PANEL_TRANSFORM_CSS` adopt-both pairing are assembled by hand in each template rather than offered as one unit.

## 7. DOM references and external resources

**Required.** A component that needs a raw element (to observe its size, attach a non-delegated listener, or measure geometry) obtains it through a lit-html `ref` callback, and tears down anything it attaches on disconnect.

**Current friction.** The `ref` callback boilerplate `(el) => { if (!el) return; this.xEl = el as HTMLElement; }` recurs in five-plus places. Worse, two whole clusters are duplicated between the parallel container components `sq-stage` (display) and `sq-workspace` (master): the `ResizeObserver` + `fitScale` viewport-fit logic, and the `displayRef` wiring that assigns `layerService` and `clocks` into a child `sq-display` plus the matching `store.clocks$` subscription. Coordinate un-projection (`clientToDisplay`, `/ this._displayScale`) is hand-rolled in three components. These are extraction targets independent of the base class, but a redesign of the component model should make "fit a fixed-size stage into a viewport" a shared capability rather than a copied method.

## 8. Registration

**Required.** Components register as custom elements centrally, never self-registering, so the set of defined elements is legible in one place per app.

**Current friction.** None material. Registration lives in the three `main.ts` files; each component folder exposes its class through an `index.ts` barrel. This concern is satisfied and should stay as is.

## Cross-cutting rules any redesign must preserve

- **Cleanup is total and automatic.** Nothing a component starts outlives its disconnect. `subscribe()` already delivers this for observables; the redesign should extend the same guarantee to observers, timers, and listeners so authors cannot forget teardown.
- **`template()` stays pure and shallow.** No side effects, no DOM queries, no subscriptions inside it; the top level reads as an outline (`CLIENT_STANDARDS.md` §5.2).
- **Data down, intent up.** Inputs arrive as properties/attributes; output leaves as `CustomEvent`. No component reaches across the boundary into a child's shadow DOM.
- **One accent, tokens not literals.** Visual values come from `theme.css` custom properties; a component's own knob falls back to a token, never a literal (`CLIENT_STANDARDS.md` §7).
- **Domain vocabulary holds.** `layer` is the positioned render slot; `image` is the asset and the `visual.image.*` event namespace. New names must not re-blur the two.

## Redesign scorecard

A new authoring model earns its place if it removes each item below without losing a capability above:

1. The repeated `super` / `adoptStyles` / `update` connect triplet and the trailing manual `update()`.
2. The three-way choice between service-subscription, observable-property, and value-property inputs — unify them.
3. Per-input `assign field then update()` handler bodies.
4. The unfixed leak when an observable property is replaced while connected.
5. Inconsistent `adoptStyles` ordering for shared sheets.
6. The duplicated `ResizeObserver` / `fitScale` / `displayRef` / `store.clocks$` cluster across the two stage containers.
7. Re-typed `CustomEvent` dispatch options and `e as CustomEvent<T>` casts — replace with a typed event contract.
8. Presentational components with syntactic access to service singletons.
9. Repeated `ref` callback boilerplate.
