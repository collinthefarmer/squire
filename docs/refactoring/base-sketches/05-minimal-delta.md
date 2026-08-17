# 05 — Minimal delta / lowest-magic

**Design point:** paradigm = class + inheritance (unchanged); reactivity = manual `update()`, now auto-batched to one microtask; role-boundary = convention only (lint rule / doc note), not structural.

Keep the current base and its `subscribe` / `adoptStyles` / `update` surface. Add four small members — a batched `update()`, a `bind(field, obs$)`, a typed `emit()`, and a `static styles` array adopted once in fixed order — and every scorecard item except the role boundary closes without a new mental model. A reader who knows today's base reads the new one in under a minute. The one thing this approach cannot do cheaply is stop a presentational component from importing a singleton; that stays a rule, not a compiler error.

## The base, as a delta from `base-component.ts`

```ts
export abstract class BaseComponent extends HTMLElement {
    static styles: Array<CSSStyleSheet | string> = [];   // NEW: declared once, order = cascade

    private destroy$ = new Subject<void>();
    private subscriptions: Subscription[] = [];
    private bound = new Map<PropertyKey, Subscription>(); // NEW: one live sub per bound field
    private queued = false;                               // NEW: batch guard

    // subscribe(...) and adoptStyles(...) unchanged.

    // CHANGED: coalesce every caller into a single microtask render.
    protected update(): void {
        if (this.queued) return;
        this.queued = true;
        queueMicrotask(() => {
            this.queued = false;
            if (this.isConnected) render(this.template(), this.shadowRoot!);
        });
    }

    // NEW: "input that is an observable" — assign field, re-render, drop the prior obs on re-bind (item 4).
    protected bind<K extends keyof this>(field: K, obs$: Observable<this[K]>): void {
        this.bound.get(field)?.unsubscribe();
        const sub = obs$.pipe(takeUntil(this.destroy$)).subscribe((v) => {
            this[field] = v;
            this.update();
        });
        this.bound.set(field, sub);
    }

    // NEW: typed intent-out, always crosses the shadow boundary.
    protected emit<T>(name: string, detail?: T): void {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }

    connectedCallback(): void {                           // CHANGED: adopt + first render for free
        if (this.destroy$.closed) this.destroy$ = new Subject<void>();
        this.adoptStyles(...(this.constructor as typeof BaseComponent).styles);
        this.update();
    }

    disconnectedCallback(): void {                        // unchanged except bound is cleared with subs
        this.destroy$.next();
        for (const s of [...this.subscriptions, ...this.bound.values()]) s.unsubscribe();
        this.subscriptions = [];
        this.bound.clear();
    }
}
```

## Example — palette (value inputs + emitted intent)

```ts
export class SqPalette extends BaseComponent {
    static styles = [GESTURE_FEEDBACK_STYLES, paletteCss, PANEL_TRANSFORM_CSS]; // fixed order, item 5

    images: ImageAsset[] = [];
    private readonly transform = new PanelTransform({ minScale: 0.5, maxScale: 2, baseWidth: 280, baseHeight: 340 });

    // Value inputs still use a setter — the one pattern bind() does not fold in.
    set position(p: Point) { this.transform.position = p; this.update(); }

    // No override of connectedCallback: styles + first render come from the base.
    private select(img: ImageAsset): void {
        this.emit("image-select", { imageRef: img.name, width: img.width, height: img.height });
    }

    protected template(): TemplateResult {
        return html`
            <div class="backdrop" @pointerdown=${() => this.emit("dismiss")}></div>
            <div class="panel" style=${styleMap(this.transform.styles)}>
                ${map(this.images, (img) => html`
                    <img src=${img.name} ${onGesture(tap(), () => this.select(img))} />
                `)}
            </div>`;
    }
}
```

## Example — sq-layer (observable input, the trivial case)

```ts
export class SqLayer extends BaseComponent {
    static styles = [layerCss];
    state: LayerView | undefined;
    set state$(obs$: Observable<LayerView | undefined>) { this.bind("state", obs$); } // re-bind drops the old obs
    protected template() { return this.state?.visible ? html`<img src=${this.state.imageUrl} />` : html`${nothing}`; }
}
```

## Scorecard

| # | Item | This design |
|---|------|-------------|
| 1 | connect triplet + trailing `update()` | Closed — base adopts `static styles` and renders once; components override `connectedCallback` only to add binds. |
| 2 | three-way input choice | Partial — `bind()` unifies the two observable forms; plain value inputs keep a setter. |
| 3 | assign-field-then-`update()` bodies | Closed for observables (`bind`); value setters still write the two lines. |
| 4 | leak on replaced observable property | Closed — `bind()` unsubscribes the prior sub keyed by field. |
| 5 | inconsistent `adoptStyles` order | Closed — one `static styles` array is the single ordered fact. |
| 6 | duplicated `ResizeObserver`/`fitScale`/`displayRef` cluster | Not addressed — orthogonal to the base; extract to a shared helper separately. |
| 7 | re-typed `CustomEvent` options + `e as CustomEvent<T>` | Partial — `emit()` removes the dispatch literal; the parent still casts `.detail` (no shared typed contract). |
| 8 | presentational syntactic service access | **Not addressed structurally** — the split holds by lint rule / doc note only. Accepted tradeoff of staying minimal. |
| 9 | `ref` callback boilerplate | Not addressed — kept out to hold the surface to four additions. |
