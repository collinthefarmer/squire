import type { ServerWebSocket } from "bun";

type Brand<T, B extends string> = T & { readonly __brand: B };

export type ChannelId = Brand<string, "ChannelId">;
export type LayerId = Brand<string, "LayerId">;
export type TrackId = Brand<string, "TrackId">;
export type ClockId = Brand<string, "ClockId">;
export type ImageRef = Brand<string, "ImageRef">;

export function channelId(s: string): ChannelId {
    return s as ChannelId;
}

export function layerId(s: string): LayerId {
    return s as LayerId;
}

export function trackId(s: string): TrackId {
    return s as TrackId;
}

export function clockId(s: string): ClockId {
    return s as ClockId;
}

export function imageRef(s: string): ImageRef {
    return s as ImageRef;
}

export interface Event<T extends string = string, P = unknown> {
    type: T;
    payload: P;
    metadata: EventMetadata;
}

export interface EventMetadata {
    timestamp: number;
    source: string;
    gameTimestamp?: number;
    targetClients?: string[];
    priority?: "low" | "normal" | "high";
}

export type AudioEffect =
    | { type: "reverb"; params: { decay: number; mix: number } }
    | { type: "chorus"; params: { rate: number; depth: number; mix: number } }
    | { type: "distortion"; params: { amount: number; tone: number; mix: number } };

export type AudioEffectType = AudioEffect["type"];

export interface AudioPlayPayload {
    channel: ChannelId;
    trackId?: TrackId;
    source: {
        type: "file" | "stream" | "live";
        ref: string;
    };
    volume: number;
    loop: boolean;
    effects?: AudioEffect[];
    respectTimeScale: boolean;
}

export type AudioPlayEvent = Event<"audio.play", AudioPlayPayload>;
export type AudioPauseEvent = Event<
    "audio.pause",
    { channel: ChannelId; trackId?: TrackId }
>;
export type AudioResumeEvent = Event<
    "audio.resume",
    { channel: ChannelId; trackId?: TrackId }
>;
export type AudioStopEvent = Event<
    "audio.stop",
    { channel: ChannelId; trackId?: TrackId }
>;
export type AudioVolumeEvent = Event<
    "audio.volume",
    { channel: ChannelId; volume: number; trackId?: TrackId }
>;
export type AudioLoopEvent = Event<
    "audio.loop",
    { channel: ChannelId; trackId: TrackId; loop: boolean }
>;
export type AudioChannelEffectsEvent = Event<
    "audio.channel_effects",
    { channel: ChannelId; effects: AudioEffect[] }
>;

export type AudioEvent =
    | AudioPlayEvent
    | AudioPauseEvent
    | AudioResumeEvent
    | AudioStopEvent
    | AudioVolumeEvent
    | AudioLoopEvent
    | AudioChannelEffectsEvent;

export interface AudioTrackState {
    id: TrackId;
    source: {
        type: "file" | "stream" | "live";
        ref: string;
    };
    playing: boolean;
    position: number;
    volume: number;
    loop: boolean;
    effects: AudioEffect[];
    respectTimeScale: boolean;
}

export interface AudioChannelState {
    id: ChannelId;
    tracks: ReadonlyMap<TrackId, AudioTrackState>;
    volume: number;
    effects: AudioEffect[];
}

export interface AudioState {
    channels: ReadonlyMap<ChannelId, AudioChannelState>;
    masterVolume: number;
}

export type DomainEvent = AudioEvent | ImageEvent | ClockEvent | TimeEvent;

export interface SystemConnectedPayload {
    clientId: string;
}

export interface ClientInfo {
    id: string;
    type: "master" | "display";
}

export type SystemConnectedEvent = Event<"system.connected", SystemConnectedPayload>;
export type SystemClientListEvent = Event<"system.client_list", SystemClientListPayload>;

export interface SystemClientListPayload {
    displays: ClientInfo[];
}

export interface WebSocketData {
    clientId: string;
    clientType: "master" | "display";
}

export interface ConnectedClient {
    id: string;
    type: "master" | "display";
    ws: ServerWebSocket<WebSocketData>;
    connectedAt: number;
}

export interface ClientsState {
    clients: ReadonlyMap<string, ConnectedClient>;
}

export type AspectRatioMode =
    | "cover"
    | "contain"
    | "fill"
    | "native"
    | "custom";
export type BlendMode = "normal" | "multiply" | "screen" | "overlay" | "add";
export type TransitionType =
    | "crossfade"
    | "fade-to-black"
    | "wipe"
    | "dissolve"
    | "cut";

export interface ImagePosition {
    x: string | number;
    y: string | number;
}

export interface ImageTransition {
    type: TransitionType;
    duration: number;
    easing?: string;
}

export type ImageEffect =
    | { type: "blur"; params: { radius: number } }
    | { type: "glow"; params: { intensity: number } }
    | { type: "tint"; params: { color: string; amount: number } }
    | { type: "brightness"; params: { level: number } }
    | { type: "contrast"; params: { level: number } };

export type ImageEffectType = ImageEffect["type"];

export interface ImageSetPayload {
    layer: LayerId;
    imageRef: ImageRef;
    aspectRatio: AspectRatioMode;
    position?: ImagePosition;
    transition?: ImageTransition;
    scale?: number;
    rotation?: number;
}

export interface ImageClearPayload {
    layer: LayerId;
    transition?: ImageTransition;
}

export interface ImageTransformPayload {
    layer: LayerId;
    position?: ImagePosition;
    scale?: number;
    rotation?: number;
}

export interface ImageEffectPayload {
    layer: LayerId;
    effects: ImageEffect[];
    replace: boolean;
}

export interface ImageLayerConfigPayload {
    layer: LayerId;
    blendMode?: BlendMode;
    opacity?: number;
    zIndex?: number;
    visible?: boolean;
}

export type ImageSetEvent = Event<"visual.image.set", ImageSetPayload>;
export type ImageClearEvent = Event<"visual.image.clear", ImageClearPayload>;
export type ImageTransformEvent = Event<
    "visual.image.transform",
    ImageTransformPayload
>;
export type ImageEffectEvent = Event<"visual.image.effect", ImageEffectPayload>;
export type ImageLayerConfigEvent = Event<
    "visual.image.layer_config",
    ImageLayerConfigPayload
>;

export type ImageEvent =
    | ImageSetEvent
    | ImageClearEvent
    | ImageTransformEvent
    | ImageEffectEvent
    | ImageLayerConfigEvent;

export interface ImageLayerState {
    id: LayerId;
    imageRef: ImageRef | null;
    aspectRatio: AspectRatioMode;
    position: ImagePosition;
    scale: number;
    rotation: number;
    blendMode: BlendMode;
    opacity: number;
    zIndex: number;
    visible: boolean;
    effects: ImageEffect[];
}

export interface ImageState {
    layers: ReadonlyMap<LayerId, ImageLayerState>;
}

export type ClockVisibility = "always" | "hidden" | "dm-only";
export type ClockCompletionBehavior = "persist" | "auto-hide" | "auto-destroy";

export interface ClockCreatePayload {
    id: ClockId;
    duration: number;
    autoStart?: boolean;
    position?: ImagePosition;
    zIndex?: number;
    scale?: number;
    font?: string;
    respectTimeScale?: boolean;
    visibility?: ClockVisibility;
    onComplete?: ClockCompletionBehavior;
}

export interface ClockStartPayload {
    id: ClockId;
}

export interface ClockPausePayload {
    id: ClockId;
}

export interface ClockAdjustPayload {
    id: ClockId;
    delta: number;
}

export interface ClockDestroyPayload {
    id: ClockId;
}

export interface ClockUpdatePayload {
    id: ClockId;
    position?: ImagePosition;
    zIndex?: number;
    visible?: boolean;
    scale?: number;
    font?: string;
}

export type ClockCreateEvent = Event<"ui.clock.create", ClockCreatePayload>;
export type ClockStartEvent = Event<"ui.clock.start", ClockStartPayload>;
export type ClockPauseEvent = Event<"ui.clock.pause", ClockPausePayload>;
export type ClockAdjustEvent = Event<"ui.clock.adjust", ClockAdjustPayload>;
export type ClockDestroyEvent = Event<"ui.clock.destroy", ClockDestroyPayload>;
export type ClockUpdateEvent = Event<"ui.clock.update", ClockUpdatePayload>;

export type ClockEvent =
    | ClockCreateEvent
    | ClockStartEvent
    | ClockPauseEvent
    | ClockAdjustEvent
    | ClockDestroyEvent
    | ClockUpdateEvent;

export interface TimeScaleChangedPayload {
    scale: number;
}

export type TimeScaleChangedEvent = Event<
    "time.scale_changed",
    TimeScaleChangedPayload
>;

export type TimeEvent = TimeScaleChangedEvent;

export interface ApplicationState {
    audio?: AudioState;
    clients?: ClientsState;
    image?: ImageState;
    time?: { scale: number };
}

export interface ImageAsset {
    name: ImageRef;
    url: string;
    width: number;
    height: number;
}

export interface AudioAsset {
    name: string;
    url: string;
    duration: number;
}

export interface FontAsset {
    name: string;
    filename: string;
    url: string;
}

export interface ImageDimensions {
    naturalWidth: number;
    naturalHeight: number;
}

export interface ImageResizeOptions {
    width?: number;
    height?: number;
}
