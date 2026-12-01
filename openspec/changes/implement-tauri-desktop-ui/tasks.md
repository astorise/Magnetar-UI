## 1. Tauri v2 & Frontend Bootstrap
- [ ] 1.1 Initialize Tauri v2 workspace (`src-tauri/` Rust crate + React/TypeScript/Vite frontend) with cross-platform bundle config (Windows, macOS, Linux)
- [ ] 1.2 Configure `tauri-plugin-shell` for `magnetar-server` sidecar (`externalBin`) and clean `RunEvent::Exit` child process shutdown
- [ ] 1.3 Implement Rust sidecar manager commands (`start_server`, `stop_server`, `restart_server`, `server_status`, ring-buffered log streaming)

## 2. `Magnetar-server` HTTP/SSE Client & Settings
- [ ] 2.1 Implement typed TypeScript client (`src/api/magnetarClient.ts`) for `/health`, `/api/system`, `/api/models/*`, `/v1/models`, and `/v1/chat/completions` (SSE streaming + `AbortController`)
- [ ] 2.2 Implement Settings view supporting Local Sidecar vs Remote Server mode (`baseUrl`, optional `apiKey`) with live `/health` connectivity check

## 3. Desktop UI Views
- [ ] 3.1 Implement Chat workspace (conversation sidebar, local persistence, streaming markdown/code renderer, Stop button, sampling controls)
- [ ] 3.2 Implement Model Manager view (available/loaded models list, Load/Unload actions, active model selector)
- [ ] 3.3 Implement System & Diagnostics drawer (Providers/Devices from `/api/system`, connection indicator, live sidecar logs, Restart button on crash)

## 4. Testing, Packaging & CI
- [ ] 4.1 Add frontend unit tests (SSE parser, API client, cancellation) and Rust tests for sidecar lifecycle state machine
- [ ] 4.2 Add multi-OS GitHub Actions CI (`ubuntu-latest`, `windows-latest`, `macos-latest`) checking Rust (`fmt`, `clippy`, `test`) and frontend (`typecheck`, `lint`, `build`)
- [ ] 4.3 Document development workflow (connecting to local `magnetar-server`) and release sidecar bundling in `README.md`
