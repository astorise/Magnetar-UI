import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChatMessage,
  MagnetarClient,
  ResidentModelInfo,
  SystemInfo,
} from "./api/magnetarClient";
import {
  SidecarStatus,
  extractPort,
  getSidecarLogs,
  getSidecarStatus,
  isTauriRuntime,
  startSidecar,
  stopSidecar,
} from "./api/sidecarClient";

type Tab = "chat" | "models" | "system" | "settings";

interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
}

interface SettingsState {
  mode: "sidecar" | "remote";
  baseUrl: string;
  apiKey: string;
  temperature: number;
  maxTokens: number;
}

const STORAGE_CONVS = "magnetar_ui_conversations_v1";
const STORAGE_SETTINGS = "magnetar_ui_settings_v1";

const DEFAULT_SETTINGS: SettingsState = {
  mode: "sidecar",
  baseUrl: "http://127.0.0.1:11434",
  apiKey: "",
  temperature: 0.7,
  maxTokens: 512,
};

function loadSettings(): SettingsState {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // Ignore corrupt localStorage.
  }
  return DEFAULT_SETTINGS;
}

function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_CONVS);
    if (raw) {
      const parsed = JSON.parse(raw) as Conversation[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore corrupt localStorage.
  }
  return [{ id: crypto.randomUUID(), title: "New Chat", messages: [] }];
}

export default function App() {
  const [tab, setTab] = useState<Tab>("chat");
  const [settings, setSettings] = useState<SettingsState>(loadSettings);
  const [conversations, setConversations] = useState<Conversation[]>(loadConversations);
  const [activeConvId, setActiveConvId] = useState<string>(() => conversations[0].id);

  const [models, setModels] = useState<ResidentModelInfo[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [connected, setConnected] = useState<boolean>(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const tauriAvailable = useMemo(() => isTauriRuntime(), []);
  const [sidecarStatus, setSidecarStatus] = useState<SidecarStatus | null>(null);
  const [sidecarLogs, setSidecarLogs] = useState<string[]>([]);
  const [sidecarBusy, setSidecarBusy] = useState<boolean>(false);

  const [input, setInput] = useState<string>("");
  const [streaming, setStreaming] = useState<boolean>(false);
  const [busyModel, setBusyModel] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const client = useMemo(
    () => new MagnetarClient({ baseUrl: settings.baseUrl, apiKey: settings.apiKey }),
    [settings.baseUrl, settings.apiKey],
  );

  const activeConv =
    conversations.find((c) => c.id === activeConvId) ?? conversations[0];

  useEffect(() => {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_CONVS, JSON.stringify(conversations));
  }, [conversations]);

  async function refreshSidecarState() {
    if (!tauriAvailable) return;
    try {
      const [status, logs] = await Promise.all([
        getSidecarStatus(),
        getSidecarLogs(),
      ]);
      setSidecarStatus(status);
      setSidecarLogs(logs);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  }

  async function refreshServerState() {
    if (tauriAvailable) {
      void refreshSidecarState();
    }
    try {
      await client.health();
      setConnected(true);
      setStatusError(null);
      const [modelList, sys] = await Promise.all([
        client.modelsStatus(),
        client.systemInfo(),
      ]);
      setModels(modelList);
      setSystemInfo(sys);
      if (modelList.length === 0) {
        setSelectedModel("");
      } else if (!modelList.some((m) => m.id === selectedModel)) {
        const preferred = modelList.find((m) => m.loaded) ?? modelList[0];
        setSelectedModel(preferred.id);
      }
    } catch (err) {
      setConnected(false);
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleStartSidecar() {
    if (!tauriAvailable || sidecarBusy) return;
    setSidecarBusy(true);
    setStatusError(null);
    try {
      const status = await startSidecar({ port: extractPort(settings.baseUrl) });
      setSidecarStatus(status);
      setSidecarLogs(await getSidecarLogs());
      window.setTimeout(() => void refreshServerState(), 500);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setSidecarBusy(false);
    }
  }

  async function handleStopSidecar() {
    if (!tauriAvailable || sidecarBusy) return;
    setSidecarBusy(true);
    setStatusError(null);
    try {
      const status = await stopSidecar();
      setSidecarStatus(status);
      setSidecarLogs(await getSidecarLogs());
      void refreshServerState();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setSidecarBusy(false);
    }
  }

  useEffect(() => {
    void refreshServerState();
    const timer = window.setInterval(() => void refreshServerState(), 10000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  function createConversation() {
    const conv: Conversation = {
      id: crypto.randomUUID(),
      title: "New Chat",
      messages: [],
    };
    setConversations((prev) => [conv, ...prev]);
    setActiveConvId(conv.id);
    setTab("chat");
  }

  function deleteConversation(id: string) {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length === 0) {
        const fresh: Conversation = {
          id: crypto.randomUUID(),
          title: "New Chat",
          messages: [],
        };
        setActiveConvId(fresh.id);
        return [fresh];
      }
      if (activeConvId === id) {
        setActiveConvId(next[0].id);
      }
      return next;
    });
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text || streaming || !selectedModel) return;

    const userMsg: ChatMessage = { role: "user", content: text };
    const assistantMsg: ChatMessage = { role: "assistant", content: "" };
    const convId = activeConv.id;
    const history = [...activeConv.messages, userMsg];

    setInput("");
    setStreaming(true);
    setStatusError(null);

    setConversations((prev) =>
      prev.map((c) =>
        c.id === convId
          ? {
              ...c,
              title: c.messages.length === 0 ? text.slice(0, 36) : c.title,
              messages: [...history, assistantMsg],
            }
          : c,
      ),
    );

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await client.streamChat({
        model: selectedModel,
        messages: history,
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        signal: controller.signal,
        onToken: (token) => {
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== convId) return c;
              const msgs = [...c.messages];
              const last = msgs[msgs.length - 1];
              if (last && last.role === "assistant") {
                msgs[msgs.length - 1] = {
                  ...last,
                  content: last.content + token,
                };
              }
              return { ...c, messages: msgs };
            }),
          );
        },
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        setStatusError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  async function toggleModel(model: ResidentModelInfo) {
    setBusyModel(model.id);
    setStatusError(null);
    try {
      if (model.loaded) {
        await client.unloadModel(model.id);
      } else {
        await client.loadModel(model.id);
      }
      await refreshServerState();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyModel(null);
    }
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className={`dot ${connected ? "online" : "offline"}`} />
          <strong>Magnetar UI</strong>
        </div>

        <nav className="nav">
          <button className={tab === "chat" ? "active" : ""} onClick={() => setTab("chat")}>
            Chat
          </button>
          <button className={tab === "models" ? "active" : ""} onClick={() => setTab("models")}>
            Models ({models.filter((m) => m.loaded).length})
          </button>
          <button className={tab === "system" ? "active" : ""} onClick={() => setTab("system")}>
            System
          </button>
          <button className={tab === "settings" ? "active" : ""} onClick={() => setTab("settings")}>
            Settings
          </button>
        </nav>

        <div className="conv-header">
          <span>Conversations</span>
          <button className="small-btn" onClick={createConversation}>
            + New
          </button>
        </div>
        <div className="conv-list">
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`conv-item ${c.id === activeConv.id ? "selected" : ""}`}
              onClick={() => {
                setActiveConvId(c.id);
                setTab("chat");
              }}
            >
              <span className="conv-title">{c.title}</span>
              <button
                className="icon-btn"
                title="Delete"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteConversation(c.id);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </aside>

      <main className="main">
        {statusError && (
          <div className="banner error">
            <span>{statusError}</span>
            <button onClick={() => void refreshServerState()}>Retry</button>
          </div>
        )}

        {tab === "chat" && (
          <section className="chat-view">
            <header className="topbar">
              <label>
                Model:
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  disabled={models.length === 0}
                >
                  {models.length === 0 ? (
                    <option value="">No models available</option>
                  ) : (
                    models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id} {m.loaded ? "(loaded)" : ""}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <span className="muted">Server: {settings.baseUrl}</span>
            </header>

            <div className="messages">
              {activeConv.messages.length === 0 && (
                <div className="empty">
                  {selectedModel
                    ? `Send a message to start chatting with ${selectedModel}.`
                    : "Connect to a server and select a model to start chatting."}
                </div>
              )}
              {activeConv.messages.map((m, idx) => (
                <div key={idx} className={`msg ${m.role}`}>
                  <div className="msg-role">{m.role}</div>
                  <pre className="msg-body">{m.content || (streaming ? "..." : "")}</pre>
                </div>
              ))}
            </div>

            <div className="composer">
              <textarea
                rows={3}
                placeholder="Ask Magnetar..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
              />
              {streaming ? (
                <button className="danger" onClick={stopStreaming}>
                  Stop
                </button>
              ) : (
                <button
                  className="primary"
                  onClick={() => void sendMessage()}
                  disabled={!input.trim() || !selectedModel}
                >
                  Send
                </button>
              )}
            </div>
          </section>
        )}

        {tab === "models" && (
          <section className="panel">
            <div className="panel-header">
              <h2>Model Manager</h2>
              <button onClick={() => void refreshServerState()}>Refresh</button>
            </div>
            <div className="card-grid">
              {models.map((m) => (
                <div key={m.id} className="card">
                  <div className="card-title">
                    <strong>{m.id}</strong>
                    <span className={`badge ${m.loaded ? "online" : ""}`}>
                      {m.loaded ? "Loaded" : "Unloaded"}
                    </span>
                  </div>
                  <p className="muted">Provider: {m.provider}</p>
                  <p className="muted">Active requests: {m.active_requests}</p>
                  <button
                    disabled={busyModel === m.id}
                    onClick={() => void toggleModel(m)}
                  >
                    {busyModel === m.id ? "Working..." : m.loaded ? "Unload" : "Load"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "system" && (
          <section className="panel">
            <div className="panel-header">
              <h2>System & Providers</h2>
              <button onClick={() => void refreshServerState()}>Refresh</button>
            </div>
            {tauriAvailable ? (
              <div className="card sidecar-card">
                <div className="card-title">
                  <strong>Local Sidecar</strong>
                  <span
                    className={`badge ${sidecarStatus?.phase === "running" ? "online" : ""}`}
                  >
                    {sidecarStatus?.phase ?? "stopped"}
                  </span>
                </div>
                <p className="muted">
                  Port: {sidecarStatus?.port ?? extractPort(settings.baseUrl)}
                  {sidecarStatus?.pid ? ` · PID: ${sidecarStatus.pid}` : ""}
                  {sidecarStatus?.last_exit_code !== null &&
                  sidecarStatus?.last_exit_code !== undefined
                    ? ` · Exit code: ${sidecarStatus.last_exit_code}`
                    : ""}
                </p>
                <div className="button-row">
                  <button
                    className="primary"
                    disabled={sidecarBusy || sidecarStatus?.phase === "running"}
                    onClick={() => void handleStartSidecar()}
                  >
                    Start Sidecar
                  </button>
                  <button
                    className="danger"
                    disabled={sidecarBusy || sidecarStatus?.phase !== "running"}
                    onClick={() => void handleStopSidecar()}
                  >
                    Stop Sidecar
                  </button>
                </div>
                {sidecarLogs.length > 0 && (
                  <pre className="log-view">{sidecarLogs.slice(-50).join("\n")}</pre>
                )}
              </div>
            ) : (
              <p className="muted">
                Sidecar lifecycle controls are only available inside the Tauri desktop app.
              </p>
            )}
            {systemInfo ? (
              <div className="card-grid">
                <div className="card">
                  <strong>Server</strong>
                  <p className="muted">Version: {systemInfo.server_version}</p>
                  <p className="muted">
                    Platform: {systemInfo.os} ({systemInfo.arch})
                  </p>
                  <p className="muted">Uptime: {systemInfo.uptime_secs}s</p>
                  <p className="muted">Total requests: {systemInfo.total_requests}</p>
                </div>
                {systemInfo.providers.map((p) => (
                  <div key={p.id} className="card">
                    <div className="card-title">
                      <strong>{p.id}</strong>
                      <span className={`badge ${p.available ? "online" : ""}`}>
                        {p.available ? "Available" : "Unavailable"}
                      </span>
                    </div>
                    <p className="muted">Device: {p.device}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">Not connected to Magnetar-server.</p>
            )}
          </section>
        )}

        {tab === "settings" && (
          <section className="panel">
            <h2>Server Connection Settings</h2>
            <div className="form">
              <label>
                Mode
                <select
                  value={settings.mode}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      mode: e.target.value as "sidecar" | "remote",
                    }))
                  }
                >
                  <option value="sidecar">Local Sidecar (127.0.0.1)</option>
                  <option value="remote">Remote Magnetar-server</option>
                </select>
              </label>
              <label>
                Server Base URL
                <input
                  value={settings.baseUrl}
                  onChange={(e) => setSettings((s) => ({ ...s, baseUrl: e.target.value }))}
                  placeholder="http://127.0.0.1:11434"
                />
              </label>
              <label>
                Bearer API Key (optional)
                <input
                  type="password"
                  value={settings.apiKey}
                  onChange={(e) => setSettings((s) => ({ ...s, apiKey: e.target.value }))}
                />
              </label>
              <label>
                Temperature ({settings.temperature})
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={settings.temperature}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, temperature: Number(e.target.value) }))
                  }
                />
              </label>
              <div className="button-row">
                <button className="primary" onClick={() => void refreshServerState()}>
                  Test Connection
                </button>
                {settings.mode === "sidecar" && tauriAvailable && (
                  <>
                    <button
                      disabled={sidecarBusy || sidecarStatus?.phase === "running"}
                      onClick={() => void handleStartSidecar()}
                    >
                      Start Sidecar
                    </button>
                    <button
                      className="danger"
                      disabled={sidecarBusy || sidecarStatus?.phase !== "running"}
                      onClick={() => void handleStopSidecar()}
                    >
                      Stop Sidecar
                    </button>
                  </>
                )}
              </div>
              {settings.mode === "sidecar" && !tauriAvailable && (
                <p className="muted">
                  Running in browser mode: start magnetar-server manually or launch the Tauri desktop app to manage the sidecar.
                </p>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
