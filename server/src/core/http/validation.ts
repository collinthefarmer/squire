export const AUDIO_EXTENSIONS = /\.(mp3|wav|ogg|m4a)$/i;

export const IMAGE_EXTENSIONS = /\.(png|jpg|jpeg|gif|webp|svg)$/i;

export const MAX_AUDIO_SIZE = 100 * 1024 * 1024;

export const FONT_EXTENSIONS = /\.(ttf|otf|woff|woff2)$/i;

export const MAX_IMAGE_SIZE = 50 * 1024 * 1024;

export function isValidAudioFile(filename: string): boolean {
    return AUDIO_EXTENSIONS.test(filename);
}

export function isValidImageFile(filename: string): boolean {
    return IMAGE_EXTENSIONS.test(filename);
}

export function isValidFontFile(filename: string): boolean {
    return FONT_EXTENSIONS.test(filename);
}

export function validateFileSize(size: number, maxSize: number): boolean {
    return size > 0 && size <= maxSize;
}

export function sanitizeFilename(name: string): string | null {
    const { basename } = require("node:path") as typeof import("node:path");
    const base = basename(name);
    const sanitized = base.replace(/[^a-zA-Z0-9._-]/g, "_");

    if (!sanitized || sanitized === "." || sanitized === "..") {
        return null;
    }

    return sanitized;
}
