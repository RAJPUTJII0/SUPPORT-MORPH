const COMPONENT_LABELS = Object.freeze({
  CustomerProfile: "Customer profile",
  OrderDetails: "Order details",
  PaymentHistory: "Payment history",
  RefundStatus: "Refund status",
  DeliveryTracker: "Delivery tracker",
  ComplaintHistory: "Complaint history",
  TicketQueue: "Ticket queue",
  ResolutionPanel: "Resolution panel",
});

const WORKFLOW_ACTIONS = Object.freeze({
  CustomerProfile: "Confirm the customer's profile and contact details.",
  OrderDetails: "Review the order items and current status.",
  PaymentHistory: "Review payment attempts and failure details.",
  RefundStatus: "Check the refund status.",
  DeliveryTracker: "Review shipment progress and the delivery estimate.",
  ComplaintHistory: "Review the customer's complaint history.",
  TicketQueue: "Select the related support ticket.",
  ResolutionPanel: "Update the ticket status and record resolution notes.",
});

const REQUIREMENT_LABELS = Object.freeze({
  customer: "Customer details",
  complaints: "Complaint history",
  orders: "Order history",
  payments: "Payment history",
  refunds: "Refund history",
  delivery: "Delivery status",
  tickets: "Support tickets",
});

export function buildRequirementLabels(requirements) {
  return (requirements?.domains || []).map(
    (domain) => REQUIREMENT_LABELS[domain] || domain
  );
}

export function isGlobalUrgentWorkspace(configuration) {
  return (
    configuration?.customerCode === null &&
    configuration.requirements?.customerCode === null &&
    configuration.intents?.length === 1 &&
    configuration.intents[0] === "URGENT_TICKETS"
  );
}

export function getWorkspaceSectionId(componentId) {
  return componentId.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

export function buildContextualNavigation(components) {
  return components.map(({ componentId }) => ({
    componentId,
    label: COMPONENT_LABELS[componentId] || componentId,
    sectionId: getWorkspaceSectionId(componentId),
  }));
}

export function buildSuggestedWorkflow(components) {
  return components
    .map(({ componentId }) => WORKFLOW_ACTIONS[componentId])
    .filter(Boolean);
}
