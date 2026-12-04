const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  mergeRequirements,
  parsePromptRequirements,
  validateRequirements,
} = require("../src/services/requirements.service");

test("English and Hinglish data requests produce composable domain requirements", () => {
  const examples = [
    ["Complaint of customer C103", ["complaints"], ["ComplaintHistory"]],
    ["Show all complaints of C103", ["complaints"], ["ComplaintHistory"]],
    ["C103 ki complaints dikhao", ["complaints"], ["ComplaintHistory"]],
    ["What problems has customer C103 reported?", ["complaints"], ["ComplaintHistory"]],
    ["Show all orders of C103", ["orders"], ["OrderDetails"]],
    ["Payment history of C103", ["payments"], ["PaymentHistory"]],
    ["Show pending payment of C103", ["payments"], ["PaymentHistory"]],
    ["Show delivery status of C103", ["delivery"], ["DeliveryTracker"]],
  ];

  for (const [prompt, domains, componentIds] of examples) {
    const requirements = parsePromptRequirements(prompt);
    assert.deepEqual(requirements.domains, domains, prompt);
    assert.deepEqual(requirements.requestedComponentIds, componentIds, prompt);
    assert.equal(requirements.customerCode, "C103", prompt);
  }
});

test("explicit-only, exclusions, and priority constraints are separately represented", () => {
  const onlyPayments = parsePromptRequirements(
    "Only show payment history of C103"
  );
  assert.equal(onlyPayments.explicitOnly, true);
  assert.deepEqual(onlyPayments.requestedComponentIds, ["PaymentHistory"]);

  const withoutProfile = parsePromptRequirements(
    "Show payment history of C103 without customer profile"
  );
  assert.deepEqual(withoutProfile.requestedComponentIds, ["PaymentHistory"]);
  assert.deepEqual(withoutProfile.excludedComponentIds, ["CustomerProfile"]);

  const complaintsFirst = parsePromptRequirements(
    "Show complaints and payments of C103, prioritize complaints"
  );
  const paymentsFirst = parsePromptRequirements(
    "Show complaints and payments of C103, prioritize payments"
  );
  assert.deepEqual(complaintsFirst.prioritizedComponentIds, ["ComplaintHistory"]);
  assert.deepEqual(paymentsFirst.prioritizedComponentIds, ["PaymentHistory"]);
  assert.deepEqual(complaintsFirst.domains, ["complaints", "payments"]);
});

test("status filters distinguish failed, pending, successful, unresolved, and refund history", () => {
  assert.equal(
    parsePromptRequirements("Failed payment for C103").filters.paymentStatus,
    "failed"
  );
  assert.equal(
    parsePromptRequirements("Show pending payment for C103").filters.paymentStatus,
    "pending"
  );
  assert.equal(
    parsePromptRequirements("Show successful payments of C103").filters.paymentStatus,
    "successful"
  );
  assert.equal(
    parsePromptRequirements("Show unresolved complaints of C103").filters.ticketStatus,
    "unresolved"
  );
  assert.equal(
    parsePromptRequirements("Show refund history of C103").filters
      .includeRefundHistory,
    true
  );
});

test("follow-up requirement operations preserve, add, remove, and scope safely", () => {
  const initial = parsePromptRequirements("Failed payment for C101");
  const additive = parsePromptRequirements("Also show refund status");
  const combined = mergeRequirements(initial, additive, additive.operation);
  assert.deepEqual(combined.domains, ["payments", "refunds"]);
  assert.equal(combined.filters.paymentStatus, "failed");
  assert.deepEqual(combined.requestedComponentIds, [
    "PaymentHistory",
    "RefundStatus",
  ]);

  const removal = parsePromptRequirements("Without customer profile");
  const removed = mergeRequirements(combined, removal, removal.operation);
  assert.deepEqual(removed.excludedComponentIds, ["CustomerProfile"]);

  const scope = parsePromptRequirements("Only show payment history");
  const scoped = mergeRequirements(initial, scope, "context");
  assert.deepEqual(scoped.requestedComponentIds, ["PaymentHistory"]);
  assert.equal(scoped.filters.paymentStatus, "failed");
  assert.equal(scoped.explicitOnly, true);

  const switched = mergeRequirements(
    initial,
    parsePromptRequirements("What about customer C103?"),
    "context"
  );
  assert.equal(switched.customerCode, "C103");
  assert.equal(switched.filters.paymentStatus, "failed");
});

test("priority-only follow-ups preserve requirements and replace prior priorities", () => {
  const initial = parsePromptRequirements(
    "Show complaints and payments of C103"
  );
  const prioritizeComplaints = parsePromptRequirements("Prioritize complaints");
  assert.equal(prioritizeComplaints.operation, "context");
  assert.deepEqual(prioritizeComplaints.domains, []);
  assert.deepEqual(prioritizeComplaints.requestedComponentIds, []);
  assert.deepEqual(prioritizeComplaints.prioritizedComponentIds, [
    "ComplaintHistory",
  ]);

  const complaintsFirst = mergeRequirements(
    initial,
    prioritizeComplaints,
    prioritizeComplaints.operation
  );
  assert.deepEqual(complaintsFirst.domains, ["complaints", "payments"]);
  assert.deepEqual(complaintsFirst.requestedComponentIds, [
    "ComplaintHistory",
    "PaymentHistory",
  ]);
  assert.deepEqual(complaintsFirst.prioritizedComponentIds, [
    "ComplaintHistory",
  ]);

  const prioritizePayments = parsePromptRequirements("Prioritize payments");
  const paymentsFirst = mergeRequirements(
    complaintsFirst,
    prioritizePayments,
    prioritizePayments.operation
  );
  assert.deepEqual(paymentsFirst.requestedComponentIds, [
    "ComplaintHistory",
    "PaymentHistory",
  ]);
  assert.deepEqual(paymentsFirst.prioritizedComponentIds, ["PaymentHistory"]);

  const globalUrgent = mergeRequirements(
    initial,
    parsePromptRequirements("Show all urgent tickets"),
    "replace"
  );
  assert.equal(globalUrgent.customerCode, null);
});

test("requirement validation rejects unknown IDs, fields, and filter values", () => {
  assert.throws(
    () => validateRequirements({ requestedComponentIds: ["RefundPage"] }),
    { code: "INVALID_REQUIREMENTS" }
  );
  assert.throws(
    () => validateRequirements({ filters: { paymentStatus: "declined" } }),
    { code: "INVALID_REQUIREMENTS" }
  );
  assert.throws(
    () => validateRequirements({ surprise: true }),
    { code: "INVALID_REQUIREMENTS" }
  );
});
