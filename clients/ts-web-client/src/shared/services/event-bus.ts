import { Subject, type Observable } from "rxjs";
import { filter } from "rxjs/operators";
import type {
    Event,
    AudioPlayEvent,
    AudioPauseEvent,
    AudioResumeEvent,
    AudioStopEvent,
    AudioVolumeEvent,
    AudioLoopEvent,
    AudioChannelEffectsEvent,
    ImageSetEvent,
    ImageClearEvent,
    ImageTransformEvent,
    ImageEffectEvent,
    ImageLayerConfigEvent,
    ClockCreateEvent,
    ClockStartEvent,
    ClockPauseEvent,
    ClockAdjustEvent,
    ClockDestroyEvent,
    ClockUpdateEvent,
    TimeScaleChangedEvent,
    SystemConnectedEvent,
    SystemClientListEvent,
    EventMetadata,
} from "@types";

export interface EventTypeMap {
    "audio.play": AudioPlayEvent;
    "audio.pause": AudioPauseEvent;
    "audio.resume": AudioResumeEvent;
    "audio.stop": AudioStopEvent;
    "audio.volume": AudioVolumeEvent;
    "audio.loop": AudioLoopEvent;
    "audio.channel_effects": AudioChannelEffectsEvent;
    "visual.image.set": ImageSetEvent;
    "visual.image.clear": ImageClearEvent;
    "visual.image.transform": ImageTransformEvent;
    "visual.image.effect": ImageEffectEvent;
    "visual.image.layer_config": ImageLayerConfigEvent;
    "ui.clock.create": ClockCreateEvent;
    "ui.clock.start": ClockStartEvent;
    "ui.clock.pause": ClockPauseEvent;
    "ui.clock.adjust": ClockAdjustEvent;
    "ui.clock.destroy": ClockDestroyEvent;
    "ui.clock.update": ClockUpdateEvent;
    "time.scale_changed": TimeScaleChangedEvent;
}

type EventsWithPrefix<P extends string> = {
    [K in keyof EventTypeMap]: K extends `${P}${string}`
        ? EventTypeMap[K]
        : never;
}[keyof EventTypeMap];

export interface SystemReplayCompleteEvent {
    type: "system.replay_complete";
    payload: { count: number };
    metadata: EventMetadata;
}

export type BusEvent =
    | Event
    | SystemConnectedEvent
    | SystemClientListEvent
    | SystemReplayCompleteEvent;

export class EventBus {
    private readonly events$ = new Subject<BusEvent>();

    on<T extends keyof EventTypeMap>(type: T): Observable<EventTypeMap[T]> {
        return this.events$.pipe(
            filter((e): e is EventTypeMap[T] => e.type === type),
        );
    }

    onPrefix<P extends string>(prefix: P): Observable<EventsWithPrefix<P>> {
        return this.events$.pipe(
            filter((e): e is EventsWithPrefix<P> => e.type.startsWith(prefix)),
        );
    }

    all$(): Observable<BusEvent> {
        return this.events$.asObservable();
    }

    emit(event: BusEvent): void {
        this.events$.next(event);
    }
}
