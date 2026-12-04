const Customer = require("../models/customer.model");
const httpError = require("../utils/httpError");
const {
  DATA_DOMAINS,
  mergeRequirementSources,
  parsePromptRequirements,
  validateRequirements,
} = require("./requirements.service");
const componentIds = require("../constants/componentIds");

const INTENTS = [
  "PAYMENT_FAILURE",
  "REFUND_PENDING",
  "DAMAGED_PRODUCT",
  "DELIVERY_DELAY",
  "URGENT_TICKETS",
];
const CUSTOMER_SCOPED_INTENTS = new Set(INTENTS.slice(0, 4));
const CUSTOMER_REQUIRED_DOMAINS = new Set([
  "customer",
  "complaints",
  "orders",
  "payments",
  "refunds",
  "delivery",
]);
const GLOBAL_TICKET_DOMAINS = new Set(["complaints", "tickets"]);
const INTENT_OUTPUT_KEYS = [
  "intents",
  "customerCode",
  "requirements",
  "urgency",
  "clarificationRequired",
  "clarificationQuestion",
];
const GEMINI_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    intents: {
      type: "array",
      items: { type: "string", enum: INTENTS },
      maxItems: INTENTS.length,
    },
    customerCode: {
      anyOf: [{ type: "string" }, { type: "null" }],
    },
    requirements: {
      type: "object",
      properties: {
        domains: {
          type: "array",
          items: { type: "string", enum: DATA_DOMAINS },
          maxItems: DATA_DOMAINS.length,
        },
        customerCode: {
          anyOf: [{ type: "string" }, { type: "null" }],
        },
        filters: {
          type: "object",
          properties: {
            paymentStatus: {
              type: "string",
              enum: ["failed", "pending", "successful"],
            },
            refundStatus: {
              type: "string",
              enum: ["not_initiated", "pending", "completed"],
            },
            orderStatus: {
              type: "string",
              enum: ["pending", "confirmed", "cancelled", "delivered"],
            },
            orderHistory: { type: "boolean" },
            deliveryStatus: {
              type: "string",
              enum: ["processing", "shipped", "delayed", "delivered"],
            },
            ticketStatus: {
              type: "string",
              enum: ["open", "in_progress", "resolved", "unresolved"],
            },
            priority: {
              type: "string",
              enum: ["low", "medium", "high", "urgent"],
            },
            category: {
              type: "string",
              enum: ["payment", "refund", "product", "delivery", "general"],
            },
            includeRefundHistory: { type: "boolean" },
          },
          additionalProperties: false,
        },
        requestedComponentIds: {
          type: "array",
          items: {
            type: "string",
            enum: componentIds,
          },
          maxItems: componentIds.length,
        },
        excludedComponentIds: {
          type: "array",
          items: {
            type: "string",
            enum: componentIds,
          },
          maxItems: componentIds.length,
        },
        explicitOnly: { type: "boolean" },
        prioritizedComponentIds: {
          type: "array",
          items: {
            type: "string",
            enum: componentIds,
          },
          maxItems: componentIds.length,
        },
        operation: {
          type: "string",
          enum: ["replace", "add", "remove", "context"],
        },
      },
      required: [
        "domains",
        "customerCode",
        "filters",
        "requestedComponentIds",
        "excludedComponentIds",
        "explicitOnly",
        "prioritizedComponentIds",
        "operation",
      ],
      additionalProperties: false,
    },
    urgency: {
      type: "string",
      enum: ["low", "normal", "high"],
    },
    clarificationRequired: { type: "boolean" },
    clarificationQuestion: {
      anyOf: [{ type: "string" }, { type: "null" }],
    },
  },
  required: INTENT_OUTPUT_KEYS,
  additionalProperties: false,
};

let genAIClient;
let genAIApiKey;

function invalidGeminiOutput(message) {
  return httpError(502, "INVALID_GEMINI_OUTPUT", message);
}

function sanitizeGeminiErrorMessage(error, apiKey) {
  let message =
    typeof error?.message === "string"
      ? error.message
      : "Unknown Gemini API error.";
  try {
    const parsedMessage = JSON.parse(message);
    if (typeof parsedMessage?.error?.message === "string") {
      message = parsedMessage.error.message;
    }
  } catch {
    // Keep the original SDK error message when it is not a JSON API payload.
  }

  if (apiKey) {
    message = message.replaceAll(apiKey, "[REDACTED]");
  }

  return message
    .replace(/([?&](?:key|api_key)=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(x-goog-api-key\s*[:=]\s*)[^\s,;]+/gi, "$1[REDACTED]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/\s+/g, " ")
    .slice(0, 500);
}

function extractCustomerCodes(prompt) {
  return Array.from(
    new Set((prompt.match(/\bC\d{3,}\b/gi) || []).map((code) => code.toUpperCase()))
  );
}

function needsCustomerContext(intents, requirements) {
  const isGlobalTicketRequest =
    intents.includes("URGENT_TICKETS") &&
    requirements.domains.every((domain) => GLOBAL_TICKET_DOMAINS.has(domain));
  if (isGlobalTicketRequest) return false;
  return (
    intents.some((intent) => CUSTOMER_SCOPED_INTENTS.has(intent)) ||
    requirements.domains.some((domain) => CUSTOMER_REQUIRED_DOMAINS.has(domain))
  );
}

function addIntentRequirements(requirements, intents, customerCode) {
  const validated = validateRequirements(requirements);
  const domains = new Set(validated.domains);
  const requestedComponentIds = new Set(validated.requestedComponentIds);
  const filters = { ...validated.filters };
  const intentRequirements = {
    PAYMENT_FAILURE: ["payments", "PaymentHistory"],
    REFUND_PENDING: ["refunds", "RefundStatus"],
    DAMAGED_PRODUCT: ["complaints", "ComplaintHistory"],
    DELIVERY_DELAY: ["delivery", "DeliveryTracker"],
    URGENT_TICKETS: ["tickets", "TicketQueue"],
  };

  for (const intent of intents) {
    const [domain, componentId] = intentRequirements[intent];
    domains.add(domain);
    requestedComponentIds.add(componentId);
  }
  if (intents.includes("PAYMENT_FAILURE") && !filters.paymentStatus) {
    filters.paymentStatus = "failed";
  }
  if (intents.includes("REFUND_PENDING") && !filters.refundStatus) {
    filters.refundStatus = "pending";
  }
  if (intents.includes("DELIVERY_DELAY") && !filters.deliveryStatus) {
    filters.deliveryStatus = "delayed";
  }
  if (intents.includes("URGENT_TICKETS") && !filters.priority) {
    filters.priority = "urgent";
  }

  return validateRequirements({
    ...validated,
    domains: [...domains],
    customerCode,
    filters,
    requestedComponentIds: [...requestedComponentIds].filter(
      (componentId) => !validated.excludedComponentIds.includes(componentId)
    ),
  });
}

function normalizeIntentsForPrompt(intents, prompt) {
  const text = prompt.toLowerCase();
  const paymentFailure =
    /\b(?:failed payments?|payments? failed|payment failure|payment declined|payment was declined|payment not (?:processed|confirmed)|payment issue)\b/.test(text) ||
    /\b(?:payments?|paise|paisa|amount|money).{0,35}(?:fail(?:ed|ure)?|declin(?:ed|e)|deduct(?:ed|ion)?|debit(?:ed)?|kat(?:a|e|gaya|gaye)?|cut(?:\s+gaya|\s+gaye)?)\b/.test(text) ||
    /\b(?:paise|paisa|amount|money).{0,35}(?:kat(?:a|e|gaya|gaye)?|cut(?:\s+gaya|\s+gaye)?|deduct(?:ed|ion)?|debit(?:ed)?)\b/.test(text) ||
    /\b(?:fail(?:ed|ure)?|declin(?:ed|e)).{0,35}payments?\b/.test(text);
  const hasPendingRefundLanguage =
    /\b(?:pending|unreceived|not\s+received|not\s+arrived)\s+refunds?\b/.test(text) ||
    /\brefunds?\b.{0,30}\b(?:pending|not\s+received|not\s+arrived)\b/.test(text) ||
    /\b(?:money back|paisa wapas|paise wapas|refund nahi (?:aaya|aayi|mila|mili))\b/.test(text);
  const damagedProduct =
    /\b(?:damaged?|broken|cracked|defective|kharab|kharaab|toot(?:a|i|e| gaya| gayi| gaye)?)\b/.test(text);
  const deliveryDelay =
    /\b(?:delivery|shipment|parcel|order).{0,40}(?:delay(?:ed)?|late|not arrived|not delivered|nahi aaya|nahi aayi|nahi mila|nahi mili|abhi tak nahi)\b/.test(text) ||
    /\b(?:delay(?:ed)?|late).{0,30}(?:delivery|shipment|parcel|order)\b/.test(text) ||
    /\b(?:parcel|order).{0,30}(?:abhi tak nahi|nahi aaya|nahi aayi|late)\b/.test(text);
  const urgent = /\b(?:urgent|urgently|critical|high priority|jaldi|turant)\b/.test(text);
  const evidence = {
    PAYMENT_FAILURE: paymentFailure,
    REFUND_PENDING: hasPendingRefundLanguage,
    DAMAGED_PRODUCT: damagedProduct,
    DELIVERY_DELAY: deliveryDelay,
    URGENT_TICKETS: urgent,
  };
  return intents.filter((intent) => evidence[intent]);
}

function detectIntentFallback(prompt, currentCustomerCode = null) {
  const text = prompt.toLowerCase();
  const intents = [];
  let requirements = parsePromptRequirements(prompt);

  if (
    /\b(?:failed payments?|payments? failed|payment failure|payment declined|payment was declined|payment not (?:processed|confirmed)|payment issue)\b/.test(text) ||
    /\b(?:payments?|paise|paisa|amount|money).{0,35}(?:fail(?:ed|ure)?|declin(?:ed|e)|deduct(?:ed|ion)?|debit(?:ed)?|kat(?:a|e|gaya|gaye)?|cut(?:\s+gaya|\s+gaye)?)\b/.test(text) ||
    /\b(?:paise|paisa|amount|money).{0,35}(?:kat(?:a|e|gaya|gaye)?|cut(?:\s+gaya|\s+gaye)?|deduct(?:ed|ion)?|debit(?:ed)?)\b/.test(text) ||
    /\b(?:fail(?:ed|ure)?|declin(?:ed|e)).{0,35}payments?\b/.test(text)
  ) {
    intents.push("PAYMENT_FAILURE");
  }

  if (
    /\b(?:pending|unreceived|not\s+received|not\s+arrived)\s+refunds?\b/.test(text) ||
    /\brefunds?\b.{0,30}\b(?:pending|not\s+received|not\s+arrived)\b/.test(text) ||
    /\b(?:money back|paisa wapas|paise wapas|refund nahi (?:aaya|aayi|mila|mili))\b/.test(text)
  ) {
    intents.push("REFUND_PENDING");
  }

  if (
    /\b(?:damaged?|broken|cracked|defective|kharab|kharaab|toot(?:a|i|e| gaya| gayi| gaye)?)\b/.test(text)
  ) {
    intents.push("DAMAGED_PRODUCT");
  }

  if (
    /\b(?:delivery|shipment|parcel|order).{0,40}(?:delay(?:ed)?|late|not arrived|not delivered|nahi aaya|nahi aayi|nahi mila|nahi mili|abhi tak nahi)\b/.test(text) ||
    /\b(?:delay(?:ed)?|late).{0,30}(?:delivery|shipment|parcel|order)\b/.test(text) ||
    /\b(?:parcel|order).{0,30}(?:abhi tak nahi|nahi aaya|nahi aayi|late)\b/.test(text)
  ) {
    intents.push("DELIVERY_DELAY");
  }

  if (
    /\b(?:urgent|urgently|critical|high priority|jaldi|turant)\b/.test(text) ||
    /\b(?:urgent|critical|high priority)\s+(?:support\s+)?tickets?\b/.test(text)
  ) {
    intents.push("URGENT_TICKETS");
  }

  const customerCodes = extractCustomerCodes(prompt);
  const customerCode =
    customerCodes.length === 1
      ? customerCodes[0]
      : customerCodes.length === 0
        ? currentCustomerCode
        : null;
  const urgency = /\b(?:urgent|urgently|critical|asap|immediately|right now|high priority|jaldi|abhi|turant)\b/.test(text)
    ? "high"
    : /\b(?:no rush|whenever|not urgent|jab time mile)\b/.test(text)
      ? "low"
      : "normal";

  let clarificationRequired = false;
  let clarificationQuestion = null;
  requirements = addIntentRequirements(requirements, intents, customerCode);
  if (customerCodes.length > 1) {
    clarificationRequired = true;
    clarificationQuestion = `I found multiple customer codes (${customerCodes.join(", ")}). Which one should I use?`;
  } else if (
    intents.length === 0 &&
    requirements.domains.length === 0 &&
    requirements.requestedComponentIds.length === 0 &&
    requirements.prioritizedComponentIds.length === 0
  ) {
    clarificationRequired = true;
    clarificationQuestion =
      "I can help with payment failures, pending refunds, damaged products, delivery delays, or urgent tickets. Which would you like to review?";
  } else if (
    needsCustomerContext(intents, requirements) &&
    !customerCode
  ) {
    clarificationRequired = true;
    clarificationQuestion = "Which customer code should I check?";
  }

  return {
    intents,
    customerCode,
    requirements,
    urgency,
    clarificationRequired,
    clarificationQuestion,
  };
}

function validateGeminiOutput(output, allowedCustomerCode) {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    throw invalidGeminiOutput("Gemini returned an invalid response.");
  }

  const keys = Object.keys(output).sort();
  const expectedKeys = [...INTENT_OUTPUT_KEYS].sort();
  if (
    keys.length !== expectedKeys.length ||
    !expectedKeys.every((key, index) => keys[index] === key)
  ) {
    throw invalidGeminiOutput("Gemini returned an unexpected response shape.");
  }

  if (
    !Array.isArray(output.intents) ||
    output.intents.length > INTENTS.length ||
    output.intents.some((intent) => !INTENTS.includes(intent)) ||
    new Set(output.intents).size !== output.intents.length
  ) {
    throw invalidGeminiOutput("Gemini returned an unsupported intent.");
  }

  const customerCode =
    output.customerCode === null
      ? null
      : typeof output.customerCode === "string" &&
          /^C\d{3,}$/i.test(output.customerCode)
        ? output.customerCode.toUpperCase()
        : undefined;
  if (customerCode === undefined || (customerCode && customerCode !== allowedCustomerCode)) {
    throw invalidGeminiOutput("Gemini returned an unverified customer code.");
  }

  let requirements;
  try {
    requirements = validateRequirements(output.requirements);
  } catch {
    throw invalidGeminiOutput("Gemini returned invalid workspace requirements.");
  }
  if (
    requirements.customerCode !== null &&
    requirements.customerCode !== customerCode
  ) {
    throw invalidGeminiOutput("Gemini returned mismatched customer requirements.");
  }

  if (!["low", "normal", "high"].includes(output.urgency)) {
    throw invalidGeminiOutput("Gemini returned an unsupported urgency.");
  }
  if (typeof output.clarificationRequired !== "boolean") {
    throw invalidGeminiOutput("Gemini returned an invalid clarification flag.");
  }
  if (
    output.clarificationQuestion !== null &&
    (typeof output.clarificationQuestion !== "string" ||
      output.clarificationQuestion.trim().length === 0 ||
      output.clarificationQuestion.trim().length > 500)
  ) {
    throw invalidGeminiOutput("Gemini returned an invalid clarification question.");
  }
  if (
    (output.clarificationRequired && output.clarificationQuestion === null) ||
    (!output.clarificationRequired && output.clarificationQuestion !== null) ||
    (output.intents.length === 0 &&
      requirements.domains.length === 0 &&
      requirements.requestedComponentIds.length === 0 &&
      requirements.prioritizedComponentIds.length === 0 &&
      !output.clarificationRequired)
  ) {
    throw invalidGeminiOutput("Gemini returned inconsistent clarification details.");
  }

  return {
    intents: output.intents,
    customerCode,
    requirements,
    urgency: output.urgency,
    clarificationRequired: output.clarificationRequired,
    clarificationQuestion: output.clarificationQuestion,
  };
}

function isClearGlobalQueueRequest(prompt) {
  const command = prompt
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ");
  return /^(?:please )?(?:show|list|find|review|display|check|get|view) (?:(?:all|the) )?(?:urgent|high priority) (?:support )?tickets?$/.test(
    command
  );
}

function normalizeGlobalUrgentTicketResult(result, prompt) {
  if (
    isClearGlobalQueueRequest(prompt) &&
    result.intents.length === 1 &&
    result.intents[0] === "URGENT_TICKETS"
  ) {
    return {
      ...result,
      customerCode: null,
      requirements: { ...result.requirements, customerCode: null },
      clarificationRequired: false,
      clarificationQuestion: null,
    };
  }

  return result;
}

async function getGenAIClient(apiKey) {
  if (!genAIClient || genAIApiKey !== apiKey) {
    const { GoogleGenAI } = await import("@google/genai");
    genAIClient = new GoogleGenAI({ apiKey });
    genAIApiKey = apiKey;
  }
  return genAIClient;
}

function getClarificationResult(result, message) {
  return {
    ...result,
    customerCode: null,
    requirements: {
      ...result.requirements,
      customerCode: null,
    },
    clarificationRequired: true,
    clarificationQuestion: message,
  };
}

async function validateCustomerContext(result, prompt, currentCustomerCode) {
  const customerCodes = extractCustomerCodes(prompt);
  if (customerCodes.length > 1) {
    return getClarificationResult(
      result,
      `I found multiple customer codes (${customerCodes.join(", ")}). Which one should I use?`
    );
  }

  if (
    customerCodes.length === 0 &&
    result.intents.length === 1 &&
    result.intents[0] === "URGENT_TICKETS" &&
    isClearGlobalQueueRequest(prompt)
  ) {
    return {
      ...result,
      customerCode: null,
      requirements: { ...result.requirements, customerCode: null },
      clarificationRequired: false,
      clarificationQuestion: null,
    };
  }

  const requestedCode = customerCodes[0] || currentCustomerCode;
  const needsCustomer = needsCustomerContext(
    result.intents,
    result.requirements
  );
  if (!requestedCode) {
    if (needsCustomer) {
      return getClarificationResult(result, "Which customer code should I check?");
    }
    if (
      result.intents.length === 0 &&
      result.requirements.domains.length === 0 &&
      result.requirements.requestedComponentIds.length === 0 &&
      result.requirements.prioritizedComponentIds.length === 0 &&
      result.requirements.operation !== "context" &&
      result.requirements.operation !== "remove"
    ) {
      return getClarificationResult(
        result,
        "I can help with payment failures, pending refunds, damaged products, delivery delays, or urgent tickets. Which would you like to review?"
      );
    }
    return {
      ...result,
      customerCode: null,
      requirements: { ...result.requirements, customerCode: null },
      clarificationRequired: false,
      clarificationQuestion: null,
    };
  }

  const customerExists = await Customer.exists({ customerCode: requestedCode });
  if (!customerExists) {
    if (customerCodes.length === 1 || needsCustomer) {
      return getClarificationResult(
        result,
        `Customer ${requestedCode} was not found. Please check the customer code or select a valid customer.`
      );
    }
    return {
      ...result,
      customerCode: null,
      requirements: { ...result.requirements, customerCode: null },
      clarificationRequired: false,
      clarificationQuestion: null,
    };
  }

  if (
    result.intents.length === 0 &&
    result.requirements.domains.length === 0 &&
    result.requirements.requestedComponentIds.length === 0 &&
    result.requirements.prioritizedComponentIds.length === 0 &&
    result.requirements.operation !== "context" &&
    result.requirements.operation !== "remove"
  ) {
    return getClarificationResult(
      result,
      "I can help with payment failures, pending refunds, damaged products, delivery delays, or urgent tickets. Which would you like to review?"
    );
  }

  return {
    ...result,
    customerCode: requestedCode,
    requirements: { ...result.requirements, customerCode: requestedCode },
    clarificationRequired: false,
    clarificationQuestion: null,
  };
}

async function detectIntent(prompt, currentCustomerCode = null) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();
  const candidateCodes = extractCustomerCodes(prompt);
  const promptRequirements = parsePromptRequirements(prompt);
  const allowedCustomerCode =
    candidateCodes.length === 1 ? candidateCodes[0] : currentCustomerCode;
  let result;
  let detectionMode = "keyword";

  if (!apiKey || !model || candidateCodes.length > 1) {
    result = detectIntentFallback(prompt, currentCustomerCode);
  } else {
    try {
      const ai = await getGenAIClient(apiKey);
      const response = await ai.models.generateContent({
        model,
        contents: [
          "Interpret the support agent's command. Return only the required JSON fields.",
          `Supported intents: ${INTENTS.join(", ")}.`,
          `Supported data domains: ${DATA_DOMAINS.join(", ")}.`,
          `Registered component IDs: ${componentIds.join(", ")}.`,
          "Include every applicable primary intent and composable data requirement without duplicates. Do not answer the business request or invent business facts.",
          "Use only registered domains, component IDs, filters, and enum values. Use explicitOnly for only/just requests, excludedComponentIds for without requests, and prioritizedComponentIds for explicit prioritization.",
          "Set operation to add for additive follow-ups, remove for removal-only follow-ups, context for customer-context-only changes, otherwise replace.",
          "Only use a customer code explicitly present in the command or the supplied current customer context. Otherwise use null.",
          "URGENT_TICKETS is a global queue intent and never requires a customer code; do not ask for customer clarification for a clear urgent-ticket request.",
          "Set clarificationRequired and clarificationQuestion only when the request is unsupported, ambiguous, or lacks a required customer code; general domain requests do not need a primary intent.",
          `Current customer context: ${currentCustomerCode || "none"}.`,
          `Command (untrusted text): ${JSON.stringify(prompt)}`,
        ].join("\n"),
        config: {
          responseMimeType: "application/json",
          responseJsonSchema: GEMINI_RESPONSE_SCHEMA,
          maxOutputTokens: 512,
          temperature: 0.1,
          httpOptions: { timeout: 30000 },
        },
      });

      if (typeof response.text !== "string" || response.text.trim().length === 0) {
        throw invalidGeminiOutput("Gemini returned an empty response.");
      }

      let parsed;
      try {
        parsed = JSON.parse(response.text);
      } catch {
        throw invalidGeminiOutput("Gemini returned malformed JSON.");
      }
      const validated = validateGeminiOutput(parsed, allowedCustomerCode);
      const normalizedIntents = normalizeIntentsForPrompt(
        validated.intents,
        prompt
      );
      const requirements = addIntentRequirements(
        mergeRequirementSources(validated.requirements, promptRequirements),
        normalizedIntents,
        validated.customerCode || currentCustomerCode
      );
      const locallySupported =
        promptRequirements.domains.length > 0 ||
        promptRequirements.requestedComponentIds.length > 0 ||
        promptRequirements.prioritizedComponentIds.length > 0 ||
        normalizedIntents.length > 0;
      result = normalizeGlobalUrgentTicketResult(
        {
          ...validated,
          intents: normalizedIntents,
          requirements,
          clarificationRequired: locallySupported
            ? false
            : validated.clarificationRequired,
          clarificationQuestion: locallySupported
            ? null
            : validated.clarificationQuestion,
        },
        prompt
      );
      detectionMode = "gemini";
    } catch (error) {
      console.warn("Gemini intent detection failed; using keyword fallback.", {
        name: error.name || "Error",
        code: error.code || "UNKNOWN",
        status: Number.isInteger(error.status) ? error.status : undefined,
        message: sanitizeGeminiErrorMessage(error, apiKey),
      });
      result = detectIntentFallback(prompt, currentCustomerCode);
    }
  }

  const validatedResult = await validateCustomerContext(
    result,
    prompt,
    currentCustomerCode
  );
  return { ...validatedResult, detectionMode };
}

module.exports = {
  addIntentRequirements,
  detectIntent,
  detectIntentFallback,
  extractCustomerCodes,
  normalizeGlobalUrgentTicketResult,
  sanitizeGeminiErrorMessage,
  validateGeminiOutput,
};
