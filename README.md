# virgo.ai

A personal AI assistant designed to be resourceful, organized, thoughtful, and
attentive to detail. Virgo aims to help people turn everyday requests into useful
results, with clear tradeoffs and control over what the assistant remembers and does.

The project is an early prototype built with readable TypeScript. Today it supports
text conversations; research, independent critique, and durable preferences are
planned, not yet implemented.

## Goals

- Help with a broad range of everyday tasks, rather than a single specialization.
- Improve answers through independent critique and bounded revision.
- Learn from explicit, user-approved feedback and preferences, with inspectable
  changes rather than silent updates to lasting instructions.
- Make behavior understandable through clear boundaries and optional observability.
- Keep model configuration centralized and provider-specific code isolated.

## Run locally

Requires Node.js 24 or newer. Run commands from this directory.

```sh
npm ci
cp .env.example .env
# Set OPENAI_API_KEY in .env before starting.
npm run dev
```

If you already have a `.env`, skip the copy step and update it as needed.
Open http://127.0.0.1:5173. Vite proxies `/api` to Hono on port 3001.
Both servers bind to loopback. This is a local app with no authentication or
public deployment configuration.

For the built UI, run `npm run build`, then `npm start` and open
http://127.0.0.1:3001. The backend runs TypeScript using `tsx` in both modes.

## What this version does

- Sends a text conversation to OpenAI through the AI SDK Responses provider.
- Uses `IMPLEMENTER_MODEL` from `.env` (initially `gpt-6.2-sol`).
- Loads a small runtime instruction file for each turn.
- Displays the complete response, with loading and recoverable error states.
- Keeps conversation context in browser memory until refresh or New conversation.
- Validates requests before calling the model; limits history, input, output,
  execution time, and retries. At 20 exchanges, start a new conversation.
- Keeps API keys on the server. Provider errors are not returned to the browser.

There is no research tool, critic, revision loop, database, durable feedback,
LLM orchestrator, or voice yet.

## Read the code in this order

1. `client/App.tsx`: the interface holds messages and sends `POST /api/chat`.
2. `shared/chat.ts`: Zod schemas describe and validate the request/response.
3. `server/app.ts`: Hono validates the request and handles success or failure.
4. `server/chat.ts`: reads instructions and makes exactly one `generateText` call.
5. `server/models.ts`: centralizes the OpenAI adapter and provider settings.
6. `server/index.ts`: reads configuration, optionally initializes telemetry,
   creates the model, and starts the server.

`server/prompts/shared.md` controls Virgo's runtime behavior. `AGENTS.md` provides
development guidance for contributors and coding agents. These have separate purposes.

The one injected `reply` function in `createApp` lets tests verify request handling
without spending API credits. It is not a generic agent framework. A later critic
can be coordinated by a small TypeScript function behind this same endpoint.

## Optional tracing

Tracing is opt-in: `ARIZE_TRACING_ENABLED=false` is the default.
When false, no tracer provider or exporter is registered and AI SDK telemetry is
disabled. Arize credentials are not required to run the app in this mode.

The Arize AX integration lives in `server/telemetry.ts`. Before enabling it,
confirm the destination account, space, project, and region, and whether exporting
conversation content is appropriate. Configure the Arize variables documented in
`.env.example`, then explicitly set `ARIZE_TRACING_ENABLED=true`.

When enabled, prompts and responses are sent to the selected AX destination.
The same session ID groups turns from one conversation. Graceful shutdown flushes
spans. A successful model response alone does not verify that traces arrived.

## Dependencies

The stack is React + Vite, Hono, AI SDK, TypeScript, and Zod. Exact direct versions
and `package-lock.json` make installs repeatable. Prefer current stable releases
when upgrading, subject to integration compatibility.

OpenTelemetry is the compatibility exception: `sdk-trace-node` 2.12.1 requires
API `<1.10.0`, and the OpenInference processor uses the 2.x trace SDK. We use the
compatible API 1.9 patch, resources 2.12.1, and OTLP exporter 0.223.2.
Exporter 0.302 requires API 1.10 and resources 3.x. Installing those
together fails peer resolution; we do not use `--force` or `--legacy-peer-deps`.
Recheck compatibility before future upgrades.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

Tests cover conversation history, invalid/oversized requests, unsupported roles,
provider errors, configuration errors, and the default tracing-off behavior.

`npm run smoke` makes one **real, paid** model request using synthetic text. It
honors `ARIZE_TRACING_ENABLED`; leave that false to run without exporting traces.
Use `npm run smoke -- --session` for two paid turns sharing one session ID, to
verify conversation grouping. Confirm both emitted traces in AX when tracing is on.

## Development direction

Planned capabilities include an independent critic with a bounded revision loop,
research tools, and persistent conversation context and user-approved preferences.
These should be introduced as small, independently verifiable changes with clear
privacy and permission boundaries.
