import { html, type TemplateResult } from "lit-html";

import { BaseComponent } from "@components/base-component";
import { drag, tap, onGesture } from "@gestures";
import panelCss from "./sq-settings-panel.css" with { type: "text" };

import type { DragEvent } from "@gestures";

const FOLLOW_THRESHOLD = 8;
const SETTLE = 40;

export class SqSettingsPanel extends BaseComponent {
    private _open = false;

    override connectedCallback(): void {
        super.connectedCallback();
        this.adoptStyles(panelCss);
        this.style.setProperty("--settle", `${SETTLE}px`);
        this.update();
    }

    protected template(): TemplateResult {
        return html`
            <div
                class="tab"
                role="button"
                tabindex="0"
                aria-label="Design settings"
                aria-expanded=${this._open}
                @keydown=${this.onKey}
                ${onGesture(tap(), () => this.setOpen(!this._open))}
                ${onGesture(
                    drag({ threshold: FOLLOW_THRESHOLD }),
                    (e: DragEvent) => this.onDrag(e),
                )}
            >
                ${SLIDERS_ICON}
            </div>

            <div class="body">
                <header class="head">
                    <h2>Design</h2>
                </header>

                <section class="group" aria-label="Snapping">
                    <div class="row">
                        <span class="label">Grid</span>
                        <sq-grid-button></sq-grid-button>
                    </div>
                    ${this.row("Rotation")}
                </section>
            </div>
        `;
    }

    private row(label: string): TemplateResult {
        return html`
            <div class="row">
                <span class="label">${label}</span>
                <div class="control placeholder" aria-hidden="true"></div>
            </div>
        `;
    }

    private setOpen(open: boolean): void {
        if (open === this._open) return;
        this._open = open;
        this.toggleAttribute("open", open);
    }

    private onKey = (e: KeyboardEvent): void => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            this.setOpen(!this._open);
        }
    };

    private onDrag(e: DragEvent): void {
        if (e.phase === "move") {
            this.setAttribute("dragging", "");
            this.style.setProperty("--drag", `${e.delta.x}px`);
            return;
        }

        const open = this._open
            ? e.delta.x < SETTLE
            : e.delta.x <= -SETTLE;

        this.removeAttribute("dragging");
        this.setOpen(open);
    }
}

const SLIDERS_ICON = html`
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <line x1="4" y1="9" x2="20" y2="9" />
        <circle class="knob" cx="9" cy="9" r="2.6" />
        <line x1="4" y1="15" x2="20" y2="15" />
        <circle class="knob" cx="15" cy="15" r="2.6" />
    </svg>
`;
