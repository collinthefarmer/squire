export interface ScrubConfig {
    min: number;
    max: number;
    step: number;
    pixelsPerStep: number;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/**
 * Value produced by dragging `deltaY` pixels from where the drag began.
 * Up is positive change, so screen-negative deltaY raises the value. Reads
 * from `baseline` (the value at drag start), which keeps a steady drag
 * idempotent — re-applying the same delta yields the same value.
 */
export function scrubbedValue(
    baseline: number,
    deltaY: number,
    config: ScrubConfig,
): number {
    const detents = Math.round(-deltaY / config.pixelsPerStep);
    const raw = baseline + detents * config.step;
    return clamp(raw, config.min, config.max);
}
