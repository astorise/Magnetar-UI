import { afterEach, describe, expect, it } from "vitest";
import {
  extractPort,
  getSidecarLogs,
  getSidecarStatus,
  isTauriRuntime,
  startSidecar,
  stopSidecar,
} from "./sidecarClient";

describe("sidecarClient", () => {
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("extracts explicit valid ports and falls back safely", () => {
    expect(extractPort("http://127.0.0.1:18080")).toBe(18080);
    expect(extractPort("http://localhost:8080/v1")).toBe(8080);
    expect(extractPort("http://127.0.0.1")).toBe(11434);
    expect(extractPort("not a url", 9000)).toBe(9000);
  });

  it("reports non-Tauri runtime when window is absent or lacks __TAURI_INTERNALS__", async () => {
    expect(isTauriRuntime()).toBe(false);
    expect(await getSidecarStatus()).toBeNull();
    expect(await getSidecarLogs()).toEqual([]);
    expect(await startSidecar({ port: 11434 })).toBeNull();
    expect(await stopSidecar()).toBeNull();

    (globalThis as unknown as { window?: Record<string, unknown> }).window = {};
    expect(isTauriRuntime()).toBe(false);
    expect(await getSidecarStatus()).toBeNull();
  });

  it("detects Tauri runtime when __TAURI_INTERNALS__ is present", () => {
    (globalThis as unknown as { window?: Record<string, unknown> }).window = {
      __TAURI_INTERNALS__: {},
    };
    expect(isTauriRuntime()).toBe(true);
  });
});
