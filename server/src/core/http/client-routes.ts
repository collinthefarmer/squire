import { join } from "node:path";
import type { HTMLBundle } from "bun";

export interface ClientPage {
    route: `/${string}`;
    html: string;
}

export interface ClientApp {
    dir: string;
    pages: readonly ClientPage[];
}

// First path segments the server's own fetch handler answers. Bun matches
// `routes` before `fetch`, so a client page here would shadow the server.
const SERVER_SEGMENTS: ReadonlySet<string> = new Set(["ws", "health", "api", "public"]);

export async function loadClientRoutes(
    apps: readonly ClientApp[],
    clientsDir: string,
): Promise<Record<string, HTMLBundle>> {
    const routes: Record<string, HTMLBundle> = {};

    for (const app of apps) {
        for (const page of app.pages) {
            if (isServerRoute(page.route)) {
                throw new Error(`Client route ${page.route} (${app.dir}) collides with a server route`);
            }

            if (page.route in routes) {
                throw new Error(`Client route ${page.route} (${app.dir}) is already registered`);
            }

            const htmlPath = join(clientsDir, app.dir, page.html);
            const module = await import(htmlPath);
            if (!isHTMLBundle(module.default)) {
                throw new Error(`${htmlPath} did not import as an HTML bundle`);
            }

            routes[page.route] = module.default;
        }
    }

    return routes;
}

function isServerRoute(route: string): boolean {
    const segment = route.split("/")[1] ?? "";
    return SERVER_SEGMENTS.has(segment);
}

function isHTMLBundle(value: unknown): value is HTMLBundle {
    return (
        typeof value === "object" &&
        value !== null &&
        "index" in value &&
        typeof value.index === "string"
    );
}
