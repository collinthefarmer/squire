import { Subject, Observable, filter } from "rxjs";
import { matchesPattern } from "@utils/event-pattern";
import type { Event } from "@types";

export class EventBus {
    private events$ = new Subject<Event>();

    ofType$<T extends Event = Event>(pattern: string): Observable<T> {
        return this.events$.pipe(
            filter((e) => matchesPattern(e.type, pattern)),
        ) as Observable<T>;
    }

    all$(): Observable<Event> {
        return this.events$.asObservable();
    }

    emit<T extends Event = Event>(event: T): void {
        this.events$.next(event);
    }

}
