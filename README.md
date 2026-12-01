# Magnetar UI (`Magnetar-UI`)

Cross-platform desktop application for [Magnetar](https://github.com/astorise/Magnetar) built with **Tauri v2**, backed by [Magnetar-server](https://github.com/astorise/Magnetar-server) over HTTP/SSE.

## Architecture
- **Local mode**: manages `magnetar-server` as a Tauri sidecar (`externalBin`) with automatic startup, log streaming, crash isolation, and clean shutdown.
- **Remote mode**: connects to any remote `Magnetar-server` URL with optional Bearer token authentication.
- **Zero runtime coupling**: `magnetar-runtime` and GPU providers stay inside `Magnetar-server`.

See `openspec/changes/implement-tauri-desktop-ui/` for the full implementation specification and task breakdown.
