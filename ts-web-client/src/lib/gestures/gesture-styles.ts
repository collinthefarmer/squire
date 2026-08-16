import type { DragEvent, PinchEvent, GrabEvent } from "./recognizers";

export const GESTURE_ATTR = "data-gesture";

export const pinchVars = (event: PinchEvent): Record<string, string> => ({
    "--gesture-scale": String(event.scale),
    "--gesture-rotation": `${event.rotation}rad`,
});

export const dragVars = (event: DragEvent): Record<string, string> => ({
    "--gesture-dx": `${event.delta.x}px`,
    "--gesture-dy": `${event.delta.y}px`,
});

export const grabVars = (event: GrabEvent): Record<string, string> => ({
    "--gesture-scale": String(event.scale),
});

export const GESTURE_STYLES = `
[${GESTURE_ATTR}],
[${GESTURE_ATTR}] * {
    user-select: none;
    -webkit-user-select: none;
}

[${GESTURE_ATTR}] {
    transition: none;
    will-change: transform, filter;
    filter: brightness(var(--gesture-active-brightness, 1.06));
}

[${GESTURE_ATTR}="drag"] {
    cursor: var(--gesture-drag-cursor, grabbing);
    outline: var(--gesture-drag-outline-width, 2px) solid
        var(--gesture-drag-outline-color, #3b9eff);
    outline-offset: var(--gesture-drag-outline-offset, 2px);
}

[${GESTURE_ATTR}="pinch"] {
    cursor: var(--gesture-pinch-cursor, nwse-resize);
    outline: var(--gesture-pinch-outline-width, 2px) dashed
        var(--gesture-pinch-outline-color, #3b9eff);
    outline-offset: calc(
        var(--gesture-scale, 1) * var(--gesture-pinch-outline-offset, 6px)
    );
}

[${GESTURE_ATTR}="grab"] {
    cursor: var(--gesture-grab-cursor, grabbing);
    outline: var(--gesture-grab-outline-width, 2px) solid
        var(--gesture-grab-outline-color, #3b9eff);
    outline-offset: calc(
        var(--gesture-scale, 1) * var(--gesture-grab-outline-offset, 3px)
    );
    box-shadow: 0 0 0 var(--gesture-grab-halo-width, 6px)
        var(--gesture-grab-halo-color, rgba(59, 158, 255, 0.22));
}

[${GESTURE_ATTR}="tap"] {
    filter: brightness(var(--gesture-tap-brightness, 1.15));
}

@media (prefers-reduced-motion: reduce) {
    [${GESTURE_ATTR}] {
        transition: none;
        transform: none;
    }
}
`;
