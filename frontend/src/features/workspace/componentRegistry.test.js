import { describe, expect, it } from "vitest";
import {
  COMPONENT_REGISTRY,
  DEFAULT_WORKSPACE_LAYOUT,
} from "./componentRegistry";

const COMPONENT_IDS = [
  "CustomerProfile",
  "OrderDetails",
  "PaymentHistory",
  "RefundStatus",
  "DeliveryTracker",
  "ComplaintHistory",
  "TicketQueue",
  "ResolutionPanel",
];

describe("workspace component registry", () => {
  it("maps each stable component ID to a renderable component", () => {
    expect(Object.keys(COMPONENT_REGISTRY)).toEqual(COMPONENT_IDS);
    for (const componentId of COMPONENT_IDS) {
      expect(typeof COMPONENT_REGISTRY[componentId]).toBe("function");
    }
  });

  it("includes each registered component once in the default workspace", () => {
    const layoutIds = DEFAULT_WORKSPACE_LAYOUT.map(({ componentId }) => componentId);
    expect(new Set(layoutIds).size).toBe(COMPONENT_IDS.length);
    expect([...layoutIds].sort()).toEqual([...COMPONENT_IDS].sort());
  });
});
