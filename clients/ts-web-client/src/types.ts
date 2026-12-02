export type {
    Event,
    EventMetadata,
    ChannelId,
    LayerId,
    TrackId,
    ClockId,
    ImageRef,
    AudioPlayEvent,
    AudioPauseEvent,
    AudioResumeEvent,
    AudioStopEvent,
    AudioVolumeEvent,
    AudioLoopEvent,
    AudioChannelEffectsEvent,
    AudioEvent,
    AudioChannelState,
    AudioTrackState,
    AudioEffect,
    AudioEffectType,
    ImageSetEvent,
    ImageClearEvent,
    ImageTransformEvent,
    ImageEffectEvent,
    ImageLayerConfigEvent,
    ImageEvent,
    ImageLayerState,
    ImagePosition,
    ImageTransition,
    ImageEffect,
    ImageEffectType,
    AspectRatioMode,
    BlendMode,
    TransitionType,
    ClockCreateEvent,
    ClockStartEvent,
    ClockPauseEvent,
    ClockAdjustEvent,
    ClockDestroyEvent,
    ClockEvent,
    ClockCreatePayload,
    ClockStartPayload,
    ClockPausePayload,
    ClockAdjustPayload,
    ClockDestroyPayload,
    ClockUpdateEvent,
    ClockUpdatePayload,
    ClockVisibility,
    ClockCompletionBehavior,
    TimeScaleChangedEvent,
    TimeScaleChangedPayload,
    TimeEvent,
    DomainEvent,
    SystemConnectedEvent,
    SystemConnectedPayload,
    SystemClientListEvent,
    SystemClientListPayload,
    ClientInfo,
    ImageAsset,
    AudioAsset,
    FontAsset,
    ImageDimensions,
    ImageResizeOptions,
} from "../../../server/src/types";

export { channelId, layerId, trackId, clockId, imageRef } from "../../../server/src/types";

export interface AudioChannelRenderState {
    id: string;
    playing: boolean;
    volume: number;
    sourceRef: string;
}

export interface VisualLayerRenderState {
    id: string;
    imageRef: string | null;
    opacity: number;
    blendMode: string;
    zIndex: number;
    visible: boolean;
    transform: {
        x: number;
        y: number;
        scale: number;
        rotation: number;
    };
}
