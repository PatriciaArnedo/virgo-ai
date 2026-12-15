# virgo.ai

A personal AI assistant designed to be resourceful, organized, thoughtful, and
attentive to detail. Virgo aims to help people turn everyday requests into useful
results, with clear tradeoffs and control over what the assistant remembers and does.

The project is an early prototype built with readable TypeScript. Today it supports
text conversations and bounded web research. Independent critique and durable
preferences are planned, not yet implemented.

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
- Optionally searches the web and reads discovered pages through Tavily, with live
  activity indicators and numbered source links marked as snippets or page reads.

There is no critic, revision loop, database, durable feedback,
LLM orchestrator, or voice yet.

## Optional web research

Set `TAVILY_API_KEY` in `.env` and restart the API server. Leave it blank for chat
only. No extra dependency is required: `server/tavily.ts` uses the hosted Search
and Extract HTTP APIs. Queries and requested page URLs are sent to Tavily; results
are sent to the model and, when tracing is enabled, to Arize AX.

Virgo chooses when to use `search_web` and `read_pages`; ordinary chat can answer
without tools. The application owns the loop and limits, not a hosted research
agent. The provider interface is isolated from model configuration so either can
be changed separately.

Each turn has a maximum of 3 searches, 6 page attempts (up to 3 per read call),
6 tool calls, and 6 model steps, with the final step reserved for answering.
The total deadline is 120 seconds; new research stops after 85 seconds. Searches
return at most 5 results. Both APIs explicitly use basic depth, with search
auto-parameters disabled; these are limits, not a guarantee of free usage.
Check the provider dashboard for your plan and credit consumption.

Only public HTTPS URLs discovered in this turn can be sent to page extraction.
The model selects source IDs; the application resolves the original URLs.
Virgo does not directly fetch those URLs, crawl sites, sign in, purchase, or book.
Evidence is bounded to 1,500 characters per snippet and 8,000 per page. Some pages
cannot be extracted or may be stale. The interface distinguishes a snippet from a
page read, and shows partial-failure and unmatched-citation warnings. A linked
source means it was retrieved, not that every claim has been independently checked.
Web content is treated as untrusted evidence in the runtime instructions; this is
not a complete defense against prompt injection.

Research sources and budgets are local to a turn. Source links stay visible in
the browser conversation, but only user/assistant text is sent on follow-ups;
tool outputs are not retained as persistent memory. Important facts should be
researched again when needed. Refresh clears the conversation.

## Read the code in this order

1. `client/App.tsx`: the entry wrapper renders `components/ChatPage.tsx`, which
   composes the sidebar, conversation, composer, and privacy notice. Each UI
   component lives in its own file under `client/components/`.
   `client/hooks/useChat.ts` owns conversation state with React `useState` and
   sends `POST /api/chat`; `useServiceStatus.ts` reads service availability.
   `client/network/readChatStream.ts` only parses response events from the network.
2. `shared/chat.ts`: Zod schemas describe and validate the request/response.
3. `server/app.ts`: Hono validates the request and handles success or failure.
4. `server/chat.ts`: reads instructions and runs the bounded AI SDK tool loop.
5. `server/research.ts`: owns tool budgets, evidence, sources, and warnings.
6. `server/tavily.ts`: adapts hosted search/extraction to a small provider interface.
7. `server/models.ts`: centralizes the OpenAI adapter and provider settings.
8. `server/index.ts`: reads configuration, optionally initializes telemetry,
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

When enabled, prompts, responses, research queries, and tool results are sent to
the selected AX destination. The existing AI SDK integration creates tool spans;
the application does not add duplicate spans around the same tool executions.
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

Automated tests focus on API spending limits and safety boundaries: bounded
research, basic-tier requests, cancellation, input validation, safe Tavily errors,
and URL restrictions. UI, streaming, and general plumbing are checked
manually while the prototype evolves; comprehensive test coverage is not a goal.

`npm run smoke` makes one **real, paid** model request using synthetic text. It
honors `ARIZE_TRACING_ENABLED`; leave that false to run without exporting traces.
Use `npm run smoke -- --session` for two paid turns sharing one session ID, to
verify conversation grouping. Confirm both emitted traces in AX when tracing is on.

`npm run smoke -- --research` uses synthetic public documentation queries to
exercise real search, extraction, and synthesis. It consumes model tokens and
Tavily credits, and asserts that a successfully read page was cited. Check AX for
the search/read tool spans under the logged session and trace ID.

## Development direction

Planned capabilities include research evaluations, an independent critic with a
bounded revision loop, and persistent conversation context and user-approved preferences.
These should be introduced as small, independently verifiable changes with clear
privacy and permission boundaries.
