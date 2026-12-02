import { setInMap, updateInMap, removeFromMap } from "./state-helpers";
import type {
    ClockId,
    ImagePosition,
    ClockCreateEvent,
    ClockStartEvent,
    ClockPauseEvent,
    ClockAdjustEvent,
    ClockDestroyEvent,
    ClockUpdateEvent,
    ClockVisibility,
    ClockCompletionBehavior,
} from "@types";

export interface ClockState {
    id: ClockId;
    duration: number;
    elapsed: number;
    running: boolean;
    startedAt: number | null;
    position: ImagePosition;
    zIndex: number;
    visible: boolean;
    scale: number;
    font: string;

    respectTimeScale: boolean;
    scaleAtStart: number;
    visibility: ClockVisibility;
    onComplete: ClockCompletionBehavior;
    completed: boolean;
}

export const CLOCK_DISPLAY = { width: 200, height: 60 } as const;

export function getRemainingTime(
    clock: ClockState,
    now: number = Date.now(),
): number {
    if (clock.completed) {
        return 0;
    }

    let runningElapsed = 0;

    if (clock.running && clock.startedAt !== null) {
        const realElapsed = now - clock.startedAt;
        runningElapsed = clock.respectTimeScale
            ? realElapsed * clock.scaleAtStart
            : realElapsed;
    }

    return Math.max(0, clock.duration - clock.elapsed - runningElapsed);
}

export function formatTime(remainingMs: number): string {
    const totalSeconds = Math.ceil(remainingMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }

    if (minutes > 0) {
        return `${minutes}:${String(seconds).padStart(2, "0")}`;
    }

    return String(seconds);
}

export function getUrgency(
    clock: ClockState,
    now: number = Date.now(),
): number {
    const remaining = getRemainingTime(clock, now);

    if (clock.duration <= 0) {
        return 1;
    }

    return 1 - remaining / clock.duration;
}

export function applyTimeScaleChange(
    clocks: Map<ClockId, ClockState>,
    newScale: number,
    now: number = Date.now(),
): Map<ClockId, ClockState> {
    let updated = clocks;

    for (const [id, clock] of clocks) {
        if (
            !clock.running ||
            !clock.respectTimeScale ||
            clock.startedAt === null
        ) {
            continue;
        }

        if (clock.scaleAtStart === newScale) {
            continue;
        }

        const realElapsed = now - clock.startedAt;
        const gameElapsed = realElapsed * clock.scaleAtStart;

        updated = updateInMap(updated, id, (c) => ({
            ...c,
            elapsed: c.elapsed + gameElapsed,
            startedAt: now,
            scaleAtStart: newScale,
        }));
    }

    return updated;
}

export function applyClockCreate(
    clocks: Map<ClockId, ClockState>,
    event: ClockCreateEvent,
    currentScale: number = 1.0,
): Map<ClockId, ClockState> {
    const {
        id,
        duration,
        autoStart,
        position,
        zIndex,
        scale,
        font,
        respectTimeScale,
        visibility,
        onComplete,
    } = event.payload;
    const timestamp = event.metadata.timestamp;

    const clock: ClockState = {
        id,
        duration,
        elapsed: 0,
        running: autoStart ?? false,
        startedAt: autoStart ? timestamp : null,
        position: position ?? { x: "center", y: "top" },
        zIndex: zIndex ?? 100,
        visible: true,
        scale: scale ?? 1.0,
        font: font ?? "Courier New",
        respectTimeScale: respectTimeScale ?? true,
        scaleAtStart: autoStart ? currentScale : 1.0,
        visibility: visibility ?? "always",
        onComplete: onComplete ?? "persist",
        completed: false,
    };

    return setInMap(clocks, id, clock);
}

export function applyClockStart(
    clocks: Map<ClockId, ClockState>,
    event: ClockStartEvent,
    currentScale: number = 1.0,
): Map<ClockId, ClockState> {
    return updateInMap(clocks, event.payload.id, (clock) => ({
        ...clock,
        running: true,
        startedAt: event.metadata.timestamp,
        scaleAtStart: currentScale,
        completed: false,
    }));
}

export function applyClockPause(
    clocks: Map<ClockId, ClockState>,
    event: ClockPauseEvent,
): Map<ClockId, ClockState> {
    const timestamp = event.metadata.timestamp;

    return updateInMap(clocks, event.payload.id, (clock) => {
        let runningElapsed = 0;

        if (clock.startedAt !== null) {
            const realElapsed = timestamp - clock.startedAt;
            runningElapsed = clock.respectTimeScale
                ? realElapsed * clock.scaleAtStart
                : realElapsed;
        }

        return {
            ...clock,
            running: false,
            elapsed: clock.elapsed + runningElapsed,
            startedAt: null,
        };
    });
}

export function applyClockAdjust(
    clocks: Map<ClockId, ClockState>,
    event: ClockAdjustEvent,
): Map<ClockId, ClockState> {
    return updateInMap(clocks, event.payload.id, (clock) => ({
        ...clock,
        duration: clock.duration + event.payload.delta,
    }));
}

export function applyClockDestroy(
    clocks: Map<ClockId, ClockState>,
    event: ClockDestroyEvent,
): Map<ClockId, ClockState> {
    return removeFromMap(clocks, event.payload.id);
}

export function applyClockUpdate(
    clocks: Map<ClockId, ClockState>,
    event: ClockUpdateEvent,
): Map<ClockId, ClockState> {
    const { id, position, zIndex, visible, scale, font } = event.payload;

    return updateInMap(clocks, id, (clock) => {
        const updates: Partial<ClockState> = {};

        if (position !== undefined) {
            updates.position = position;
        }
        if (zIndex !== undefined) {
            updates.zIndex = zIndex;
        }
        if (visible !== undefined) {
            updates.visible = visible;
        }
        if (scale !== undefined) {
            updates.scale = scale;
        }
        if (font !== undefined) {
            updates.font = font;
        }

        return { ...clock, ...updates };
    });
}
