# Sketch 01 — Signals + functional factory

**Design point:** paradigm = no class inheritance, a `defineComponent(setup)` factory; reactivity = fine-grained signals with an auto-batched render effect; role boundary = `setup` gets a `services` bag only for containers.

`setup` runs once when the element connects and returns a `() => TemplateResult`. Reading a signal inside that view tracks it, so the view is itself an `effect` that re-runs on a microtask whenever a read signal changes — there is no `update()` to call. Inputs are signals whose setter accepts either a value or an RxJS `Observable`, so an author never picks a delivery mechanism. Presentational components are the ones whose `setup` is never handed `services`; a leaf has no syntactic path to a singleton.

## Base primitives

```ts
let current: Effect | null = null;
const pending = new Set<Effect>();
type Effect = { run(): void };

export function signal<T>(v: T) {
    const deps = new Set<Effect>();
    return {
        get: () => (current && deps.add(current), v),
        set: (n: T) => { v = n; deps.forEach((e) => pending.add(e)); queueMicrotask(drain); },
    };
}
export function effect(fn: () => void) { const e = { run() { current = e; fn(); current = null; } }; e.run(); }
export const computed = <T>(fn: () => T) => { const s = signal(undefined as T); effect(() => s.set(fn())); return s.get; };
function drain() { const es = [...pending]; pending.clear(); es.forEach((e) => e.run()); }

export function defineComponent<Ev = {}, S = never>(opts: {
    styles: string[];
    services?: () => S;                       // presence of this key = container role
    setup: (ctx: Ctx<Ev, S>) => () => TemplateResult;
}) {
    return class extends HTMLElement {
        #subs = new Map<string, Subscription>();
        #clean: Array<() => void> = [];
        constructor() { super(); this.attachShadow({ mode: "open" }); }

        #input<T>(name: string, init: T) {
            const sig = signal(init);
            Object.defineProperty(this, name, { set: (v: T | Observable<T>) => {
                this.#subs.get(name)?.unsubscribe();                     // drop prior obs — fixes the replace leak
                if (isObservable(v)) this.#subs.set(name, v.subscribe(sig.set));
                else sig.set(v);
            }});
            return sig.get;
        }
        #emit = (name: keyof Ev & string, detail?: Ev[keyof Ev]) =>
            this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));

        connectedCallback() {
            this.shadowRoot!.adoptedStyleSheets = adopt(THEME_BASE, ...opts.styles);   // base always first, one declared fact
            const view = opts.setup({
                input: this.#input.bind(this), emit: this.#emit,
                services: opts.services?.() as S, onCleanup: (f) => this.#clean.push(f),
            });
            effect(() => render(view(), this.shadowRoot!));              // render is the batched effect
        }
        disconnectedCallback() { this.#subs.forEach((s) => s.unsubscribe()); this.#clean.forEach((f) => f()); }
    };
}
```

## Example — palette (inputs + gesture + emitted events), presentational

```ts
type PaletteEvents = {
    "image-select": { imageRef: string; width: number; height: number };
    "dismiss": void;
};

export const SqPalette = defineComponent<PaletteEvents>({
    styles: [GESTURE_FEEDBACK_STYLES, paletteCss, PANEL_TRANSFORM_CSS],   // no services key → cannot reach a singleton
    setup: ({ input, emit }) => {
        const images = input<ImageAsset[]>("images", []);                 // caller may pass a value OR store.images$
        const resolveUrl = input<(n: string) => string>("resolveUrl", () => "");
        const current = signal(0);
        const transform = new PanelTransform({ minScale: 0.5, maxScale: 2, baseWidth: 280, baseHeight: 340 });
        const box = signal(transform.styles);                            // signal write is the sanctioned re-render trigger

        const onDrag = (e: DragEvent) => { transform.applyDrag(e, 1); box.set({ ...transform.styles }); };
        const onPinch = (e: PinchEvent) => { transform.applyPinch(e); box.set({ ...transform.styles }); };

        return () => html`
            <div class="backdrop" @pointerdown=${() => emit("dismiss")}></div>
            <div class="panel panel-transform" style=${styleMap(box())}
                 ${onGesture(pinch(), onPinch, pinchVars)}
                 ${onGesture(drag({ touches: 2 }), onDrag)}>
                ${map(images(), (img, i) => html`
                    <img src=${resolveUrl()(img.name)} class=${classMap({ active: i === current() })}
                         ${onGesture(tap(), () => emit("image-select",
                             { imageRef: img.name, width: img.width, height: img.height }))} />`)}
            </div>`;
    },
});

// Parent binds the same contract it declared — name and detail are typed together:
html`<sq-palette .images=${store.images$} @image-select=${(e: EventOf<PaletteEvents, "image-select">) =>
    layerService.set(e.detail)}></sq-palette>`;
```

The trivial `sq-layer`, where the one input arrives as either a `LayerView` or `layerService.layer$(id)`:

```ts
export const SqLayer = defineComponent({
    styles: [layerCss],
    setup: ({ input }) => {
        const state = input<LayerView | undefined>("state", undefined);
        return () => when(state()?.visible && state()?.imageUrl, () => html`
            <div class="layer" style=${styleMap(buildLayerStyles(state()!).host)}>
                <img src=${state()!.imageUrl} style=${styleMap(buildLayerStyles(state()!).img)} /></div>`,
            () => html`${nothing}`);
    },
});
```

## Scorecard

| # | Item | How this design removes it |
|---|------|----------------------------|
| 1 | connect triplet + trailing `update()` | `connectedCallback` is internal; render is an `effect`, never author-called |
| 2 | three input mechanisms | one `input()`; setter accepts value or `Observable` alike |
| 3 | `assign field then update()` bodies | reading a signal auto-tracks; the effect re-runs itself |
| 4 | leak on observable-property replace | setter unsubscribes the prior `Observable` before rebinding |
| 5 | inconsistent `adoptStyles` order | `adopt(THEME_BASE, ...styles)` fixes base-first in the factory |
| 6 | duplicated stage/fit/clocks cluster | extract as a shared `setup` helper reused by both containers |
| 7 | re-typed dispatch + `as CustomEvent` casts | `Ev` map types `emit` and `EventOf` for the parent binding |
| 8 | presentational access to singletons | no `services` key means the bag is `never` in `setup` |
| 9 | `ref` callback boilerplate | `onCleanup` + gesture directives cover the common cases; a `ref` helper wraps the rest |
