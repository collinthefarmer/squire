import { Observable, fromEvent, merge } from "rxjs";
import {
    filter,
    take,
    map,
    takeUntil,
    share,
    shareReplay,
} from "rxjs/operators";
import type { Point as Vector2 } from "./transform";

export type PointerEnd = {
    reason: "up" | "cancel";
    position: Vector2;
    t: number;
};

export type PointerSample = {
    position: Vector2;
    t: number;
};

export type PointerStream = {
    id: number;
    start: Vector2;
    startTime: number;
    pointerType: "mouse" | "touch" | "pen";
    move$: Observable<PointerSample>;
    end$: Observable<PointerEnd>;
    capture: () => void;
    release: () => void;
};

export function pointers$(
    element: HTMLElement,
    options?: { gate?: boolean },
): Observable<PointerStream> {
    return new Observable<PointerStream>((subscriber) => {
        const gate = options?.gate ? createGate(element) : null;

        const onPointerDown = (e: PointerEvent): void => {
            subscriber.next(buildPointerStream(e, element, gate));
        };

        const onContextMenu = (e: Event): void => e.preventDefault();

        element.addEventListener("pointerdown", onPointerDown);
        element.addEventListener("contextmenu", onContextMenu);

        return () => {
            element.removeEventListener("pointerdown", onPointerDown);
            element.removeEventListener("contextmenu", onContextMenu);
            gate?.teardown();
        };
    });
}

type Gate = {
    hold: () => () => void;
    teardown: () => void;
};

function createGate(element: HTMLElement): Gate {
    let count = 0;

    const onTouchMove = (e: TouchEvent): void => {
        if (count > 0) e.preventDefault();
    };

    element.addEventListener("touchmove", onTouchMove, { passive: false });

    return {
        hold() {
            count++;
            let released = false;

            return () => {
                if (released) return;
                released = true;
                count--;
            };
        },

        teardown() {
            element.removeEventListener("touchmove", onTouchMove);
        },
    };
}

function buildPointerStream(
    e: PointerEvent,
    element: HTMLElement,
    gate: Gate | null,
): PointerStream {
    const start: Vector2 = { x: e.clientX, y: e.clientY };
    const releaseGate = gate?.hold() ?? null;
    let captured = false;

    const up$ = fromEvent<PointerEvent>(document, "pointerup").pipe(
        filter((ev) => ev.pointerId === e.pointerId),
        take(1),
        map(
            (ev): PointerEnd => ({
                reason: "up",
                position: { x: ev.clientX, y: ev.clientY },
                t: ev.timeStamp,
            }),
        ),
    );

    const cancel$ = fromEvent<PointerEvent>(document, "pointercancel").pipe(
        filter((ev) => ev.pointerId === e.pointerId),
        take(1),
        map(
            (ev): PointerEnd => ({
                reason: "cancel",
                position: { x: ev.clientX, y: ev.clientY },
                t: ev.timeStamp,
            }),
        ),
    );

    const end$ = merge(up$, cancel$).pipe(take(1), shareReplay(1));

    end$.subscribe(() => releaseGate?.());

    const move$ = fromEvent<PointerEvent>(document, "pointermove").pipe(
        filter((ev) => ev.pointerId === e.pointerId),
        map((ev): PointerSample => ({
            position: { x: ev.clientX, y: ev.clientY },
            t: ev.timeStamp,
        })),
        takeUntil(end$),
        share(),
    );

    return {
        id: e.pointerId,
        start,
        startTime: e.timeStamp,
        pointerType: normalizePointerType(e.pointerType),
        move$,
        end$,
        capture() {
            if (captured) return;
            captured = true;

            try {
                element.setPointerCapture(e.pointerId);
            } catch {
            }
        },
        release() {
            releaseGate?.();
        },
    };
}

function normalizePointerType(raw: string): PointerStream["pointerType"] {
    if (raw === "mouse" || raw === "touch" || raw === "pen") return raw;
    return "mouse";
}
