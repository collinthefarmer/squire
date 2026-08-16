import type {
    AudioChannelState,
    AudioTrackState,
    AudioEffect,
    ChannelId,
    TrackId,
} from "@types";
import { trackId } from "@types";

export function generateTrackId(): TrackId {
    return trackId(`track-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`);
}

export function getOrCreateChannel(
    channels: ReadonlyMap<ChannelId, AudioChannelState>,
    channelId: ChannelId,
    volume: number,
): AudioChannelState {
    const existing = channels.get(channelId);

    if (existing) {
        return { ...existing, tracks: new Map(existing.tracks) };
    }

    return { id: channelId, tracks: new Map<TrackId, AudioTrackState>(), volume, effects: [] };
}

export function updateTracksConditional(
    tracks: ReadonlyMap<TrackId, AudioTrackState>,
    targetTrackId: TrackId | undefined,
    updater: (track: AudioTrackState) => AudioTrackState,
): Map<TrackId, AudioTrackState> {
    const updated = new Map(tracks);

    for (const [id, track] of updated) {
        if (!targetTrackId || id === targetTrackId) {
            updated.set(id, updater(track));
        }
    }

    return updated;
}

export function removeTrack(
    channel: AudioChannelState,
    targetTrackId: TrackId,
): AudioChannelState {
    const tracks = new Map(channel.tracks);
    tracks.delete(targetTrackId);
    return { ...channel, tracks };
}

export function isChannelEmpty(channel: AudioChannelState): boolean {
    return channel.tracks.size === 0;
}

export function hasAnyPlaying(channel: AudioChannelState): boolean {
    for (const track of channel.tracks.values()) {
        if (track.playing) {
            return true;
        }
    }
    return false;
}

export function createTrackState(
    id: TrackId,
    source: { type: "file" | "stream" | "live"; ref: string },
    options: {
        volume?: number;
        loop?: boolean;
        effects?: AudioEffect[];
        respectTimeScale?: boolean;
    },
): AudioTrackState {
    return {
        id,
        source,
        playing: true,
        position: 0,
        volume: options.volume ?? 1.0,
        loop: options.loop ?? false,
        effects: options.effects ?? [],
        respectTimeScale: options.respectTimeScale ?? true,
    };
}
