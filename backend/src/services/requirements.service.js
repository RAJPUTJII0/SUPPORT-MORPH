const componentIds = require("../constants/componentIds");
const httpError = require("../utils/httpError");

const DATA_DOMAINS = Object.freeze([
  "customer",
  "complaints",
  "orders",
  "payments",
  "refunds",
  "delivery",
  "tickets",
]);
const DOMAIN_SET = new Set(DATA_DOMAINS);
const COMPONENT_SET = new Set(componentIds);
const FILTER_VALUES = Object.freeze({
  paymentStatus: ["failed", "pending", "successful"],
  refundStatus: ["not_initiated", "pending", "completed"],
  orderStatus: ["pending", "confirmed", "cancelled", "delivered"],
  orderHistory: "boolean",
  deliveryStatus: ["processing", "shipped", "delayed", "delivered"],
  ticketStatus: ["open", "in_progress", "resolved", "unresolved"],
  priority: ["low", "medium", "high", "urgent"],
  category: ["payment", "refund", "product", "delivery", "general"],
  includeRefundHistory: "boolean",
});
const COMPONENT_RULES = Object.freeze([
  {
    componentId: "CustomerProfile",
    domain: "customer",
    pattern: /\b(?:customer\s+(?:profile|details?|information|info|overview|summary)|customer(?:'s)?\s+(?:profile|details?|information)|(?:customer|grahak)\s+(?:ki|ka|ke)\s+(?:details|jankari|jaankari))\b/i,
  },
  {
    componentId: "ComplaintHistory",
    domain: "complaints",
    pattern: /\b(?:complaints?|issues?|problems?|shikayat(?:s)?|samasy(?:a|aye|ayen))\b/i,
  },
  {
    componentId: "OrderDetails",
    domain: "orders",
    pattern: /\b(?:orders?|order history|purchase history)\b/i,
  },
  {
    componentId: "PaymentHistory",
    domain: "payments",
    pattern: /\b(?:payments?|transactions?|payment history|transaction history|paisa|paise)\b/i,
  },
  {
    componentId: "RefundStatus",
    domain: "refunds",
    pattern: /\b(?:refunds?|paisa wapas|paise wapas)\b/i,
  },
  {
    componentId: "DeliveryTracker",
    domain: "delivery",
    pattern: /\b(?:delivery|shipment|parcel|tracking|track(?:ing)?)\b/i,
  },
  {
    componentId: "TicketQueue",
    domain: "tickets",
    pattern: /\b(?:tickets?|ticket queue|unresolved tickets?)\b/i,
  },
]);

function extractCustomerCodes(prompt) {
  return Array.from(
    new Set((prompt.match(/\bC\d{3,}\b/gi) || []).map((code) => code.toUpperCase()))
  );
}

function invalidRequirements(message = "Workspace requirements are invalid.") {
  return httpError(400, "INVALID_REQUIREMENTS", message);
}

function uniqueArray(value, allowed, label) {
  if (
    !Array.isArray(value) ||
    value.some((entry) => typeof entry !== "string" || !allowed.has(entry)) ||
    new Set(value).size !== value.length
  ) {
    throw invalidRequirements(`Invalid ${label}.`);
  }
  return value;
}

function validateRequirements(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw invalidRequirements();
  }
  const allowedKeys = new Set([
    "domains",
    "customerCode",
    "filters",
    "requestedComponentIds",
    "excludedComponentIds",
    "explicitOnly",
    "prioritizedComponentIds",
    "operation",
  ]);
  if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
    throw invalidRequirements("Workspace requirements contain an unsupported field.");
  }

  const domains = uniqueArray(
    input.domains === undefined ? [] : input.domains,
    DOMAIN_SET,
    "data domains"
  );
  const requestedComponentIds = uniqueArray(
    input.requestedComponentIds === undefined ? [] : input.requestedComponentIds,
    COMPONENT_SET,
    "requested components"
  );
  const excludedComponentIds = uniqueArray(
    input.excludedComponentIds === undefined ? [] : input.excludedComponentIds,
    COMPONENT_SET,
    "excluded components"
  );
  const prioritizedComponentIds = uniqueArray(
    input.prioritizedComponentIds === undefined ? [] : input.prioritizedComponentIds,
    COMPONENT_SET,
    "prioritized components"
  );
  if (
    requestedComponentIds.some((componentId) =>
      excludedComponentIds.includes(componentId)
    )
  ) {
    throw invalidRequirements("A component cannot be both requested and excluded.");
  }

  const customerCode = input.customerCode ?? null;
  if (
    customerCode !== null &&
    (typeof customerCode !== "string" || !/^C\d{3,}$/i.test(customerCode))
  ) {
    throw invalidRequirements("Workspace customer requirement is invalid.");
  }

  const filters = input.filters === undefined ? {} : input.filters;
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    throw invalidRequirements("Workspace filters are invalid.");
  }
  const validatedFilters = {};
  for (const [key, value] of Object.entries(filters)) {
    const allowed = FILTER_VALUES[key];
    if (!allowed) throw invalidRequirements(`Unsupported data filter: ${key}.`);
    if (allowed === "boolean") {
      if (typeof value !== "boolean") throw invalidRequirements(`Invalid ${key} filter.`);
    } else if (typeof value !== "string" || !allowed.includes(value)) {
      throw invalidRequirements(`Invalid ${key} filter.`);
    }
    validatedFilters[key] = value;
  }

  const explicitOnly = input.explicitOnly ?? false;
  if (typeof explicitOnly !== "boolean") {
    throw invalidRequirements("The explicit-only requirement must be a boolean.");
  }
  const operation = input.operation === undefined ? "replace" : input.operation;
  if (!["replace", "add", "remove", "context"].includes(operation)) {
    throw invalidRequirements("Workspace requirement operation is invalid.");
  }

  return {
    domains,
    customerCode: customerCode?.toUpperCase() || null,
    filters: validatedFilters,
    requestedComponentIds,
    excludedComponentIds,
    explicitOnly,
    prioritizedComponentIds,
    operation,
  };
}

function getPositivePrompt(prompt) {
  const exclusion = /\b(?:without|excluding|exclude|except|don't show|do not show|hide|remove)\b/i.exec(
    prompt
  );
  return exclusion ? prompt.slice(0, exclusion.index) : prompt;
}

function getComponentMatches(text) {
  return COMPONENT_RULES.filter(({ pattern }) => pattern.test(text));
}

function parsePromptRequirements(prompt) {
  const normalized = prompt.toLowerCase();
  const positiveText = getPositivePrompt(prompt);
  const positiveNormalized = positiveText.toLowerCase();
  const excludedText = prompt.slice(positiveText.length);
  const positiveMatches = getComponentMatches(positiveNormalized);
  const excludedMatches = getComponentMatches(excludedText);
  const isOverview =
    /\b(?:complete|full|entire|all[- ]around)\s+(?:customer\s+)?overview\b/.test(
      positiveNormalized
    ) || /\bcomplete customer overview\b/.test(positiveNormalized);

  const domains = new Set(positiveMatches.map(({ domain }) => domain));
  const requestedComponentIds = new Set(
    positiveMatches.map(({ componentId }) => componentId)
  );
  const excludedComponentIds = new Set(
    excludedMatches.map(({ componentId }) => componentId)
  );

  if (isOverview) {
    for (const domain of DATA_DOMAINS) domains.add(domain);
    for (const componentId of componentIds) requestedComponentIds.add(componentId);
  }

  const filters = {};
  if (isOverview) {
    filters.orderHistory = true;
    filters.includeRefundHistory = true;
  }
  if (
    domains.has("payments") &&
    /\b(?:failed|failure|declined)\s+(?:payments?|transactions?)\b|\b(?:payments?|transactions?)\s+(?:failed|failure|declined|not\s+(?:confirmed|processed)|fail(?:ed)?(?:\s+(?:ho|hua|gaya|gayi))?)\b/.test(
      positiveNormalized
    )
  ) {
    filters.paymentStatus = "failed";
  } else if (
    domains.has("payments") &&
    /\b(?:pending|in\s+process|processing)\s+(?:payments?|transactions?)\b|\b(?:payments?|transactions?)\s+(?:is\s+|are\s+|status\s+is\s+)?(?:pending|in\s+process|processing)\b/.test(
      positiveNormalized
    )
  ) {
    filters.paymentStatus = "pending";
  } else if (
    domains.has("payments") &&
    /\b(?:successful|succeeded|completed|paid)\s+(?:payments?|transactions?)\b|\b(?:payments?|transactions?)\s+(?:is\s+|are\s+|status\s+is\s+)?(?:successful|succeeded|completed|paid)\b/.test(
      positiveNormalized
    )
  ) {
    filters.paymentStatus = "successful";
  }

  if (domains.has("refunds")) {
    if (/\b(?:pending|not\s+received|not\s+arrived)\b/.test(positiveNormalized)) {
      filters.refundStatus = "pending";
    } else if (/\bcompleted\b/.test(positiveNormalized)) {
      filters.refundStatus = "completed";
    } else if (/\brefund\s+history\b/.test(positiveNormalized)) {
      filters.includeRefundHistory = true;
    }
  }

  if (
    domains.has("orders") &&
    /\b(?:pending|confirmed|cancelled|delivered)\b/.test(positiveNormalized)
  ) {
    filters.orderStatus = positiveNormalized.match(
      /\b(pending|confirmed|cancelled|delivered)\b/
    )[1];
  }
  if (
    domains.has("orders") &&
    /\b(?:all\s+orders?|order history|purchase history)\b/.test(
      positiveNormalized
    )
  ) {
    filters.orderHistory = true;
  }
  if (
    domains.has("delivery") &&
    /\b(?:delayed|delay|late|shipped|delivered|processing)\b/.test(
      positiveNormalized
    )
  ) {
    filters.deliveryStatus = positiveNormalized.match(
      /\b(delayed|delay|late|shipped|delivered|processing)\b/
    )[1].replace(/^(delay|late)$/, "delayed");
  }
  if (
    domains.has("tickets") || domains.has("complaints")
  ) {
    if (/\b(?:unresolved|open)\b/.test(positiveNormalized)) {
      filters.ticketStatus = /\bunresolved\b/.test(positiveNormalized)
        ? "unresolved"
        : "open";
    } else if (/\bresolved\b/.test(positiveNormalized)) {
      filters.ticketStatus = "resolved";
    }
    if (/\burgent\b/.test(positiveNormalized)) filters.priority = "urgent";
    else if (/\bhigh priority\b/.test(positiveNormalized)) filters.priority = "high";
    const category = positiveNormalized.match(
      /\b(payment|refund|product|delivery|general)\s+(?:support\s+)?(?:tickets?|complaints?)\b/
    );
    if (category && (domains.has("tickets") || domains.has("complaints"))) {
      filters.category = category[1];
    }
  }

  const prioritizedComponentIds = new Set();
  const isPriorityOnlyRequest =
    /^\s*(?:(?:please|also)\s+)*(?:prioriti[sz]e|focus\s+on|prioridad\s+a)\s+(?:the\s+)?(?:complaints?|payments?|refunds?|orders?|delivery|tickets?|customer\s+details?)\s*[.!?]*\s*$/i.test(
      prompt
    );
  for (const match of positiveNormalized.matchAll(
    /\b(?:prioriti[sz]e|focus\s+on|prioridad\s+a)\s+(?:the\s+)?(complaints?|payments?|refunds?|orders?|delivery|tickets?|customer\s+details?)\b/g
  )) {
    const prioritized = getComponentMatches(match[1]);
    if (prioritized.length) {
      prioritizedComponentIds.add(prioritized[0].componentId);
    } else if (/\bcomplaints?\b/.test(match[1])) {
      prioritizedComponentIds.add("ComplaintHistory");
    } else if (/\bpayments?\b/.test(match[1])) {
      prioritizedComponentIds.add("PaymentHistory");
    } else if (/\brefunds?\b/.test(match[1])) {
      prioritizedComponentIds.add("RefundStatus");
    } else if (/\borders?\b/.test(match[1])) {
      prioritizedComponentIds.add("OrderDetails");
    } else if (/\bdelivery\b/.test(match[1])) {
      prioritizedComponentIds.add("DeliveryTracker");
    } else if (/\btickets?\b/.test(match[1])) {
      prioritizedComponentIds.add("TicketQueue");
    }
  }

  if (filters.paymentStatus) domains.add("payments");
  if (filters.refundStatus || filters.includeRefundHistory) domains.add("refunds");
  if (filters.deliveryStatus) domains.add("delivery");
  if (filters.ticketStatus || filters.priority) {
    if (domains.has("complaints")) domains.add("tickets");
  }

  const customerCodes = extractCustomerCodes(prompt);
  if (domains.has("tickets") && customerCodes.length === 1) {
    domains.add("customer");
  }
  const hasContent =
    domains.size > 0 ||
    requestedComponentIds.size > 0 ||
    Object.keys(filters).length > 0;
  const isAdditive =
    /\b(?:also|additionally|in addition|as well|too|bhi)\b|aur\s+bhi/.test(
      normalized
    );
  const removeOnly =
    excludedComponentIds.size > 0 &&
    !hasContent &&
    prioritizedComponentIds.size === 0;
  const contextOnly =
    !hasContent &&
    excludedComponentIds.size === 0 &&
    customerCodes.length === 1;
  const explicitOnly = /\b(?:only|just|sirf|keval)\b/.test(normalized);

  for (const componentId of excludedComponentIds) {
    requestedComponentIds.delete(componentId);
  }

  return validateRequirements({
    domains: isPriorityOnlyRequest ? [] : [...domains],
    customerCode: customerCodes.length === 1 ? customerCodes[0] : null,
    filters: isPriorityOnlyRequest ? {} : filters,
    requestedComponentIds: isPriorityOnlyRequest
      ? []
      : [...requestedComponentIds],
    excludedComponentIds: [...excludedComponentIds],
    explicitOnly,
    prioritizedComponentIds: [...prioritizedComponentIds],
    operation: isPriorityOnlyRequest
      ? "context"
      : removeOnly
        ? "remove"
        : contextOnly
          ? "context"
          : isAdditive
            ? "add"
            : "replace",
  });
}

function mergeRequirementSources(detected, promptRequirements) {
  const first = validateRequirements(detected);
  const second = validateRequirements(promptRequirements);
  const promptHasRequirements =
    second.domains.length > 0 ||
    second.requestedComponentIds.length > 0 ||
    second.excludedComponentIds.length > 0 ||
    Object.keys(second.filters).length > 0;
  const usePromptRequirements =
    promptHasRequirements ||
    second.explicitOnly ||
    second.operation === "context" ||
    second.operation === "remove";
  const domains = usePromptRequirements
    ? second.domains
    : first.domains;
  const excludedComponentIds = usePromptRequirements
    ? second.excludedComponentIds
    : first.excludedComponentIds;
  const requestedComponentIds = (
    usePromptRequirements
      ? second.requestedComponentIds
      : first.requestedComponentIds
  ).filter((componentId) => !excludedComponentIds.includes(componentId));
  const filters = usePromptRequirements ? second.filters : first.filters;
  return validateRequirements({
    domains,
    customerCode: second.customerCode || first.customerCode,
    filters,
    requestedComponentIds,
    excludedComponentIds,
    explicitOnly: usePromptRequirements
      ? second.explicitOnly
      : first.explicitOnly,
    prioritizedComponentIds: usePromptRequirements
      ? second.prioritizedComponentIds
      : first.prioritizedComponentIds,
    operation: second.operation,
  });
}

function mergeRequirements(current, incoming, operation = incoming.operation) {
  const previous = validateRequirements(current || {});
  const next = validateRequirements(incoming || {});
  let base;

  if (operation === "replace" || !current) {
    base = next;
  } else if (operation === "add") {
    base = {
      ...next,
      domains: [...new Set([...previous.domains, ...next.domains])],
      filters: { ...previous.filters, ...next.filters },
      requestedComponentIds: [
        ...new Set([...previous.requestedComponentIds, ...next.requestedComponentIds]),
      ],
      excludedComponentIds: [
        ...new Set([...previous.excludedComponentIds, ...next.excludedComponentIds]),
      ],
      prioritizedComponentIds: [
        ...new Set([
          ...previous.prioritizedComponentIds,
          ...next.prioritizedComponentIds,
        ]),
      ],
      explicitOnly: next.explicitOnly || previous.explicitOnly,
    };
  } else if (operation === "remove") {
    base = {
      ...previous,
      excludedComponentIds: [
        ...new Set([...previous.excludedComponentIds, ...next.excludedComponentIds]),
      ],
      requestedComponentIds: previous.requestedComponentIds.filter(
        (componentId) =>
          !next.excludedComponentIds.includes(componentId) &&
          !next.requestedComponentIds.includes(componentId)
      ),
      prioritizedComponentIds: previous.prioritizedComponentIds.filter(
        (componentId) => !next.excludedComponentIds.includes(componentId)
      ),
    };
  } else {
    base = {
      ...previous,
      domains: [...new Set([...previous.domains, ...next.domains])],
      customerCode: next.customerCode || previous.customerCode,
      requestedComponentIds:
        next.requestedComponentIds.length > 0
          ? next.requestedComponentIds
          : previous.requestedComponentIds,
      excludedComponentIds: [
        ...new Set([...previous.excludedComponentIds, ...next.excludedComponentIds]),
      ],
      explicitOnly: next.explicitOnly || previous.explicitOnly,
      prioritizedComponentIds:
        next.prioritizedComponentIds.length > 0
          ? next.prioritizedComponentIds
          : previous.prioritizedComponentIds,
      filters: { ...previous.filters, ...next.filters },
    };
  }

  const finalExcluded = [...new Set(base.excludedComponentIds)];
  return validateRequirements({
    ...base,
    customerCode:
      operation === "replace"
        ? next.customerCode
        : next.customerCode || previous.customerCode || null,
    requestedComponentIds: base.requestedComponentIds.filter(
      (componentId) => !finalExcluded.includes(componentId)
    ),
    excludedComponentIds: finalExcluded,
    operation,
  });
}

module.exports = {
  DATA_DOMAINS,
  FILTER_VALUES,
  mergeRequirementSources,
  mergeRequirements,
  parsePromptRequirements,
  validateRequirements,
};
