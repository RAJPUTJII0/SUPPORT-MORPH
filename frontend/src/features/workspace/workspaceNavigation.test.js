import { describe, expect, it } from "vitest";
import {
  buildContextualNavigation,
  buildRequirementLabels,
  buildSuggestedWorkflow,
} from "./workspaceNavigation";

describe("workspace navigation", () => {
  it("creates links only for selected component sections", () => {
    const navigation = buildContextualNavigation([
      { componentId: "PaymentHistory" },
      { componentId: "RefundStatus" },
      { componentId: "OrderDetails" },
    ]);

    expect(navigation).toEqual([
      {
        componentId: "PaymentHistory",
        label: "Payment history",
        sectionId: "payment-history",
      },
      {
        componentId: "RefundStatus",
        label: "Refund status",
        sectionId: "refund-status",
      },
      {
        componentId: "OrderDetails",
        label: "Order details",
        sectionId: "order-details",
      },
    ]);
  });

  it("suggests actions only for panels selected in the workspace", () => {
    expect(
      buildSuggestedWorkflow([
        { componentId: "PaymentHistory" },
        { componentId: "TicketQueue" },
        { componentId: "ResolutionPanel" },
      ])
    ).toEqual([
      "Review payment attempts and failure details.",
      "Select the related support ticket.",
      "Update the ticket status and record resolution notes.",
    ]);
  });

  it("labels composable requirements when no primary intent is present", () => {
    expect(
      buildRequirementLabels({ domains: ["complaints", "payments"] })
    ).toEqual(["Complaint history", "Payment history"]);
    expect(buildRequirementLabels({ domains: [] })).toEqual([]);
  });
});
