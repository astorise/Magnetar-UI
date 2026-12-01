# Proposal: Implement Tauri v2 Desktop Application (`Magnetar-UI`)

## Why
Users running Magnetar locally need a fast, lightweight, cross-platform desktop interface (Windows, macOS, Linux) to manage models, monitor hardware Providers/Devices, and chat with local models without manually invoking terminal commands or configuring third-party web UIs.

Building `Magnetar-UI` with **Tauri v2** provides a native desktop footprint far lighter than Electron while keeping strict process isolation from inference: `Magnetar-UI` talks exclusively to `Magnetar-server` over HTTP/SSE, either by launching `magnetar-server` locally as a Tauri sidecar or by connecting to a remote GPU server.

## What Changes
- Initialize a Tauri v2 desktop project (`src-tauri/` Rust shell + TypeScript/React + Vite frontend).
- Implement dual connection modes:
  - **Local sidecar mode**: launch, health-check, stream logs from, and cleanly stop/restart a bundled `magnetar-server` binary via Tauri `externalBin`.
  - **Remote server mode**: connect to any user-configured `Magnetar-server` URL (`http://...` / `https://...`) with optional Bearer API key stored securely.
- Implement core desktop UI views:
  - **Chat workspace**: multi-turn conversations, real-time SSE token streaming, stop/cancel button, markdown & code syntax rendering, conversation persistence (local SQLite/JSON), sampling parameters (`temperature`, `top_p`, `max_tokens`, system prompt).
  - **Model Manager**: list available/loaded models (`GET /v1/models`, `GET /api/models/status`), load/unload models (`POST /api/models/load`, `POST /api/models/unload`), and inspect active model metadata.
  - **System & Diagnostics**: display discovered Providers/Devices (`GET /api/system`), server status indicator, live sidecar logs, and one-click server restart on failure.
- Add cross-platform CI (`ubuntu-latest`, `windows-latest`, `macos-latest`) and Tauri bundle configuration.

## Capabilities

### New Capabilities
- `desktop-ui-shell`: Cross-platform Tauri v2 desktop interface providing streaming chat, local conversation history, model management, and hardware/provider status views.
- `server-connection-and-sidecar`: HTTP/SSE client for `Magnetar-server` with automatic local sidecar lifecycle management, remote endpoint switching, crash isolation, and graceful shutdown.

### Modified Capabilities
- None (initial implementation of `Magnetar-UI`).

## Non-Goals
- Linking `magnetar-runtime`, `wasmtime`, or native GPU providers directly into the Tauri UI binary.
- Re-implementing model inference, tokenization, or OpenAI API routing inside the frontend or Tauri shell.
- Hosting multi-user cloud accounts or syncing conversations to external cloud services.

## Impact
- Delivers a turnkey desktop experience for Magnetar while reusing the exact same `Magnetar-server` HTTP/OpenAI contract consumed by `Magnetar-cli` and third-party clients.
