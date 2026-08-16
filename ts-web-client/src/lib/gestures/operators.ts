/**
 * Operators over a gesture's event stream, composed onto a recognizer
 * where it is bound:
 *
 *   onGesture(grab().pipe(sustain("reshaping", isReshaping, 300)), ...)
 *
 * Policy that belongs to one binding lives here rather than inside a
 * recognizer, which should report what the fingers are doing and leave
 * what to make of it to the component. Each is applied per gesture (see
 * `composable` in the harness), so the state they carry is per-gesture.
 */

import { defer } from "rxjs";
import { map } from "rxjs/operators";

import type { Observable, OperatorFunction } from "rxjs";

/**
 * Widen a momentary condition in time: adds `key` to each event, true
 * while `predicate` held on this event or on one within the last
 * `windowMs`. A flag that flickers frame to frame — a twist that pauses,
 * a pinch that steadies — comes out as one continuous stretch, ending
 * `windowMs` after the motion really stops.
 *
 * The window runs on the events' own timestamps, not a wall clock, so it
 * advances only while frames arrive: nothing fires after the fingers
 * lift, and there is no timer to cancel when the gesture ends. The last
 * event of a gesture is the last word on the flag.
 *
 * With `windowMs` of 0 the flag is exactly the predicate.
 */
export function sustain<T extends { timestamp: number }, K extends string>(
    key: K,
    predicate: (event: T) => boolean,
    windowMs: number,
): OperatorFunction<T, T & Record<K, boolean>> {
    return (source: Observable<T>) =>
        // defer, so each subscription gets its own window rather than
        // sharing one with whoever subscribed before it.
        defer(() => {
            let since: number | null = null;

            return source.pipe(
                map((event) => {
                    if (predicate(event)) since = event.timestamp;

                    const sustained =
                        since !== null && event.timestamp - since <= windowMs;

                    // TypeScript types a computed key as an index
                    // signature and can't widen T by a generic K, so the
                    // shape is asserted the once, here, instead of by
                    // every caller.
                    return { ...event, [key]: sustained } as T &
                        Record<K, boolean>;
                }),
            );
        });
}
