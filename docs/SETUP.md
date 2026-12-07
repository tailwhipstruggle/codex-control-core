# Setup — using the control core

`codex-control-core` is a dependency-free ESM library (Node 20+)
that speaks to a local Codex install over its three transports.
It contains no policy: no thread registries, no tokens on disk, no
guardrails. Callers (such as `codex-mcp-bridge`) supply those.

## Consume it

- **As a package:** install from the git repo or a local path and
  import from the root or the per-module subpaths
  (`codex-control-core/pipe-client`, `/ws-client`, `/session`,
  `/rollout`, `/handover`). Type declarations ship alongside.
- **Vendored:** copy `src/*.mjs` into your project. The bridge
  does exactly this (`scripts/sync-core.mjs` there refreshes the
  vendored copies); the modules have no imports outside `src/`
  itself, so a flat copy works.

## Module map

| Module | What it does |
|---|---|
| `pipe-client` | Codex Desktop's app-tools pipe: discovery (enumerate pipes, accept only a host exposing the thread tools), length-prefixed JSON-RPC framing, tool calls |
| `ws-client` | Minimal RFC 6455 WebSocket client for `codex app-server` (capability-token auth via the `Authorization` header), request/response correlation, notification routing |
| `session` | `AppServerSession`: a persistent app-server connection with `waitForTurn` (completion from the `turn/completed` notification, inactivity watchdog, overall timeout) and turn lifecycle wrappers |
| `rollout` | Locate and summarize a thread's rollout JSONL (turn contexts, agent text, token usage) — the read-only ground truth |
| `handover` | Writer-lock paths and polling, plus check-in/check-out of a thread between Desktop and a shared server via archive/unarchive |

## Develop

```
npm test   # node --test, scripted fake transports, no live Codex needed
```

The tests are the specification for the wire behaviors: pipe
framing and caps, session watchdog semantics, and the handover
sequences (including the rollback-on-unconfirmed-release contract).

## Protocol facts worth knowing before you change anything

- The Desktop backend serves its parent over inherited stdio; it
  exposes **no** dialable listener. The app-tools pipe is the only
  programmatic way into Desktop-owned threads.
- Pipe framing is 4-byte little-endian length-prefixed JSON-RPC
  with an 8 MiB cap; pipe names rotate on every Desktop restart,
  so discovery is per-connection, never cached.
- A shared app-server is stock `codex app-server` with
  `--ws-auth capability-token`; the token travels in the
  `Authorization` header, which is why the WS client is hand-rolled
  (the platform WebSocket cannot set headers).
- The coordination model built on these primitives — routes,
  writer lock, handover discipline — is documented in the bridge
  repo's `docs/COORDINATION.md`.
