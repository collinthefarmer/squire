import type { AudioEffect } from "@types";
import { EFFECT_PRESETS } from "./effect-presets";

export function cloneAudioEffect(effect: AudioEffect): AudioEffect {
    return JSON.parse(JSON.stringify(effect)) as AudioEffect;
}

export function cloneAudioEffects(effects: AudioEffect[]): AudioEffect[] {
    return effects.map((effect) => cloneAudioEffect(effect));
}

export function getPresetList(): { id: string; label: string }[] {
    return Object.entries(EFFECT_PRESETS).map(([id, preset]) => ({
        id,
        label: preset.label,
    }));
}
