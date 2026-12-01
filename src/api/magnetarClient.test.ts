import { describe, expect, it } from "vitest";
import { parseSseDataLine } from "./magnetarClient";

describe("parseSseDataLine", () => {
  it("extracts token deltas from chat.completion.chunk payloads", () => {
    const line =
      'data: {"id":"1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"Hello "}}]}';
    expect(parseSseDataLine(line)).toEqual({ done: false, token: "Hello " });
  });

  it("recognizes the [DONE] terminator", () => {
    expect(parseSseDataLine("data: [DONE]")).toEqual({ done: true });
  });

  it("surfaces embedded server error payloads", () => {
    const line = 'data: {"error":{"message":"model not found"}}';
    expect(parseSseDataLine(line)).toEqual({ done: true, error: "model not found" });
  });

  it("ignores empty or non-data SSE lines", () => {
    expect(parseSseDataLine("")).toBeNull();
    expect(parseSseDataLine(": keep-alive")).toBeNull();
  });
});
