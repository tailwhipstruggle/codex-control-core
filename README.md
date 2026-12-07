# Codex Control Core

The shared Codex control layer: dependency-free Node (ESM) clients for
the three transports that can drive a local Codex install —

- **App-tools pipe** (`src/pipe-client.mjs`) — length-prefixed JSON-RPC
  over the Windows named pipes exposed by the Codex Desktop backend;
  discovery probes `tools/list` and accepts only a host exposing
  `codex_app` thread tools.
- **Shared app-server WebSocket** (`src/ws-client.mjs`) — a hand-rolled
  RFC 6455 client (Node's global WebSocket cannot set the Authorization
  header) plus the capability-token handshake and `initialize` flow for
  a stock `codex app-server` endpoint, including the
  `expectedTurnId`-guarded turn operations the protocol supports.
- **Rollout files** (`src/rollout.mjs`) — read-only discovery and
  summarization of a thread's on-disk rollout JSONL under
  `~/.codex/sessions`.

Protocol only — no product policy. Callers supply their own caller
identity, guardrails, and credential locations.

**Consumers:** Codex MCP Bridge (Muse specifics; vendors these modules
under `src/helper/core/`) and, when its development resumes, the Codex
Anywhere GUI (which today carries its own TypeScript implementation of
the same protocols — the fork was this code's donor and reference).

**Status:** Extracted from the verified Codex MCP Bridge helper on
2026-12-07 (milestones T1–T6 all passed against this code). Zero
dependencies, no build step.

## Layout

- `src/pipe-client.mjs` — `PipeClient`, `discoverAppToolsPipe`, `callToolRaw`, `parsePayload`
- `src/ws-client.mjs` — `WsClient`, `connectAppServer`
- `src/rollout.mjs` — `findRollout`, `rolloutSummary`, `textOf`
- `src/index.mjs` — public surface
