import { defer } from "rxjs";
import { map } from "rxjs/operators";

import type { Observable, OperatorFunction } from "rxjs";

export function sustain<T extends { timestamp: number }, K extends string>(
    key: K,
    predicate: (event: T) => boolean,
    windowMs: number,
): OperatorFunction<T, T & Record<K, boolean>> {
    return (source: Observable<T>) =>
        defer(() => {
            let since: number | null = null;

            return source.pipe(
                map((event) => {
                    if (predicate(event)) since = event.timestamp;

                    const sustained =
                        since !== null && event.timestamp - since <= windowMs;

                    return { ...event, [key]: sustained } as T &
                        Record<K, boolean>;
                }),
            );
        });
}
