import { Subject, Observable, filter } from "rxjs";
import { matchesPattern } from "@utils/event-pattern";
import type { Event } from "@types";
import { Logger } from "@utils/logger";
import type { ReplayDomain } from "./replay-domain";

const logger = new Logger("EventStore");

export class EventStore {
    private events$ = new Subject<Event>();
    private domains: Array<{ prefix: string; domain: ReplayDomain }> = [];
    private currentTimeEvent: Event | null = null;
    private count = 0;

    constructor() {
        logger.info("EventStore initialized");
    }

    registerDomain(prefix: string, domain: ReplayDomain): void {
        this.domains.push({ prefix, domain });
    }

    append(event: Event): void {
        this.count++;
        this.events$.next(event);
        this.updateDomainStore(event);
        logger.debug("Event appended", { type: event.type });
    }

    getEventCount(): number {
        return this.count;
    }

    all$(): Observable<Event> {
        return this.events$.asObservable();
    }

    ofType<T extends Event = Event>(pattern: string): Observable<T> {
        return this.events$.pipe(
            filter((e) => matchesPattern(e.type, pattern)),
        ) as Observable<T>;
    }

    getReplayEvents(): Event[] {
        const events: Event[] = [];

        if (this.currentTimeEvent) {
            events.push(this.currentTimeEvent);
        }

        for (const { domain } of this.domains) {
            events.push(...domain.getReplayEvents());
        }

        logger.debug("Replay events retrieved", { count: events.length });
        return events;
    }

    private updateDomainStore(event: Event): void {
        for (const { prefix, domain } of this.domains) {
            if (event.type.startsWith(prefix)) {
                domain.update(event);
                return;
            }
        }

        if (event.type.startsWith("time.")) {
            this.currentTimeEvent = event;
        }
    }

}
