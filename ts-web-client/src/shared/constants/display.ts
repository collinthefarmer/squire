export const DISPLAY = {
    WIDTH: 1920,
    HEIGHT: 1080,
} as const;

// Guarded so this module imports without a DOM — its pure dimensions are
// read by code (e.g. the grid geometry) that also runs under the test
// runtime, where `location` is undefined and the origin goes unused.
export const SERVER_ORIGIN =
    typeof location === "undefined"
        ? ""
        : `${location.protocol}//${location.hostname}:3000`;
