# 02 — Declarative static manifest class

**Design point:** paradigm = class + `static manifest` data (behavior is declared, not coded); reactivity = base-owned auto-batched microtask render, `{ observable: true }` inputs subscribed automatically; role boundary = a `services` key marks a container and gates the injected bag.

A component subclass carries one `static manifest` describing its inputs, outward events, styles, and (for containers) services. The base reads the manifest at `connectedCallback`: it defines a property accessor per input, subscribes the observable ones, adopts styles in the array's fixed order, and builds a typed `emit` per declared event. Authors write inputs the same way whether the value is a plain snapshot or an observable — the `observable` flag, not the call site, decides what the base does. A presentational class omits `services`, so `this.services` is never populated and cannot reach a singleton.

## Base primitives

```ts
type InputSpec = { observable?: boolean };
type Manifest<I, E, S> = {
    inputs: { [K in keyof I]: InputSpec };      // K becomes a property + this[K] field
    events: E;                                   // { 'image-select': ImageSelectDetail }
    styles: readonly (CSSStyleSheet | string)[]; // adopted in THIS order, once
    services?: S;                                // presence => container
};

abstract class Component<I, E, S = never> extends HTMLElement {
    declare inputs: I;                     // typed field bag, filled by the base
    declare services: S;                   // populated only if manifest.services exists
    private pending = false;
    protected abstract template(): TemplateResult;

    connectedCallback() {
        const m = (this.constructor as any).manifest as Manifest<I, E, S>;
        this.shadowRoot!.adoptedStyleSheets = m.styles.map(toSheet);
        this.services = m.services ? resolveServices(m.services) : (undefined as S);

        for (const key in m.inputs) this.defineInput(key, m.inputs[key]);
        this.schedule();
    }

    private defineInput(key: keyof I, spec: InputSpec) {
        let prevSub: Subscription | undefined;
        Object.defineProperty(this, key, {
            set: (v: any) => {
                if (spec.observable) {
                    prevSub?.unsubscribe();                     // fixes replace-while-connected leak
                    prevSub = this.subscribe(v, (x) => { this.inputs[key] = x; this.schedule(); });
                } else { this.inputs[key] = v; this.schedule(); }
            },
        });
    }

    protected emit<K extends keyof E>(name: K, detail: E[K]) {
        this.dispatchEvent(new CustomEvent(name as string, { detail, bubbles: true, composed: true }));
    }

    private schedule() {                    // author never calls update()
        if (this.pending) return;
        this.pending = true;
        queueMicrotask(() => { this.pending = false; render(this.template(), this.shadowRoot!); });
    }
    // subscribe(): same takeUntil(destroy$) auto-cleanup as today
}
```

## Example: sq-palette (inputs + gesture + emitted event)

```ts
type PaletteEvents = { 'image-select': ImageSelectDetail; 'dismiss': undefined };

class SqPalette extends Component<
    { images: ImageAsset[]; position$: Observable<Point> },
    PaletteEvents
> {
    static manifest = {
        inputs: { images: {}, position$: { observable: true } },  // one is a value, one an observable
        events: {} as PaletteEvents,
        styles: [GESTURE_FEEDBACK_STYLES, paletteCss, PANEL_TRANSFORM_CSS] as const,
        // no `services` key => presentational; this.services is never wired
    };

    private readonly transform = new PanelTransform({ minScale: 0.5, maxScale: 2 });

    protected template() {
        const imgs = this.inputs.images;
        return html`
            <div class="backdrop" @pointerdown=${() => this.emit('dismiss', undefined)}></div>
            <div class="panel panel-transform" style=${styleMap(this.transform.styles)}
                ${onGesture(pinch(), (e) => this.transform.applyPinch(e), pinchVars)}
                ${onGesture(drag({ touches: 2 }), (e) => this.transform.applyDrag(e))}>
                ${map(imgs, (img, i) => html`
                    <div class="slide" ${onGesture(tap(), () =>
                        this.emit('image-select', toDetail(img, i)))}>
                        <img src=${img.url} alt=${img.name} />
                    </div>`)}
            </div>`;
    }
}
```

`transform.applyPinch` mutates, then any input write reschedules the single render; gesture handlers need no `update()`. Parent binds the same contract, typed off the manifest:

```ts
html`<sq-palette .images=${imgs} .position$=${pos$}
      @image-select=${(e: EventFor<SqPalette, 'image-select'>) => this.place(e.detail)}></sq-palette>`;
```

## Trivial case: sq-layer

```ts
class SqLayer extends Component<{ state$: Observable<LayerView | undefined> }, {}> {
    static manifest = { inputs: { state$: { observable: true } }, events: {}, styles: [layerCss] as const };
    protected template() {
        const l = this.inputs.state$;
        return l?.visible && l.imageUrl ? renderLayer(l) : html`${nothing}`;
    }
}
```

## Scorecard

| # | Item | Removed by |
|---|------|-----------|
| 1 | connect triplet + trailing `update()` | base runs adopt + first render from the manifest; no `connectedCallback` body |
| 2 | three-way input choice | one `inputs` declaration; `observable` flag is the only difference |
| 3 | per-input `assign then update()` | generated setter assigns `inputs[key]` and schedules |
| 4 | replace-while-connected leak | setter unsubscribes `prevSub` before re-subscribing |
| 5 | inconsistent style order | `manifest.styles` array is the single ordered fact |
| 6 | duplicated stage/fit cluster | a shared container manifest fragment supplies fit + displayRef inputs once |
| 7 | re-typed dispatch + `as CustomEvent` | `emit(name, detail)` and `EventFor<>` binding derive from `events` type |
| 8 | presentational service access | no `services` key => `this.services` never populated, unreachable |
| 9 | `ref` boilerplate | inputs cover most cases; a `refs` manifest key can name the few real element grabs |
