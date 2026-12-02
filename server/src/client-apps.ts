import { resolve } from "node:path";
import type { ClientApp } from "@core/http/client-routes";

export const CLIENTS_DIR = resolve(import.meta.dir, "../../clients");

// Each entry is a directory under clients/ and the HTML pages it serves.
// The server bundles every page on startup (with HMR outside production).
export const CLIENT_APPS: readonly ClientApp[] = [
    {
        dir: "ts-web-client",
        pages: [
            { route: "/", html: "src/display/index.html" },
            { route: "/master", html: "src/master/index.html" },
            { route: "/sandbox", html: "src/sandbox/index.html" },
        ],
    },
];
