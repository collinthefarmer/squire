import type {
    ApplicationState,
    AudioState,
    AudioChannelState,
    ChannelId,
    ImageState,
    ImageLayerState,
    LayerId,
} from "../types";

export function getAudioState(state: ApplicationState): AudioState {
    return (
        state.audio || {
            channels: new Map<ChannelId, AudioChannelState>(),
            masterVolume: 1.0,
        }
    );
}

export function setAudioState(
    state: ApplicationState,
    audioState: AudioState,
): ApplicationState {
    return {
        ...state,
        audio: audioState,
    };
}

export function updateAudioChannels(
    state: ApplicationState,
    updater: (
        channels: Map<ChannelId, AudioChannelState>,
    ) => Map<ChannelId, AudioChannelState>,
): ApplicationState {
    const audioState = getAudioState(state);
    const channels = updater(new Map(audioState.channels));

    return setAudioState(state, {
        ...audioState,
        channels,
    });
}

export function setAudioChannel(
    state: ApplicationState,
    channelId: ChannelId,
    channelState: AudioChannelState,
): ApplicationState {
    return updateAudioChannels(state, (channels) => {
        channels.set(channelId, channelState);
        return channels;
    });
}

export function removeAudioChannel(
    state: ApplicationState,
    channelId: ChannelId,
): ApplicationState {
    return updateAudioChannels(state, (channels) => {
        channels.delete(channelId);
        return channels;
    });
}

export function updateAudioChannel(
    state: ApplicationState,
    channelId: ChannelId,
    updater: (channel: AudioChannelState) => AudioChannelState,
): ApplicationState {
    return updateAudioChannels(state, (channels) => {
        const channel = channels.get(channelId);
        if (channel) {
            channels.set(channelId, updater(channel));
        }
        return channels;
    });
}

export function getAudioChannel(
    state: ApplicationState,
    channelId: ChannelId,
): AudioChannelState | undefined {
    const audioState = state.audio;
    if (!audioState) {
        return undefined;
    }
    return audioState.channels.get(channelId);
}

export function getAllAudioChannels(
    state: ApplicationState,
): AudioChannelState[] {
    const audioState = state.audio;
    if (!audioState) {
        return [];
    }
    return Array.from(audioState.channels.values());
}

export function getImageState(state: ApplicationState): ImageState {
    return (
        state.image || {
            layers: new Map<LayerId, ImageLayerState>(),
        }
    );
}

export function setImageState(
    state: ApplicationState,
    imageState: ImageState,
): ApplicationState {
    return {
        ...state,
        image: imageState,
    };
}

export function updateImageLayers(
    state: ApplicationState,
    updater: (
        layers: Map<LayerId, ImageLayerState>,
    ) => Map<LayerId, ImageLayerState>,
): ApplicationState {
    const imageState = getImageState(state);
    const layers = updater(new Map(imageState.layers));

    return setImageState(state, {
        ...imageState,
        layers,
    });
}

export function setImageLayer(
    state: ApplicationState,
    layerId: LayerId,
    layerState: ImageLayerState,
): ApplicationState {
    return updateImageLayers(state, (layers) => {
        layers.set(layerId, layerState);
        return layers;
    });
}

export function updateImageLayer(
    state: ApplicationState,
    layerId: LayerId,
    updater: (layer: ImageLayerState) => ImageLayerState,
): ApplicationState {
    return updateImageLayers(state, (layers) => {
        const layer = layers.get(layerId);
        if (layer) {
            layers.set(layerId, updater(layer));
        }
        return layers;
    });
}

export function getImageLayer(
    state: ApplicationState,
    layerId: LayerId,
): ImageLayerState | undefined {
    const imageState = state.image;
    if (!imageState) {
        return undefined;
    }
    return imageState.layers.get(layerId);
}

export function getAllImageLayers(state: ApplicationState): ImageLayerState[] {
    const imageState = state.image;
    if (!imageState) {
        return [];
    }
    return Array.from(imageState.layers.values());
}

export function removeImageLayer(
    state: ApplicationState,
    layerId: LayerId,
): ApplicationState {
    return updateImageLayers(state, (layers) => {
        layers.delete(layerId);
        return layers;
    });
}
