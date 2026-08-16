import type { ServerWebSocket } from "bun";
import { Logger } from "@utils/logger";
import type { Container } from "@core/di/container";
import type { EventStore } from "@core/events/event-store";
import type { ClientRegistry } from "./client-registry";
import type { Event, ConnectedClient, WebSocketData } from "@types";
import { eventSchema } from "@schemas";
import { ZodError } from "zod";
import { TOKENS } from "@core/di/container";

const logger = new Logger("WebSocket");

function generateClientId(): string {
    return `client-${Date.now()}-${Math.random().toString(36).substring(7)}`;
}

export function routeMessage(
    container: Container,
    clientRegistry: ClientRegistry,
    clientId: string,
    message: string,
): void {
    try {
        const parsed = JSON.parse(message);

        const validationResult = eventSchema.safeParse(parsed);

        if (!validationResult.success) {
            logger.error("Invalid event received:", {
                clientId,
                errors: validationResult.error.format,
                receivedData: parsed,
            });
            return;
        }

        const event = validationResult.data;

        const validatedEvent: Event = {
            ...event,
            metadata: {
                ...event.metadata,
                timestamp: Date.now(),
                source: clientId,
            },
        };

        if (event.type.startsWith("webrtc.")) {
            const targetId = (event.payload as { targetClientId: string })
                .targetClientId;
            clientRegistry.sendToClient(targetId, validatedEvent);
            return;
        }

        const eventStore = container.resolve<EventStore>(TOKENS.EventStore);
        eventStore.append(validatedEvent);
    } catch (error) {
        if (error instanceof ZodError) {
            logger.error("Validation error", { errors: error.format() });
        } else {
            const detail = error instanceof Error ? error.stack ?? error.message : String(error);
            logger.error("Failed to route message", { clientId, error: detail });
        }
    }
}

function broadcastClientList(clientRegistry: ClientRegistry): void {
    const allClients = clientRegistry.getAllClients();
    const displays = allClients
        .filter((c) => c.type === "display")
        .map((c) => ({ id: c.id, type: c.type }));

    const event: Event = {
        type: "system.client_list",
        payload: { displays },
        metadata: { timestamp: Date.now(), source: "server" },
    };

    for (const client of allClients) {
        if (client.type === "master") {
            clientRegistry.sendToClient(client.id, event);
        }
    }
}

export function createWebSocketHandlers(
    container: Container,
    eventStore: EventStore,
    clientRegistry: ClientRegistry,
) {
    return {
        open(ws: ServerWebSocket<WebSocketData>) {
            const { clientId, clientType } = ws.data;

            logger.info("Client connected", { clientId, role: clientType });

            const client: ConnectedClient = {
                id: clientId,
                type: clientType,
                ws,
                connectedAt: Date.now(),
            };

            clientRegistry.register(client);

            ws.send(
                JSON.stringify({
                    type: "system.connected",
                    payload: { clientId },
                    metadata: { timestamp: Date.now(), source: "server" },
                }),
            );

            const replayEvents = eventStore.getReplayEvents();

            if (replayEvents.length > 0) {
                ws.send(JSON.stringify(replayEvents));
            }

            logger.debug(
                `Client ${clientId} (${clientType}) synced with ${replayEvents.length} events`,
            );

            broadcastClientList(clientRegistry);
        },

        message(
            ws: ServerWebSocket<WebSocketData>,
            message: string | Buffer,
        ) {
            const clientId = ws.data.clientId;
            const messageStr =
                typeof message === "string" ? message : message.toString();

            routeMessage(container, clientRegistry, clientId, messageStr);
        },

        close(ws: ServerWebSocket<WebSocketData>) {
            const { clientId, clientType } = ws.data;

            logger.info("Client disconnected", { clientId, role: clientType });

            clientRegistry.unregister(clientId);
            broadcastClientList(clientRegistry);
        },
    };
}

export function getUpgradeData(clientType: "master" | "display"): WebSocketData {
    return {
        clientId: generateClientId(),
        clientType,
    };
}
