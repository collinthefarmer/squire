export type RouteHandler = (
    req: Request,
    params: RouteParams,
) => Response | Promise<Response>;

export interface RouteParams {
    [key: string]: string;
}

export interface RouteMatch {
    handler: RouteHandler;
    params: RouteParams;
}

export class Router {
    private routes: Map<string, Map<string, RouteHandler>> = new Map();

    get(path: string, handler: RouteHandler): void {
        this.registerRoute("GET", path, handler);
    }

    post(path: string, handler: RouteHandler): void {
        this.registerRoute("POST", path, handler);
    }

    delete(path: string, handler: RouteHandler): void {
        this.registerRoute("DELETE", path, handler);
    }

    private registerRoute(
        method: string,
        path: string,
        handler: RouteHandler,
    ): void {
        if (!this.routes.has(method)) {
            this.routes.set(method, new Map());
        }

        this.routes.get(method)!.set(path, handler);
    }

    match(method: string, pathname: string): RouteMatch | null {
        const methodRoutes = this.routes.get(method);
        if (!methodRoutes) {
            return null;
        }

        const exactHandler = methodRoutes.get(pathname);
        if (exactHandler) {
            return { handler: exactHandler, params: {} };
        }

        for (const [pattern, handler] of methodRoutes.entries()) {
            const params = this.matchPattern(pattern, pathname);
            if (params !== null) {
                return { handler, params };
            }
        }

        return null;
    }

    private matchPattern(
        pattern: string,
        pathname: string,
    ): RouteParams | null {
        const patternParts = pattern.split("/").filter(Boolean);
        const pathnameParts = pathname.split("/").filter(Boolean);

        if (patternParts.length !== pathnameParts.length) {
            return null;
        }

        const params: RouteParams = {};

        for (let i = 0; i < patternParts.length; i++) {
            const patternPart = patternParts[i];
            const pathnamePart = pathnameParts[i];

            if (patternPart.startsWith(":")) {
                const paramName = patternPart.slice(1);
                params[paramName] = decodeURIComponent(pathnamePart);
            }
            else if (patternPart !== pathnamePart) {
                return null;
            }
        }

        return params;
    }
}
