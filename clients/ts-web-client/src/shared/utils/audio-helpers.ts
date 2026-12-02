import type { TrackId } from "@types";
import { trackId } from "@types";

export function generateTrackId(): TrackId {
    return trackId(
        `track-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    );
}
