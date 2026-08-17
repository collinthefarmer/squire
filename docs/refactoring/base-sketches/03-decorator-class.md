# Sketch 03 — Decorator-driven class

**Design point:** paradigm = class extends `Presentational`/`Container` with per-member decorators declaring intent; reactivity = any decorated-input write schedules one auto-batched microtask render, no manual `update()`; role boundary = `@service` compiles only on `Container`, so a presentational class has no syntactic path to a singleton.

A component stays a class, but the fields carry the wiring. `@input` marks a plain value; `@bound` marks an input that is an observable — the base subscribes on assign and unsubscribes the previous one when the field is replaced. `@emits('name')` turns a field into a typed, callable emitter. The base owns the render loop, style adoption, and total teardown; the author declares fields and writes `template()`.

## Base primitives

```ts
// Any decorated-input write marks the instance dirty and queues one microtask flush.
abstract class Reactive extends HTMLElement {
  static styles: Array<CSSStyleSheet | string> = [];   // ordered once, adopted on connect
  protected abstract template(): TemplateResult;
  // connect: adopt (constructor.styles) → first render. disconnect: drop every sub/observer/timer.
}

// value input: setter stores + schedules render
function input(target: Reactive, key: string): void;
// observable input: on assign, unsubscribe the prior observable, subscribe the new one,
// each emission writes the backing value + schedules render. Auto-unsub on disconnect. (fixes leak #4)
function bound(target: Reactive, key: string): void;
// typed emitter: field becomes (detail: T) => void dispatching CustomEvent<T>{bubbles,composed}
function emits<T>(name: string): (target: Reactive, key: string) => void;

class Presentational extends Reactive {}          // no @service in scope
class Container extends Reactive {}
// @service resolves a singleton token; its type constraint only accepts a Container host,
// so it fails to type-check on a Presentational subclass.
function service<T>(token: Token<T>): (target: Container, key: string) => void;
```

## Example — presentational `sq-layer-handle`

```ts
@customElement("sq-layer-handle")
export class SqLayerHandle extends Presentational {
  static styles = [handleCss, GESTURE_FEEDBACK_STYLES];   // fixed cascade order, declared once (#5)

  @bound view$!: Observable<LayerView | undefined>;   // subscribe/unsub handled by base (#2,#4)
  @input displayScale = 1;                             // plain value, write => render (#3)

  @emits<LayerTransformIntent>("layer-transform") transform!: (d: LayerTransformIntent) => void;
  @emits<LayerVisibilityIntent>("layer-visibility") visibility!: (d: LayerVisibilityIntent) => void;

  private natural: Size | null = null;
  private baseline: Baseline | null = null;

  protected template(): TemplateResult {
    const view = this.view$;                            // @bound reads as the current value
    if (!view?.imageUrl) return html`${nothing}`;
    const rect = handleRect(view, this.natural);
    return html`
      <div class=${classMap({ outline: true, ghost: !view.visible })} style=${styleMap(rectStyle(rect))}
        ${view.visible
          ? onGesture(grab({ touches: 2 }).pipe(sustain("reshaping", e => e.scaling || e.rotating, 150)),
              e => this.onGrab(view, e), grabVars)
          : nothing}
        ${onGesture(longPress(), () => this.visibility({ visible: !view.visible }))}></div>`;
  }

  private onGrab(view: LayerView, e: ReshapingGrab): void {
    // ...snap math with this.baseline / this.displayScale...
    this.transform({ position, scale, rotation });      // callable emitter, no CustomEvent literal (#7)
  }
}
```

Parent binding derives from the same declaration — the event name/detail come off the emitter type, no `e as CustomEvent<T>` cast:

```ts
html`<sq-layer-handle .view$=${layer$} .displayScale=${scale}
  @layer-transform=${(d: LayerTransformIntent) => layerService.transform(d)}></sq-layer-handle>`
```

Trivial leaf — four lines of intent:

```ts
@customElement("sq-layer")
export class SqLayer extends Presentational {
  static styles = [layerCss];
  @bound state$!: Observable<LayerView | undefined>;
  protected template() {
    const l = this.state$;
    return l?.visible && l.imageUrl
      ? html`<div class="layer" style=${styleMap(host(l))}><img src=${l.imageUrl} alt="" /></div>`
      : html`${nothing}`;
  }
}
```

## Scorecard

| # | Item | Removed by |
|---|------|-----------|
| 1 | connect triplet + trailing `update()` | base adopts `static styles` and renders on connect; no per-class `connectedCallback` |
| 2 | three input mechanisms | collapse to `@input` (value) and `@bound` (observable) |
| 3 | `assign field then update()` bodies | decorator setter stores + schedules the batched render |
| 4 | observable-replace leak | `@bound` unsubscribes the prior observable before subscribing the new |
| 5 | inconsistent adopt order | `static styles = [...]` is one ordered declaration per class |
| 6 | duplicated stage cluster | a `@viewportFit` mixin/decorator packages ResizeObserver + fitScale once |
| 7 | re-typed dispatch + `as` casts | `@emits<T>` gives a callable typed emitter; parent handler infers `T` |
| 8 | presentational reaches a singleton | `@service` type-constrains its host to `Container`; won't compile on `Presentational` |
| 9 | `ref` callback boilerplate | a `@ref` field decorator captures the element and schedules teardown |

**Caveat.** This leans on TypeScript's *legacy* `experimentalDecorators` for parameterized member decorators like `@emits<T>(name)` and property-mutating setters; the TC39 Stage-3 decorators Bun/tsc ship by default do not take a decorator argument in that position without a factory and cannot rewrite a plain field into an accessor as cleanly. Committing to this design means pinning the decorator flavor in `tsconfig` and accepting that `@bound`'s value-vs-observable duality reads as one field but hides a subscription — a small loss of "what you see is what runs" versus the current explicit `subscribe()`.
