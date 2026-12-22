import { afterEach, describe, expect, it, vi } from "vitest";
import { automationProvider } from "./automationProvider";

afterEach(() => vi.unstubAllEnvs());

describe("automation provider selection", () => {
  it("defaults to native Convex when no n8n configuration exists", () => {
    vi.stubEnv("AUTOMATION_PROVIDER", "");
    vi.stubEnv("N8N_REQUEST_WEBHOOK_URL", "");
    expect(automationProvider()).toBe("convex");
  });

  it("keeps existing development n8n configuration working", () => {
    vi.stubEnv("AUTOMATION_PROVIDER", "");
    vi.stubEnv("N8N_REQUEST_WEBHOOK_URL", "https://n8n.example.com/webhook/lendloop-request");
    expect(automationProvider()).toBe("n8n");
  });

  it("honors an explicit provider choice", () => {
    vi.stubEnv("AUTOMATION_PROVIDER", "convex");
    vi.stubEnv("N8N_REQUEST_WEBHOOK_URL", "https://n8n.example.com/webhook/lendloop-request");
    expect(automationProvider()).toBe("convex");
  });
});
