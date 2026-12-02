import gestureFeedbackCss from "./gesture-feedback.css" with { type: "text" };

import type { DragEvent, GrabEvent, PinchEvent } from "@gestures";

export const GESTURE_FEEDBACK_STYLES = gestureFeedbackCss;

/**
 * Event-to-variable projections read by gesture-feedback.css. They live beside
 * the stylesheet because the variable names are its contract, not the library's
 * — a recognizer emits geometry, this decides which of it becomes visible.
 */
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
