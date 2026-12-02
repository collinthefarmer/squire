export interface FitResult {
    scale: number;
    offsetX: number;
    offsetY: number;
}

export function fitScale(
    viewportW: number,
    viewportH: number,
    contentW: number,
    contentH: number,
): FitResult {
    const scale = Math.min(viewportW / contentW, viewportH / contentH);

    return {
        scale,
        offsetX: (viewportW - contentW * scale) / 2,
        offsetY: (viewportH - contentH * scale) / 2,
    };
}
