import { render, type TemplateResult } from "lit-html";
import { Subject, type Observable, type Subscription } from "rxjs";
import { takeUntil } from "rxjs/operators";

export abstract class BaseComponent extends HTMLElement {
    private destroy$ = new Subject<void>();
    private subscriptions: Subscription[] = [];

    constructor() {
        super();
        this.attachShadow({ mode: "open" });
    }

    protected abstract template(): TemplateResult;

    protected subscribe<T>(
        observable: Observable<T>,
        handler: (value: T) => void,
    ): void {
        const sub = observable
            .pipe(takeUntil(this.destroy$))
            .subscribe(handler);

        this.subscriptions.push(sub);
    }

    protected update(): void {
        render(this.template(), this.shadowRoot!);
    }

    protected adoptStyles(...styles: Array<CSSStyleSheet | string>): void {
        const sheets: CSSStyleSheet[] = styles.map((s) => {
            if (s instanceof CSSStyleSheet) {
                return s;
            }

            const sheet = new CSSStyleSheet();
            sheet.replaceSync(s);
            return sheet;
        });

        this.shadowRoot!.adoptedStyleSheets = sheets;
    }

    connectedCallback(): void {
        if (this.destroy$.closed) {
            this.destroy$ = new Subject<void>();
        }
    }

    disconnectedCallback(): void {
        this.destroy$.next();

        for (const sub of this.subscriptions) {
            sub.unsubscribe();
        }

        this.subscriptions = [];
    }
}
