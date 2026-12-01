## ADDED Requirements

### Requirement: Streaming Chat Workspace
`Magnetar-UI` SHALL provide a multi-turn chat interface backed by `Magnetar-server`'s `POST /v1/chat/completions` endpoint with `stream: true`, markdown/code rendering, sampling controls, and local conversation history.

#### Scenario: User sends a prompt and receives streamed tokens
- **WHEN** a user submits a chat message while connected to a server with a loaded model
- **THEN** the UI SHALL stream tokens incrementally as SSE chunks arrive and persist the completed turn to local conversation history

#### Scenario: User cancels generation mid-stream
- **WHEN** a user clicks Stop during an active streamed response
- **THEN** the UI SHALL abort the HTTP request immediately, keep the partial response visible, and re-enable input

### Requirement: Model Management and System Status Views
`Magnetar-UI` SHALL display available and resident models (`GET /v1/models`, `GET /api/models/status`), allow loading/unloading models (`POST /api/models/load`, `POST /api/models/unload`), and display discovered Providers/Devices (`GET /api/system`).

#### Scenario: Operator loads and unloads a model from the UI
- **WHEN** the user triggers Load or Unload on a model card
- **THEN** the UI SHALL call `Magnetar-server`'s admin endpoint, show progress state, and refresh the active model badge upon completion
