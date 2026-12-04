const asyncHandler = require("../middleware/async.middleware");
const componentMetadata = require("../constants/componentMetadata");
const Preference = require("../models/preference.model");
const { addIntentRequirements, detectIntent } = require("../services/intent.service");
const {
  mergeRequirements,
  validateRequirements,
} = require("../services/requirements.service");
const { generateWorkspaceLayout } = require("../services/workspace.service");

const EMPTY_REQUIREMENTS = Object.freeze({
  domains: [],
  customerCode: null,
  filters: {},
  requestedComponentIds: [],
  excludedComponentIds: [],
  explicitOnly: false,
  prioritizedComponentIds: [],
  operation: "context",
});
const FILTER_COMPONENTS = Object.freeze({
  paymentStatus: ["PaymentHistory"],
  refundStatus: ["RefundStatus"],
  includeRefundHistory: ["RefundStatus"],
  orderStatus: ["OrderDetails"],
  orderHistory: ["OrderDetails"],
  deliveryStatus: ["DeliveryTracker"],
  ticketStatus: ["ComplaintHistory", "TicketQueue", "ResolutionPanel"],
  priority: ["TicketQueue", "ResolutionPanel"],
  category: ["ComplaintHistory", "TicketQueue", "ResolutionPanel"],
});

function getScopedCurrentRequirements(requirements, componentIds) {
  const componentSet = new Set(componentIds);
  const relevantDomains = new Set(
    componentMetadata
      .filter(({ componentId }) => componentSet.has(componentId))
      .flatMap(({ supportedDomains }) => supportedDomains)
  );
  const filters = Object.fromEntries(
    Object.entries(requirements.filters).filter(([filterName]) =>
      (FILTER_COMPONENTS[filterName] || []).some((componentId) =>
        componentSet.has(componentId)
      )
    )
  );
  return validateRequirements({
    ...requirements,
    domains: requirements.domains.filter((domain) => relevantDomains.has(domain)),
    filters,
    requestedComponentIds: [],
    excludedComponentIds: [],
    explicitOnly: false,
    prioritizedComponentIds: requirements.prioritizedComponentIds.filter((componentId) =>
      componentSet.has(componentId)
    ),
  });
}

function getCurrentContext(currentRequirements, currentIntents, currentCustomerCode) {
  if (currentRequirements) {
    return currentRequirements;
  }
  return addIntentRequirements(
    { ...EMPTY_REQUIREMENTS, customerCode: currentCustomerCode },
    currentIntents,
    currentCustomerCode
  );
}

const generateWorkspace = asyncHandler(async (req, res) => {
  const {
    prompt,
    currentCustomerCode,
    currentIntents,
    currentRequirements: suppliedCurrentRequirements,
  } = req.validatedIntent;
  const currentRequirements = getCurrentContext(
    suppliedCurrentRequirements,
    currentIntents,
    currentCustomerCode
  );
  const effectiveCurrentCustomerCode =
    currentCustomerCode || currentRequirements.customerCode || null;
  const detectedIntent = await detectIntent(prompt, effectiveCurrentCustomerCode);
  const currentHasRequirements =
    currentRequirements.domains.length > 0 ||
    currentRequirements.requestedComponentIds.length > 0 ||
    currentIntents.length > 0;
  const isExplicitScopeFollowup =
    detectedIntent.requirements.explicitOnly &&
    detectedIntent.intents.length === 0 &&
    detectedIntent.requirements.requestedComponentIds.length > 0 &&
    currentHasRequirements;
  const operation = isExplicitScopeFollowup
    ? "context"
    : detectedIntent.requirements.operation;

  let baseRequirements = currentRequirements;
  let baseIntents = currentIntents;
  if (isExplicitScopeFollowup) {
    const selectedComponents =
      detectedIntent.requirements.requestedComponentIds;
    baseRequirements = getScopedCurrentRequirements(
      currentRequirements,
      selectedComponents
    );
    baseIntents = currentIntents.filter((intent) =>
      selectedComponents.some((componentId) =>
        componentMetadata
          .find((component) => component.componentId === componentId)
          .supportedIntents.includes(intent)
      )
    );
  }

  const requirements = mergeRequirements(
    currentHasRequirements ? baseRequirements : null,
    detectedIntent.requirements,
    operation
  );
  const intents =
    operation === "replace"
      ? detectedIntent.intents
      : [...new Set([...baseIntents, ...detectedIntent.intents])];
  const workspaceIntent = {
    ...detectedIntent,
    intents,
    customerCode:
      detectedIntent.customerCode || requirements.customerCode || null,
    requirements: {
      ...requirements,
      customerCode:
        detectedIntent.customerCode || requirements.customerCode || null,
      operation,
    },
  };
  const hasActiveRequirements =
    requirements.domains.length > 0 ||
    requirements.requestedComponentIds.length > 0 ||
    intents.length > 0;

  if (
    !workspaceIntent.clarificationRequired &&
    !hasActiveRequirements &&
    operation === "context"
  ) {
    workspaceIntent.clarificationRequired = true;
    workspaceIntent.clarificationQuestion =
      "What support information would you like to review for this customer?";
  } else if (
    !workspaceIntent.clarificationRequired &&
    !hasActiveRequirements &&
    operation === "remove"
  ) {
    workspaceIntent.clarificationRequired = true;
    workspaceIntent.clarificationQuestion =
      "There are no active workspace requirements to remove.";
  }

  const preference = await Preference.findOne({ userId: req.user.id });
  const components = workspaceIntent.clarificationRequired
    ? []
    : generateWorkspaceLayout(workspaceIntent, preference);

  return res.status(200).json({
    ...workspaceIntent,
    components,
  });
});

module.exports = { generateWorkspace };
