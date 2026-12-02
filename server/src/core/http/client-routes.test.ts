import { test, expect, describe, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadClientRoutes } from "./client-routes";
import type { ClientApp } from "./client-routes";

let clientsDir: string;

beforeAll(() => {
    clientsDir = mkdtempSync(join(tmpdir(), "squire-clients-"));
    mkdirSync(join(clientsDir, "app"));
    writeFileSync(join(clientsDir, "app", "index.html"), "<!doctype html><html><body></body></html>");
});

afterAll(() => {
    rmSync(clientsDir, { recursive: true, force: true });
});

describe("loadClientRoutes", () => {
    test("should map each page route to its HTML bundle", async () => {
        const apps: ClientApp[] = [
            { dir: "app", pages: [{ route: "/", html: "index.html" }, { route: "/other", html: "index.html" }] },
        ];

        const routes = await loadClientRoutes(apps, clientsDir);

        expect(Object.keys(routes)).toEqual(["/", "/other"]);
        expect(typeof routes["/"]?.index).toBe("string");
    });

    test("should reject a route registered twice", async () => {
        const apps: ClientApp[] = [
            { dir: "app", pages: [{ route: "/", html: "index.html" }] },
            { dir: "app", pages: [{ route: "/", html: "index.html" }] },
        ];

        await expect(loadClientRoutes(apps, clientsDir)).rejects.toThrow("already registered");
    });

    test.each(["/ws", "/health", "/api/assets", "/public/images"] as const)(
        "should reject %s because the server owns it",
        async (route) => {
            const apps: ClientApp[] = [{ dir: "app", pages: [{ route, html: "index.html" }] }];

            await expect(loadClientRoutes(apps, clientsDir)).rejects.toThrow("collides with a server route");
        },
    );

    test("should reject a file that is not HTML", async () => {
        writeFileSync(join(clientsDir, "app", "page.ts"), "export default 1;");
        const apps: ClientApp[] = [{ dir: "app", pages: [{ route: "/", html: "page.ts" }] }];

        await expect(loadClientRoutes(apps, clientsDir)).rejects.toThrow("did not import as an HTML bundle");
    });
});
