const assert = require("node:assert/strict");
const { test } = require("node:test");
const componentIds = require("../src/constants/componentIds");
const componentMetadata = require("../src/constants/componentMetadata");
const {
  calculateComponentPriority,
  generateWorkspaceLayout,
} = require("../src/services/workspace.service");

const CUSTOMER_CONTEXT = { customerCode: "C101" };

function generate(
  intents,
  urgency = "normal",
  preference = null,
  context = CUSTOMER_CONTEXT,
  requirements = {}
) {
  return generateWorkspaceLayout(
    { intents, customerCode: context.customerCode, urgency, requirements },
    preference
  );
}

function getComponent(layout, componentId) {
  return layout.find((component) => component.componentId === componentId);
}

test("metadata covers the registry and all five supported intents", () => {
  const metadataIds = componentMetadata.map(({ componentId }) => componentId);
  assert.deepEqual(metadataIds.sort(), [...componentIds].sort());

  for (const component of componentMetadata) {
    assert.ok(component.supportedIntents.length > 0);
    assert.deepEqual(
      Object.keys(component.relevanceScore).sort(),
      [...component.supportedIntents].sort()
    );
    assert.deepEqual(Object.keys(component.urgencyRelevance).sort(), [
      "high",
      "low",
      "normal",
    ]);
    assert.ok(
      Object.values(component.relevanceScore).every(
        (score) => Number.isFinite(score) && score >= 0 && score <= 100
      )
    );
    assert.ok(
      Object.values(component.urgencyRelevance).every(
        (score) => Number.isFinite(score) && score >= 0 && score <= 100
      )
    );
    assert.ok(component.supportedDomains.length > 0);
    assert.deepEqual(
      Object.keys(component.domainRelevance).sort(),
      [...component.supportedDomains].sort()
    );
    assert.ok(component.defaultPriority >= 0 && component.defaultPriority <= 100);
    assert.ok(component.minimumWidth >= 1);
    assert.ok(component.maximumWidth <= 12);
    assert.ok(component.minimumWidth <= component.maximumWidth);
  }
});

test("each supported intent selects relevant components without duplicate IDs", () => {
  const scenarios = [
    ["PAYMENT_FAILURE", ["PaymentHistory", "OrderDetails"]],
    ["REFUND_PENDING", ["RefundStatus", "PaymentHistory"]],
    ["DAMAGED_PRODUCT", ["ComplaintHistory", "OrderDetails"]],
    ["DELIVERY_DELAY", ["DeliveryTracker", "ComplaintHistory"]],
    ["URGENT_TICKETS", ["TicketQueue", "ResolutionPanel"]],
  ];

  for (const [intent, expectedComponents] of scenarios) {
    const layout = generate([intent]);
    const selectedIds = layout.map(({ componentId }) => componentId);
    assert.equal(new Set(selectedIds).size, selectedIds.length, intent);
    for (const componentId of expectedComponents) {
      assert.ok(selectedIds.includes(componentId), `${intent} should include ${componentId}`);
    }
    assert.ok(selectedIds.includes("TicketQueue"), `${intent} includes the recommended queue`);
  }
});

test("combined intents merge components, filters, and rank using maximum relevance", () => {
  const intents = ["PAYMENT_FAILURE", "REFUND_PENDING"];
  const layout = generate(intents);
  const ids = layout.map(({ componentId }) => componentId);
  const paymentHistory = getComponent(layout, "PaymentHistory");
  const refundStatus = getComponent(layout, "RefundStatus");
  const queue = getComponent(layout, "TicketQueue");

  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(paymentHistory.filters, { paymentStatus: "failed" });
  assert.deepEqual(refundStatus.filters, { refundStatus: "pending" });
  assert.deepEqual(queue.filters, { customerCode: "C101" });
  assert.equal(
    paymentHistory.priority,
    calculateComponentPriority(
      componentMetadata.find(({ componentId }) => componentId === "PaymentHistory"),
      intents,
      "normal",
      50
    )
  );
  assert.ok(
    layout.every(
      (component, index) =>
        index === 0 || layout[index - 1].priority >= component.priority
    )
  );
});

test("priority determines width and urgency can change component order and size", () => {
  const normalLayout = generate(["PAYMENT_FAILURE"], "normal");
  const urgentLayout = generate(["PAYMENT_FAILURE"], "high");
  const preferredLayout = generate(
    ["PAYMENT_FAILURE"],
    "normal",
    { componentScores: { OrderDetails: 100, PaymentHistory: 0 } }
  );
  const normalOrderDetails = getComponent(normalLayout, "OrderDetails");
  const urgentOrderDetails = getComponent(urgentLayout, "OrderDetails");

  assert.equal(normalOrderDetails.gridSpan, 6);
  assert.equal(normalOrderDetails.density, "compact");
  assert.equal(urgentOrderDetails.gridSpan, 12);
  assert.equal(urgentOrderDetails.density, "expanded");
  assert.ok(
    preferredLayout.findIndex(({ componentId }) => componentId === "OrderDetails") <
      preferredLayout.findIndex(({ componentId }) => componentId === "PaymentHistory")
  );
});

test("missing context, saved preferences, and unknown component IDs are handled", () => {
  const withoutCustomer = generate(
    ["PAYMENT_FAILURE"],
    "normal",
    null,
    { customerCode: null }
  );
  assert.equal(getComponent(withoutCustomer, "PaymentHistory"), undefined);
  assert.ok(getComponent(withoutCustomer, "TicketQueue"));
  const pinnedWithoutCustomer = generate(
    ["PAYMENT_FAILURE"],
    "normal",
    { pinnedComponents: ["PaymentHistory"] },
    { customerCode: null }
  );
  assert.equal(getComponent(pinnedWithoutCustomer, "PaymentHistory"), undefined);

  const pinnedLayout = generate(
    ["PAYMENT_FAILURE"],
    "normal",
    { pinnedComponents: ["PaymentHistory"] }
  );
  assert.ok(getComponent(pinnedLayout, "PaymentHistory"));

  const pinnedUnrelatedLayout = generate(
    ["PAYMENT_FAILURE"],
    "normal",
    { pinnedComponents: ["DeliveryTracker"] }
  );
  assert.equal(getComponent(pinnedUnrelatedLayout, "DeliveryTracker"), undefined);

  const hiddenLayout = generate(
    ["PAYMENT_FAILURE"],
    "normal",
    { hiddenComponents: ["PaymentHistory"], pinnedComponents: ["PaymentHistory"] }
  );
  assert.equal(getComponent(hiddenLayout, "PaymentHistory"), undefined);
  assert.ok(getComponent(hiddenLayout, "TicketQueue"));
  const hiddenQueueLayout = generate(
    ["PAYMENT_FAILURE"],
    "normal",
    { hiddenComponents: ["TicketQueue"] }
  );
  assert.equal(getComponent(hiddenQueueLayout, "TicketQueue"), undefined);

  assert.throws(
    () =>
      generate(
        ["PAYMENT_FAILURE"],
        "normal",
        { pinnedComponents: ["PaymentFailurePage"] }
      ),
    { code: "UNKNOWN_COMPONENT_ID" }
  );
});

test("explicit-only and exclusion constraints outrank recommendations and saved preferences", () => {
  const onlyPayment = generate(
    [],
    "normal",
    null,
    CUSTOMER_CONTEXT,
    {
      domains: ["payments"],
      requestedComponentIds: ["PaymentHistory"],
      explicitOnly: true,
    }
  );
  assert.deepEqual(
    onlyPayment.map(({ componentId }) => componentId),
    ["PaymentHistory"]
  );

  const explicitlyRequestedHidden = generate(
    [],
    "normal",
    { hiddenComponents: ["PaymentHistory"] },
    CUSTOMER_CONTEXT,
    {
      domains: ["payments"],
      requestedComponentIds: ["PaymentHistory"],
      explicitOnly: true,
    }
  );
  assert.deepEqual(
    explicitlyRequestedHidden.map(({ componentId }) => componentId),
    ["PaymentHistory"]
  );

  const excludedPinned = generate(
    [],
    "normal",
    { pinnedComponents: ["CustomerProfile"] },
    CUSTOMER_CONTEXT,
    {
      domains: ["payments", "customer"],
      requestedComponentIds: ["PaymentHistory"],
      excludedComponentIds: ["CustomerProfile"],
    }
  );
  assert.equal(getComponent(excludedPinned, "CustomerProfile"), undefined);
});

test("explicit priorities change rank and width while respecting metadata bounds", () => {
  const requirements = {
    domains: ["complaints", "payments"],
    requestedComponentIds: ["ComplaintHistory", "PaymentHistory"],
  };
  const baseline = generate([], "normal", null, CUSTOMER_CONTEXT, requirements);
  const complaintPriority = generate(
    [],
    "normal",
    null,
    CUSTOMER_CONTEXT,
    { ...requirements, prioritizedComponentIds: ["ComplaintHistory"] }
  );
  const paymentPriority = generate(
    [],
    "normal",
    null,
    CUSTOMER_CONTEXT,
    { ...requirements, prioritizedComponentIds: ["PaymentHistory"] }
  );

  const baselineComplaint = getComponent(baseline, "ComplaintHistory");
  const prioritizedComplaint = getComponent(complaintPriority, "ComplaintHistory");
  const baselinePayment = getComponent(baseline, "PaymentHistory");
  const prioritizedPayment = getComponent(paymentPriority, "PaymentHistory");
  assert.equal(complaintPriority[0].componentId, "ComplaintHistory");
  assert.equal(paymentPriority[0].componentId, "PaymentHistory");
  assert.ok(prioritizedComplaint.priority > baselineComplaint.priority);
  assert.ok(prioritizedPayment.priority > baselinePayment.priority);
  assert.ok(prioritizedComplaint.gridSpan > baselineComplaint.gridSpan);
  assert.ok(prioritizedPayment.gridSpan > baselinePayment.gridSpan);
  assert.ok(
    complaintPriority.every((component) => component.gridSpan <= 12)
  );
});
