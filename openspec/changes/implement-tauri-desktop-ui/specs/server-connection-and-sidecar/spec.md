## ADDED Requirements

### Requirement: Strict Process Isolation from `magnetar-runtime`
`Magnetar-UI` SHALL communicate with `Magnetar-server` over HTTP/SSE only and SHALL NOT link `magnetar-runtime`, `wasmtime`, or native GPU providers directly into the Tauri binary.

#### Scenario: Server crash does not crash the desktop UI
- **WHEN** the local `magnetar-server` sidecar exits unexpectedly (e.g. GPU driver error or OOM)
- **THEN** the Tauri window SHALL remain responsive, display the failure status and recent server logs, and offer a one-click Restart action

### Requirement: Dual Connection Modes (Local Sidecar & Remote Server)
`Magnetar-UI` SHALL support both launching a bundled `magnetar-server` sidecar on loopback (`127.0.0.1`) and connecting to a user-configured remote `Magnetar-server` URL with optional Bearer token authentication.

#### Scenario: Clean shutdown terminates local sidecar
- **WHEN** the user quits `Magnetar-UI` while running in local sidecar mode
- **THEN** the Tauri shell SHALL terminate the child `magnetar-server` process before exiting so VRAM/RAM is released

#### Scenario: Switching to a remote server URL
- **WHEN** the user configures a remote `Magnetar-server` base URL and optional API key in Settings
- **THEN** the UI SHALL validate connectivity via `GET /health` and route subsequent `/v1/*` and `/api/*` requests to the configured endpoint
