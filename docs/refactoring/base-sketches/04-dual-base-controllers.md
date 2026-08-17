# Sketch 04 — Dual base classes + composable reactive controllers

**Design point:** paradigm = two base classes (`PresentationalComponent`, `ContainerComponent extends` it) that make the container/presentational split structural; reactivity = auto-batched render with cross-cutting resources attached as `ReactiveController` objects; role-boundary = enforced by class, not convention — only the container base exposes service access.

The base stays tiny because it owns only four things: batched render, controller lifecycle, a typed `emit`, and style adoption. Everything else that recurs — viewport fit, gesture wiring, `store.clocks$` fan-out — is a controller you attach with `use(...)`, so the base never grows a method per concern. A presentational component has no `dispatch` and no `select`: reaching a singleton is not a discipline problem, it is a missing method. Containers add exactly those two members and nothing else.

## The base primitives

```ts
export interface ReactiveController {
    hostConnected(host: ComponentHost): void;
    hostDisconnected(): void;              // base runs this on disconnect — total cleanup
}
export interface EventDecl<T> { readonly name: string; readonly _t?: T; }
export const event = <T>(name: string): EventDecl<T> => ({ name });   // declare once, typed

export abstract class PresentationalComponent extends HTMLElement {
    private controllers: ReactiveController[] = [];
    private queued = false;
    constructor() { super(); this.attachShadow({ mode: "open" }); }

    protected abstract template(): TemplateResult;
    protected sheets(): Array<CSSStyleSheet | string> { return []; }  // theme base always first (item 5)

    protected use<C extends ReactiveController>(c: C): C { this.controllers.push(c); return c; }
    protected bind<T>(src: Observable<T>, sink: (v: T) => void): void {  // one input mechanism (item 2,3)
        this.use({ hostConnected: () => this.sub(src, v => { sink(v); this.update(); }),
                   hostDisconnected: () => {} });                        // sub tracked, auto-torn-down
    }
    protected emit<T>(e: EventDecl<T>, detail: T): void {
        this.dispatchEvent(new CustomEvent(e.name, { detail, bubbles: true, composed: true }));
    }
    protected update(): void {                                           // auto-batched: many mutations, one paint
        if (this.queued) return;
        this.queued = true;
        queueMicrotask(() => { this.queued = false; render(this.template(), this.shadowRoot!); });
    }
    connectedCallback(): void {
        this.shadowRoot!.adoptedStyleSheets = toSheets(THEME_BASE, ...this.sheets());
        for (const c of this.controllers) c.hostConnected(this as ComponentHost);
        this.update();
    }
    disconnectedCallback(): void { for (const c of this.controllers) c.hostDisconnected(); }
    // private sub(): tracks Subscription, unsubscribed by disconnect — same guarantee as today's subscribe()
}

export abstract class ContainerComponent extends PresentationalComponent {
    protected dispatch(e: SqEvent): void { store.dispatch(e); }         // service access lives ONLY here (item 8)
    protected select<T>(src: Observable<T>, sink: (v: T) => void) { this.bind(src, sink); }
}
```

```ts
// stageFit — the duplicated ResizeObserver + fitScale, packaged once (item 6, 7)
export function stageFit(w: number, h: number) {
    let obs: ResizeObserver | null = null;
    const fit = { scale: 1, offsetX: 0, offsetY: 0 };
    let host: ComponentHost;
    return {
        hostConnected: (h_) => { host = h_; },
        hostDisconnected: () => { obs?.disconnect(); obs = null; },
        viewport: (el: Element | undefined) => {                        // the ref callback, owned here (item 9)
            if (!el) return;
            obs = new ResizeObserver(([e]) => {
                if (!e) return;
                Object.assign(fit, fitScale(e.contentRect.width, e.contentRect.height, w, h));
                host.update();
            });
            obs.observe(el);
        },
        get frameStyle() { return { transform: `translate(${fit.offsetX}px,${fit.offsetY}px) scale(${fit.scale})` }; },
        toDisplay: (p: Point) => ({ x: (p.x - fit.offsetX) / fit.scale, y: (p.y - fit.offsetY) / fit.scale }),
    } satisfies ReactiveController & { viewport: RefCb; frameStyle: StyleInfo; toDisplay: (p: Point) => Point };
}
// gesture wiring would be the same shape: a controller that owns the recognizer subscription and its teardown.
```

## Example — `sq-stage` (container) and a leaf

```ts
export class SqStage extends ContainerComponent {
    private fit = this.use(stageFit(DISPLAY.WIDTH, DISPLAY.HEIGHT));
    private display = this.use(wireDisplay(layerService));    // sets .layerService + feeds store.clocks$

    constructor() {
        super();
        this.select(store.clocks$, (c) => this.display.push(c));
    }
    protected sheets() { return [stageCss]; }
    protected template() {
        return html`
            <div class="viewport" ${ref(this.fit.viewport)}>
                <div class="frame" style=${styleMap(this.fit.frameStyle)}>
                    <sq-display ${ref(this.display.ref)}></sq-display>
                </div>
            </div>`;
    }
}
```

```ts
// Presentational leaf — no service in reach; intent leaves through the typed contract.
const picked = event<{ imageRef: string }>("image-select");
export class SqSwatch extends PresentationalComponent {
    imageRef = "";
    protected template() {
        return html`<button @click=${() => this.emit(picked, { imageRef: this.imageRef })}></button>`;
    }
}
```

The `ResizeObserver`, `fitScale`, coordinate un-projection, and `displayRef`/`clocks$` cluster now live once in `stageFit` + `wireDisplay`; `sq-workspace` attaches the same two controllers and only its palette/handle logic differs.

## Scorecard mapping

| # | Item | How this design removes it |
|---|------|----------------------------|
| 1 | connect triplet + trailing `update()` | base `connectedCallback` adopts sheets, runs controllers, renders once — authors write none of it |
| 2 | three input mechanisms | one `bind`/`select`; observable-or-value collapses into a source + sink |
| 3 | per-input `assign then update()` | `bind` calls `update()` after every sink — never hand-written |
| 4 | leak on replaced observable property | inputs are controllers; re-attaching swaps the tracked subscription, old one torn down |
| 5 | inconsistent `adoptStyles` order | `sheets()` returns a set; `THEME_BASE` is always prepended, so cascade order is fixed |
| 6 | duplicated ResizeObserver/fitScale/displayRef cluster | packaged as `stageFit` + `wireDisplay` controllers, attached with `use(...)` |
| 7 | re-typed CustomEvent options + `as` casts | `event<T>()` declares name+detail once; `emit`/parent binding derive from it |
| 8 | presentational access to singletons | `dispatch`/`select` exist only on `ContainerComponent` — no syntactic path from a leaf |
| 9 | repeated `ref` callback boilerplate | the ref lives inside the controller (`fit.viewport`, `display.ref`); templates just place it |
