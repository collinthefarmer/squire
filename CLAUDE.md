# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Squire is an event-driven D&D campaign application built with Bun and TypeScript. A WebSocket server broadcasts events to connected clients, enabling synchronized audio, visual, and game state across displays and devices.

## Documentation

- `/docs/ARCHITECTURE.md` — System overview (start here)
- `/docs/FEATURE_STATUS.md` — What's built, what's planned
- `/docs/standards/CODE_STYLE.md` — Shared coding rules (TypeScript, naming, functions, errors, logging, testing)
- `/docs/standards/SERVER_STANDARDS.md` — Server-specific rules (events, DI, services, state, Zod)
- `/docs/standards/CLIENT_STANDARDS.md` — Client-specific rules (AppStore, components, observables, CSS)

**All code must follow `/docs/standards/`.** Review the relevant standards doc before making significant changes.

## Runtime & Commands

This project uses **Bun** as the runtime and package manager. No npm, yarn, Express, or ts-node.

```bash
# Install all dependencies (run from root)
bun install

# Run the server, which also bundles and serves every registered client
bun run serve

# Server (in server/ directory)
cd server
bun run dev          # Development with hot reload
bun run serve        # Production
bun run type-check   # Type checking only

# Client (in clients/ts-web-client/ directory)
cd clients/ts-web-client
bun run type-check   # Type checking only

# Testing (either directory)
bun test
```

**Quick Start:**
1. Start the server: `bun run serve` (port 3000)
2. Open `http://localhost:3000` (display), `/master` (DM controls), or `/sandbox` (gesture playground)

The server bundles each client page with HMR unless `NODE_ENV=production`. Clients are registered in `server/src/client-apps.ts`: add an entry with the client's directory under `clients/` and its HTML pages to serve another client.

## Import Aliases

### Server (server/tsconfig.json)

- `@core/*` — Core infrastructure (DI, events, state, transport, HTTP + API handlers/routes)
- `@services/*` — Business logic services
- `@utils/*` — Utility functions
- `@types` — Type definitions
- `@schemas` — Zod validation schemas

### Client (clients/ts-web-client/tsconfig.json)

- `@shared/*` — Everything shared by both clients (catch-all under `src/shared/`)
- `@components/*` — Shared components (BaseComponent, sq-display, sq-layer)
- `@services/*` — Shared services (EventBus, AppStore, ConnectionService, image/layer/sound/font/asset)
- `@state/*` — Shared state reducers (audio, visual, clock)
- `@events/*` — EventBuilder
- `@effects/*` — Effect chain and definitions
- `@scene/*` — Scene types
- `@constants/*` — Display, drag, layer constants
- `@shared/styles/*` — Design tokens (`theme.css`), document reset (`base.css`)
- `@utils/*` — Utilities (logger, audio helpers)
- `@test-utils/*` — Test factories
- `@lib/*` — Standalone, wiring-free libraries under `src/lib/` (e.g. `panel-transform`)
- `@gestures` / `@gestures/*` — Gesture recognition system (stands alone at `src/lib/gestures/`)
- `@display/*` — Display-client code (wiring, components)
- `@master/*` — Master-client code (wiring, own services, components)
- `@types` — Type definitions (re-exported from server)
- `@schemas` — Zod schemas (re-exported from server)

## Architecture

See `/docs/ARCHITECTURE.md` for the full system overview.

- **Event-driven:** master client → server (validates + broadcasts) → display clients
- **Server:** thin event router with EventBus, StateStore, EventStore, and DI container
- **Clients:** Web Components + RxJS + lit-html, no framework
- **Shared reducers:** `apply{Domain}{Action}` functions in `@state/` keep event-to-state logic DRY

### File Structure

```
server/
├── src/
│   ├── core/           # DI, events, state, transport, HTTP
│   ├── services/       # Domain services (audio, image, clock, time)
│   ├── utils/          # Logger, state-helpers
│   ├── types.ts        # All TypeScript types
│   ├── schemas.ts      # All Zod schemas
│   ├── client-apps.ts  # Registry of clients under clients/ and the pages they serve
│   └── main.ts         # Entry point
└── public/             # Static assets (audio/, images/)

clients/ts-web-client/
├── src/
│   ├── shared/             # Code shared by both clients
│   │   ├── components/     #   BaseComponent, sq-display, sq-layer
│   │   ├── services/       #   EventBus, AppStore, ConnectionService, image/layer/sound/font/asset
│   │   ├── state/          #   Shared reducers (audio-channel-state, layer-state, clock-state)
│   │   ├── events/         #   EventBuilder
│   │   ├── effects/        #   Effect chain, definitions, presets
│   │   ├── scene/          #   Scene types
│   │   ├── constants/      #   Display, drag, layer constants
│   │   ├── styles/         #   theme.css (design tokens), base.css, display-vars
│   │   ├── utils/          #   Logger, audio helpers
│   │   └── test-utils/     #   Test factories
│   ├── lib/gestures/       # Gesture recognition (pointer tracking, recognizers)
│   ├── display/            # Display client (main.ts, index.html, services.ts, components/)
│   ├── master/             # Master client (main.ts, index.html, services/, components/)
│   └── sandbox/            # Dev playground for gestures
└── tsconfig.json
```

### Key Server Files

- `server/src/types.ts` — TypeScript types (discriminated unions, interfaces)
- `server/src/schemas.ts` — Zod schemas (runtime validation)
- `server/src/core/events/event-bus.ts` — Pub/sub event bus
- `server/src/core/di/container.ts` — DI container + `TOKENS`
- `server/src/core/state/state-store.ts` — Server state
- `server/src/core/transport/client-registry.ts` — WebSocket clients
- `server/src/core/events/replay-configs.ts` — EventStore replay transformations

### Key Client Files

- `clients/ts-web-client/src/shared/components/base-component.ts` — Web Component base class
- `clients/ts-web-client/src/shared/services/store.ts` — AppStore (reactive state container)
- `clients/ts-web-client/src/shared/services/connection-service.ts` — WebSocket with reconnection
- `clients/ts-web-client/src/shared/services/event-bus.ts` — Client-side pub/sub
- `clients/ts-web-client/src/shared/events/event-builder.ts` — Type-safe event construction

## Event Types

Events use `<domain>.<action>` dot-notation (e.g., `audio.play`, `visual.image.set`). Every event has `type`, `payload`, and `metadata` fields.

### Audio Events

- `audio.play` — Play audio on a channel
- `audio.pause` — Pause audio on a channel
- `audio.resume` — Resume paused audio (no-op if not paused)
- `audio.stop` — Stop audio and clear channel
- `audio.volume` — Set channel volume

### Visual Events

- `visual.image.set` — Set image on a layer
- `visual.image.clear` — Clear image from layer
- `visual.image.transform` — Transform image (position, scale, rotation)
- `visual.image.effect` — Apply/remove effects
- `visual.image.layer_config` — Configure layer (blend mode, opacity, z-index, visibility)

Static assets served from `server/public/audio/` and `server/public/images/`.

## Code Style

See `/docs/standards/CODE_STYLE.md` for full rules. Principles that apply everywhere:

- Early returns and guard clauses — keep happy path at lowest indentation
- White-space is meaningful — bookend related code between empty lines to convey grouping and importance
- Keep try blocks sparse — only wrap code that could throw
- Never cast to `any` or `unknown` — use type guards to assert types
- Logger class for all logging — no direct `console.*` calls
- Single responsibility, focused functions
