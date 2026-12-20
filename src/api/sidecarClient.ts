export type SidecarPhase = "stopped" | "running" | "exited";

export interface SidecarStatus {
  phase: SidecarPhase;
  pid: number | null;
  port: number;
  last_exit_code: number | null;
}

export interface StartSidecarOptions {
  binary?: string;
  port?: number;
}

type InvokeFn = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function extractPort(baseUrl: string, fallback = 11434): number {
  try {
    const parsed = new URL(baseUrl);
    if (parsed.port) {
      const port = Number.parseInt(parsed.port, 10);
      if (Number.isInteger(port) && port >= 1 && port <= 65535) {
        return port;
      }
    }
  } catch {
    // Fall back to the default Magnetar-server port.
  }
  return fallback;
}

async function getInvoke(): Promise<InvokeFn | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke;
}

export async function getSidecarStatus(): Promise<SidecarStatus | null> {
  const invoke = await getInvoke();
  if (!invoke) return null;
  return invoke<SidecarStatus>("server_status");
}

export async function getSidecarLogs(): Promise<string[]> {
  const invoke = await getInvoke();
  if (!invoke) return [];
  return invoke<string[]>("server_logs");
}

export async function startSidecar(
  options: StartSidecarOptions = {},
): Promise<SidecarStatus | null> {
  const invoke = await getInvoke();
  if (!invoke) return null;
  return invoke<SidecarStatus>("start_server", {
    binary: options.binary,
    port: options.port,
  });
}

export async function stopSidecar(): Promise<SidecarStatus | null> {
  const invoke = await getInvoke();
  if (!invoke) return null;
  return invoke<SidecarStatus>("stop_server");
}
