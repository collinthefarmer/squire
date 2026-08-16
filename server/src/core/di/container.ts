export class Container {
    private services: Map<symbol, unknown> = new Map();
    private factories: Map<symbol, () => unknown> = new Map();

    registerInstance<T>(token: symbol, instance: T): void {
        this.services.set(token, instance);
    }

    registerFactory<T>(token: symbol, factory: () => T): void {
        this.factories.set(token, factory);
    }

    resolve<T>(token: symbol): T {
        if (this.services.has(token)) {
            return this.services.get(token) as T;
        }

        const factory = this.factories.get(token);
        if (factory) {
            const instance = factory();
            this.services.set(token, instance);
            return instance as T;
        }

        throw new Error(`Service not found for token: ${token.toString()}`);
    }

    has(token: symbol): boolean {
        return this.services.has(token) || this.factories.has(token);
    }
}

export const TOKENS = {
    EventBus: Symbol("EventBus"),
    EventStore: Symbol("EventStore"),
    StateStore: Symbol("StateStore"),
    ClientRegistry: Symbol("ClientRegistry"),
    AudioService: Symbol("AudioService"),
    ImageService: Symbol("ImageService"),
    CountdownService: Symbol("CountdownService"),
    TimeService: Symbol("TimeService"),
};
