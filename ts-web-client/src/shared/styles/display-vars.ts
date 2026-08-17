import { DISPLAY } from "@constants/display";

/**
 * Forwards the display geometry to CSS so stylesheets never restate the
 * dimensions. `DISPLAY` stays the only place the numbers are written down.
 */
export function applyDisplayVars(root: HTMLElement = document.documentElement): void {
    root.style.setProperty("--display-width", `${DISPLAY.WIDTH}px`);
    root.style.setProperty("--display-height", `${DISPLAY.HEIGHT}px`);
}
