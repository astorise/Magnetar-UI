export interface ServerConnection {
  baseUrl: string;
  apiKey?: string;
}

export interface HealthStatus {
  status: string;
  version: string;
}

export interface ResidentModelInfo {
  id: string;
  loaded: boolean;
  loaded_at: number | null;
  last_used_at: number | null;
  active_requests: number;
  provider: string;
}

export interface ProviderStatus {
  id: string;
  available: boolean;
  device: string;
}

export interface SystemInfo {
  server_version: string;
  os: string;
  arch: string;
  uptime_secs: number;
  providers: ProviderStatus[];
  loaded_models: number;
  active_requests: number;
  total_requests: number;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatStreamOptions {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onToken: (token: string) => void;
}

function buildHeaders(conn: ServerConnection, json = false): HeadersInit {
  const headers: Record<string, string> = {};
  if (json) {
    headers["Content-Type"] = "application/json";
  }
  if (conn.apiKey && conn.apiKey.trim().length > 0) {
    headers["Authorization"] = `Bearer ${conn.apiKey.trim()}`;
  }
  return headers;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: { message?: string } };
    if (data?.error?.message) {
      return data.error.message;
    }
  } catch {
    // Fallback to HTTP status text.
  }
  return `HTTP ${response.status} ${response.statusText}`;
}

/** Parses one SSE `data: ...` payload line into a text delta or `"DONE"`. */
export function parseSseDataLine(line: string): { done: boolean; token?: string; error?: string } | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) {
    return null;
  }
  const payload = trimmed.slice(5).trim();
  if (payload === "[DONE]") {
    return { done: true };
  }
  if (!payload) {
    return null;
  }
  try {
    const parsed = JSON.parse(payload) as {
      error?: { message?: string };
      choices?: Array<{ delta?: { content?: string } }>;
    };
    if (parsed.error?.message) {
      return { done: true, error: parsed.error.message };
    }
    const content = parsed.choices?.[0]?.delta?.content;
    if (typeof content === "string" && content.length > 0) {
      return { done: false, token: content };
    }
  } catch {
    return null;
  }
  return null;
}

export class MagnetarClient {
  constructor(private readonly conn: ServerConnection) {}

  async health(): Promise<HealthStatus> {
    const res = await fetch(`${normalizeBaseUrl(this.conn.baseUrl)}/health`);
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return (await res.json()) as HealthStatus;
  }

  async systemInfo(): Promise<SystemInfo> {
    const res = await fetch(`${normalizeBaseUrl(this.conn.baseUrl)}/api/system`, {
      headers: buildHeaders(this.conn),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return (await res.json()) as SystemInfo;
  }

  async modelsStatus(): Promise<ResidentModelInfo[]> {
    const res = await fetch(`${normalizeBaseUrl(this.conn.baseUrl)}/api/models/status`, {
      headers: buildHeaders(this.conn),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    const data = (await res.json()) as { models: ResidentModelInfo[] };
    return data.models;
  }

  async loadModel(model: string): Promise<ResidentModelInfo> {
    const res = await fetch(`${normalizeBaseUrl(this.conn.baseUrl)}/api/models/load`, {
      method: "POST",
      headers: buildHeaders(this.conn, true),
      body: JSON.stringify({ model }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return (await res.json()) as ResidentModelInfo;
  }

  async unloadModel(model: string): Promise<ResidentModelInfo> {
    const res = await fetch(`${normalizeBaseUrl(this.conn.baseUrl)}/api/models/unload`, {
      method: "POST",
      headers: buildHeaders(this.conn, true),
      body: JSON.stringify({ model }),
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return (await res.json()) as ResidentModelInfo;
  }

  async streamChat(options: ChatStreamOptions): Promise<string> {
    const res = await fetch(`${normalizeBaseUrl(this.conn.baseUrl)}/v1/chat/completions`, {
      method: "POST",
      headers: buildHeaders(this.conn, true),
      signal: options.signal,
      body: JSON.stringify({
        model: options.model,
        messages: options.messages,
        stream: true,
        temperature: options.temperature,
        max_tokens: options.maxTokens,
      }),
    });

    if (!res.ok) {
      throw new Error(await parseErrorMessage(res));
    }
    if (!res.body) {
      throw new Error("Server returned an empty response body");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const event = parseSseDataLine(line);
        if (!event) continue;
        if (event.error) {
          throw new Error(event.error);
        }
        if (event.token) {
          fullText += event.token;
          options.onToken(event.token);
        }
        if (event.done) {
          return fullText;
        }
      }
    }

    return fullText;
  }
}
