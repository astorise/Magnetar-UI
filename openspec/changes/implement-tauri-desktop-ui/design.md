# Design: `Magnetar-UI` (Tauri v2 Desktop Client)

## Context
`Magnetar-UI` is a desktop frontend for `Magnetar-server`. Decoupling the UI process from the inference engine ensures fast frontend builds, zero GPU SDK coupling in the UI repo, shared VRAM residency with `Magnetar-cli`, and full crash isolation if a GPU driver or OOM terminates the server.

## Goals / Non-Goals
- **Goals**:
  - One-click local desktop launch via Tauri sidecar (`magnetar-server`), plus seamless switching to a remote `Magnetar-server` host.
  - Smooth, responsive SSE streaming chat with instant cancellation (`AbortController`).
  - Clean separation between Tauri native commands (process lifecycle, log tailing, persistent settings) and HTTP/SSE API calls to `Magnetar-server`.
- **Non-Goals**:
  - Embedding `magnetar-runtime` in-process.
  - Complex plugin marketplace in v0.1.

## Decisions
1. **Desktop shell: Tauri v2 (`src-tauri/`)**:
   - Uses `tauri-plugin-shell` for sidecar lifecycle (`magnetar-server` spawned on loopback `127.0.0.1:<port>` with an ephemeral/configured port and optional local API token).
   - Registers app exit hooks (`RunEvent::Exit`) to terminate the sidecar cleanly so no orphan `magnetar-server` process remains holding VRAM.
   - Buffers sidecar stdout/stderr in a ring buffer and emits Tauri events so the UI Diagnostics drawer displays live logs.
2. **Frontend stack: React + TypeScript + Vite**:
   - Thin typed client (`src/api/magnetarClient.ts`) targeting `Magnetar-server`'s OpenAI (`/v1/*`) and admin (`/api/*`, `/health`) endpoints.
   - Streaming implemented via `fetch` + `ReadableStream` SSE parser with `AbortController` tied to the UI Stop button.
   - Local conversation history persisted via Tauri store / local SQLite so conversations survive restarts without touching `Magnetar-server`.
3. **Crash isolation & recovery**:
   - If the sidecar exits unexpectedly, the Tauri shell emits a `server-exited` event with exit code and tail logs; the UI displays a non-blocking status banner with a **Restart Server** button.

## Risks / Trade-offs
- **Sidecar binary distribution**: Release builds of `Magnetar-UI` must fetch the target-triple `magnetar-server` binary from `astorise/Magnetar-server` releases before `tauri build`. During development, developers can point `Magnetar-UI` at a locally running `magnetar-server` (remote/dev mode) without bundling a sidecar.
