import { beforeEach, describe, expect, it, vi } from "vitest";
import api from "./api";
import { generateWorkspace } from "./supportApi";

vi.mock("./api", () => ({
  default: { post: vi.fn() },
}));

describe("workspace API client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows enough time for Gemini detection and server-side fallback", async () => {
    const workspace = { intents: ["PAYMENT_FAILURE"], components: [] };
    const requirements = {
      domains: ["payments"],
      customerCode: "C101",
      filters: { paymentStatus: "failed" },
      requestedComponentIds: ["PaymentHistory"],
      excludedComponentIds: [],
      explicitOnly: false,
      prioritizedComponentIds: [],
      operation: "replace",
    };
    api.post.mockResolvedValue({ data: workspace });

    await expect(
      generateWorkspace(
        "Show failed payment for C101",
        "C101",
        ["PAYMENT_FAILURE"],
        requirements
      )
    ).resolves.toBe(workspace);

    expect(api.post).toHaveBeenCalledWith(
      "/workspace/generate",
      {
        prompt: "Show failed payment for C101",
        currentCustomerCode: "C101",
        currentIntents: ["PAYMENT_FAILURE"],
        currentRequirements: requirements,
      },
      { timeout: 35000 }
    );
  });
});
