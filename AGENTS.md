# Developing Virgo

This file provides development guidance for contributors and coding agents.
It is not a runtime prompt for Virgo.

## Working together

- Build in small, self-contained milestones. Explain the approach and wait for
  approval before starting a new feature or expanding the agreed scope.
- Once a milestone is approved, complete its implementation and appropriate
  verification. Routine fixes within that scope do not require repeated approval.
- Prioritize shared understanding over speed. Explain what changed, why,
  how it was checked, and which files to read in order. Pause for review before
  moving to the next milestone.
- Use readable TypeScript and familiar React patterns. Prefer explicit functions
  to framework abstractions, speculative interfaces, and unnecessary dependencies.
- Preserve unrelated work. Use descriptive branch names without agent/tool names
  or a `codex/` prefix unless explicitly requested.

## Architecture

- React + Vite frontend; Hono backend; AI SDK for model integration.
- Keep App.tsx focused on entry-level composition. Give independent UI components
  their own files and manage UI state with React hooks. Keep network parsing
  separate from state and presentation; avoid custom action layers for simple state.
- Name hook files `useSomething.ts` under `client/hooks/` and component files
  `ComponentName.tsx` under `client/components/`. Give network utilities descriptive
  function-based names under `client/network/`; they are not hooks.
- Keep execution coordination in application code. Add an LLM orchestrator only
  when demonstrated needs justify it.
- Add agent roles and revision loops only when their responsibilities, boundaries,
  and verification criteria are clear. Avoid premature specialization.
- Keep model configuration centralized and provider-specific settings isolated.
- Runtime instructions live under server/prompts/, separately from this file.
- Use Arize AX, never Phoenix. Keep instrumentation at startup and use the
  supported AI SDK/OpenInference integration rather than duplicate model spans.
- Explain persistent data changes, instruction updates, and new dependencies.
- Prefer current stable releases verified against the live registry and official
  documentation. When integration peer requirements prevent using the latest
  release, select the newest compatible release and document the specific reason.

## Credentials and verification

- Never commit credentials, print their values, or put them in browser code.
- Use .env for local secrets and .env.example for documented variable names.
- Reuse credentials from other projects only with explicit user authorization.
  Keep key/space pairs and regions together. Confirm the destination and consent
  before enabling telemetry that exports conversation content.
- Keep verification lightweight for a rapidly evolving personal prototype.
  Retain focused automated checks for API spending limits and safety boundaries.
  Do not add UI, streaming, or general plumbing tests by default; use type checks,
  builds, and targeted manual checks instead. Discuss broader test coverage before
  adding it, rather than making coverage a requirement for every feature.
- Use synthetic text for live smoke checks. Clearly distinguish local tests,
  successful model calls, accepted trace exports, and verified AX trace arrival.
- Keep local development servers on loopback. Agree on authentication, privacy,
  and deployment scope before exposing an application publicly.

## Documentation

- Keep this file focused on durable working practices, not session history,
  temporary pauses, individual identities, or one-off authorizations.
- Keep product vision, supported capabilities, setup, and roadmap in the README.
- Write repository documentation for a new contributor without access to private
  conversations or session attachments. Distinguish implemented features from plans.
