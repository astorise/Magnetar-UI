# Magnetar UI (`Magnetar-UI`)

Cross-platform desktop application for [Magnetar](https://github.com/astorise/Magnetar) built with **Tauri v2**, backed by [Magnetar-server](https://github.com/astorise/Magnetar-server) over HTTP/SSE.

## Development

1. Start `magnetar-server` locally:
   ```bash
   cargo run --manifest-path ../Magnetar-server/Cargo.toml
   ```
2. Install frontend dependencies and run the app:
   ```bash
   npm install
   npm run dev        # Web preview on http://localhost:1420
   npm run tauri dev  # Native Tauri v2 desktop window
   ```

## Tests

```bash
npm run typecheck
npm test
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```
