import type {
    ChannelId,
    LayerId,
    TrackId,
    ClockId,
    AudioEffect,
    ImageEffect,
    ImagePosition,
    AspectRatioMode,
    BlendMode,
    ClockVisibility,
    ClockCompletionBehavior,
} from "@types";

export interface SceneSelection {
    audio?: ChannelId[];
    image?: LayerId[];
    clock?: ClockId[];
    time?: boolean;
}

export interface SceneFile {
    id: string;
    name: string;
    createdAt: number;
    updatedAt: number;
    includedDomains: string[];
    audio?: SceneAudioState;
    image?: SceneImageState;
    clock?: SceneClockState;
    time?: SceneTimeState;
}

export interface SceneAudioState {
    channels: SceneAudioChannel[];
}

export interface SceneAudioChannel {
    id: ChannelId;
    volume: number;
    effects: AudioEffect[];
    tracks: SceneAudioTrack[];
}

export interface SceneAudioTrack {
    id: TrackId;
    source: { type: string; ref: string };
    volume: number;
    loop: boolean;
    respectTimeScale: boolean;
}

export interface SceneImageState {
    layers: SceneImageLayer[];
}

export interface SceneImageLayer {
    id: LayerId;
    imageRef: string | null;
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

export interface SceneClockState {
    clocks: SceneClock[];
}

export interface SceneClock {
    id: ClockId;
    remaining: number;
    position: ImagePosition;
    scale: number;
    font: string;
    visibility: ClockVisibility;
    onComplete: ClockCompletionBehavior;
    autoStart: boolean;
    respectTimeScale: boolean;
}

export interface SceneTimeState {
    scale: number;
}
