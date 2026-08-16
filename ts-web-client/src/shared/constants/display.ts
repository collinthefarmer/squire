export const DISPLAY = {
    WIDTH: 1920,
    HEIGHT: 1080,
} as const;

export const SERVER_ORIGIN =
    typeof location === "undefined"
        ? ""
        : `${location.protocol}//${location.hostname}:3000`;
