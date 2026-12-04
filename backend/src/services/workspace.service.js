const componentIds = require("../constants/componentIds");
const componentMetadata = require("../constants/componentMetadata");
const {
  parsePromptRequirements,
  validateRequirements,
} = require("./requirements.service");
const httpError = require("../utils/httpError");

const COMPONENT_ID_SET = new Set(componentIds);
const VALID_URGENCIES = new Set(["low", "normal", "high"]);
const GRID_COLUMNS = 12;

function assertKnownComponentId(componentId) {
  if (!COMPONENT_ID_SET.has(componentId)) {
    throw httpError(400, "UNKNOWN_COMPONENT_ID", `Unknown component ID: ${componentId}.`);
  }
}

function validatePreferences(preference) {
  if (!preference) {
    return {
      pinnedComponents: new Set(),
      hiddenComponents: new Set(),
      componentScores: new Map(),
    };
  }

  const pinnedComponents = preference.pinnedComponents || [];
  const hiddenComponents = preference.hiddenComponents || [];
  const rawScores = preference.componentScores || new Map();
  const scoreEntries =
    rawScores instanceof Map ? Array.from(rawScores.entries()) : Object.entries(rawScores);

  for (const componentId of [
    ...pinnedComponents,
    ...hiddenComponents,
    ...scoreEntries.map(([componentId]) => componentId),
  ]) {
    assertKnownComponentId(componentId);
  }

  const componentScores = new Map(scoreEntries);
  for (const [componentId, score] of componentScores) {
    if (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 100) {
      throw httpError(400, "INVALID_PREFERENCE", `Invalid preference score for ${componentId}.`);
    }
  }

  return {
    pinnedComponents: new Set(pinnedComponents),
    hiddenComponents: new Set(hiddenComponents),
    componentScores,
  };
}

function validateIntentContext({ intents, customerCode, urgency, requirements }) {
  if (
    !Array.isArray(intents) ||
    intents.some((intent) => !componentMetadata.some((component) =>
      component.supportedIntents.includes(intent)
    )) ||
    new Set(intents).size !== intents.length
  ) {
    throw httpError(400, "INVALID_INTENTS", "Workspace intents are invalid.");
  }
  if (customerCode !== null && (typeof customerCode !== "string" || !/^C\d{3,}$/i.test(customerCode))) {
    throw httpError(400, "INVALID_CUSTOMER_CONTEXT", "Customer context is invalid.");
  }
  if (!VALID_URGENCIES.has(urgency)) {
    throw httpError(400, "INVALID_URGENCY", "Workspace urgency is invalid.");
  }
  const validatedRequirements = validateRequirements(requirements || {});
  if (
    validatedRequirements.customerCode &&
    customerCode &&
    validatedRequirements.customerCode !== customerCode.toUpperCase()
  ) {
    throw httpError(400, "INVALID_CUSTOMER_CONTEXT", "Workspace requirement customer does not match.");
  }
}

function extractRequestedComponentIds(prompt) {
  return parsePromptRequirements(prompt).requestedComponentIds;
}

function getUserPreferenceScore(componentId, preferences) {
  const savedScore = preferences.componentScores.get(componentId);
  if (preferences.pinnedComponents.has(componentId)) return 100;
  return savedScore === undefined ? 50 : savedScore;
}

function calculateComponentPriority(
  component,
  intents,
  urgency,
  userPreference,
  domains = [],
  explicitlyPrioritized = false
) {
  const intentRelevance = intents.reduce(
    (bestScore, intent) =>
      Math.max(bestScore, component.relevanceScore[intent] || 0),
    0
  );
  const domainRelevance = domains.reduce(
    (bestScore, domain) =>
      Math.max(bestScore, component.domainRelevance[domain] || 0),
    0
  );
  const relevance = Math.max(intentRelevance, domainRelevance);
  const urgencyRelevance = component.urgencyRelevance[urgency];
  const basePriority = Math.round(
    0.6 * relevance +
      0.25 * urgencyRelevance +
      0.15 * userPreference
  );
  return Math.min(100, basePriority + (explicitlyPrioritized ? 20 : 0));
}

function getGridSpan(priority, component) {
  const preferredWidth =
    priority >= 80 ? 12 : priority >= 60 ? 6 : priority >= 40 ? 4 : component.minimumWidth;
  return Math.max(
    component.minimumWidth,
    Math.min(component.maximumWidth, Math.min(GRID_COLUMNS, preferredWidth))
  );
}

function getDensity(gridSpan, priority) {
  return gridSpan >= 8 || priority >= 80 ? "expanded" : "compact";
}

function getComponentFilters(componentId, intents, customerCode, requirements) {
  const filters = {};
  const requestedFilters = requirements.filters;
  const hasIntent = (intent) => intents.includes(intent);
  const hasCustomerIntent = intents.some((intent) => intent !== "URGENT_TICKETS");

  if (componentId === "PaymentHistory") {
    if (requestedFilters.paymentStatus) {
      filters.paymentStatus = requestedFilters.paymentStatus;
    } else if (hasIntent("PAYMENT_FAILURE")) {
      filters.paymentStatus = "failed";
    }
  }
  if (componentId === "RefundStatus") {
    if (requestedFilters.refundStatus) {
      filters.refundStatus = requestedFilters.refundStatus;
    } else if (hasIntent("REFUND_PENDING")) {
      filters.refundStatus = "pending";
    }
    if (requestedFilters.includeRefundHistory) {
      filters.includeRefundHistory = true;
    }
  }
  if (componentId === "OrderDetails") {
    if (requestedFilters.orderStatus) filters.orderStatus = requestedFilters.orderStatus;
    if (requestedFilters.deliveryStatus) filters.deliveryStatus = requestedFilters.deliveryStatus;
    if (requestedFilters.orderHistory) filters.orderHistory = true;
  }
  if (componentId === "DeliveryTracker") {
    if (requestedFilters.deliveryStatus) {
      filters.deliveryStatus = requestedFilters.deliveryStatus;
    } else if (hasIntent("DELIVERY_DELAY")) {
      filters.deliveryStatus = "delayed";
    }
  }
  if (componentId === "ComplaintHistory") {
    if (requestedFilters.category) {
      filters.category = requestedFilters.category;
    } else if (hasIntent("DAMAGED_PRODUCT") && !hasIntent("DELIVERY_DELAY")) {
      filters.category = "product";
    } else if (hasIntent("DELIVERY_DELAY") && !hasIntent("DAMAGED_PRODUCT")) {
      filters.category = "delivery";
    }
    if (requestedFilters.ticketStatus) {
      filters.ticketStatus = requestedFilters.ticketStatus;
    }
  }
  if (componentId === "TicketQueue" || componentId === "ResolutionPanel") {
    if (requestedFilters.priority) filters.priority = requestedFilters.priority;
    else if (hasIntent("URGENT_TICKETS")) filters.priority = "urgent";
    if (requestedFilters.ticketStatus) {
      filters.ticketStatus = requestedFilters.ticketStatus;
    }
    if (requestedFilters.category) filters.category = requestedFilters.category;
    if (
      componentId === "TicketQueue" &&
      customerCode &&
      (hasCustomerIntent || requirements.domains.includes("customer"))
    ) {
      filters.customerCode = customerCode;
    }
  }

  return filters;
}

function generateWorkspaceLayout(
  { intents, customerCode, urgency, requirements },
  preference = null
) {
  const validatedRequirements = validateRequirements(requirements || {});
  validateIntentContext({ intents, customerCode, urgency, requirements: validatedRequirements });
  const userPreferences = validatePreferences(preference);
  const requestedComponents = new Set(validatedRequirements.requestedComponentIds);
  const excludedComponents = new Set(validatedRequirements.excludedComponentIds);
  const prioritizedComponents = new Set(validatedRequirements.prioritizedComponentIds);
  const hasRequest = intents.length > 0 || validatedRequirements.domains.length > 0;
  if (!hasRequest && requestedComponents.size === 0) return [];

  const rankedComponents = componentMetadata
    .map((component, metadataOrder) => {
      const componentId = component.componentId;
      const isPinned = userPreferences.pinnedComponents.has(componentId);
      const isExplicitlyRequested = requestedComponents.has(componentId);
      const supportsIntent = component.supportedIntents.some((intent) =>
        intents.includes(intent)
      );
      const supportsDomain = component.supportedDomains.some((domain) =>
        validatedRequirements.domains.includes(domain)
      );
      const isDefaultRecommended =
        Boolean(component.defaultRecommended) &&
        hasRequest &&
        !validatedRequirements.explicitOnly;
      const isHidden = userPreferences.hiddenComponents.has(componentId);

      if (excludedComponents.has(componentId)) return null;
      if (validatedRequirements.explicitOnly && !isExplicitlyRequested) return null;
      if (
        !isExplicitlyRequested &&
        !supportsIntent &&
        !supportsDomain &&
        !isDefaultRecommended
      ) {
        return null;
      }

      const hasRequiredContext = component.requiredContext.every(
        (contextKey) => Boolean({ customerCode }[contextKey])
      );
      if (!hasRequiredContext) return null;
      if (isHidden && !isExplicitlyRequested) return null;

      const userPreference = getUserPreferenceScore(componentId, userPreferences);
      const priority = calculateComponentPriority(
        component,
        intents,
        urgency,
        userPreference,
        validatedRequirements.domains,
        prioritizedComponents.has(componentId)
      );
      if (
        priority < 40 &&
        !isPinned &&
        !isExplicitlyRequested
      ) {
        return null;
      }

      const gridSpan = getGridSpan(priority, component);
      return {
        componentId,
        priority,
        gridSpan,
        density: getDensity(gridSpan, priority),
        filters: getComponentFilters(
          componentId,
          intents,
          customerCode,
          validatedRequirements
        ),
        defaultPriority: component.defaultPriority,
        metadataOrder,
      };
    })
    .filter(Boolean)
    .sort(
      (left, right) =>
        right.priority - left.priority ||
        right.defaultPriority - left.defaultPriority ||
        left.metadataOrder - right.metadataOrder
    );

  return rankedComponents.map(
    ({ componentId, priority, gridSpan, density, filters }) => ({
      componentId,
      priority,
      gridSpan,
      density,
      filters,
    })
  );
}

module.exports = {
  calculateComponentPriority,
  extractRequestedComponentIds,
  generateWorkspaceLayout,
  getGridSpan,
  validatePreferences,
};
