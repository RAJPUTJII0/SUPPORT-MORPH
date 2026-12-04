const httpError = require("../utils/httpError");

const TICKET_CATEGORIES = ["payment", "refund", "product", "delivery", "general"];
const TICKET_PRIORITIES = ["low", "medium", "high", "urgent"];
const TICKET_STATUSES = ["open", "in_progress", "resolved"];

function rejectUnknownKeys(value, allowedKeys) {
  const unknownKeys = Object.keys(value).filter((key) => !allowedKeys.includes(key));
  if (unknownKeys.length) {
    throw httpError(400, "VALIDATION_ERROR", `Unexpected field: ${unknownKeys[0]}.`);
  }
}

function requireObjectBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw httpError(400, "VALIDATION_ERROR", "Request body must be a JSON object.");
  }
}

function validateCustomerSearch(req, res, next) {
  try {
    rejectUnknownKeys(req.query, ["search"]);
    const search = req.query.search;
    if (search !== undefined && (typeof search !== "string" || search.length > 100)) {
      throw httpError(400, "VALIDATION_ERROR", "Search must be a string of at most 100 characters.");
    }

    req.customerSearch = typeof search === "string" ? search.trim() : "";
    return next();
  } catch (error) {
    return next(error);
  }
}

function validateCustomerCode(req, res, next) {
  const customerCode = req.params.customerCode;
  if (typeof customerCode !== "string" || !/^C\d{3,}$/i.test(customerCode)) {
    return next(httpError(400, "VALIDATION_ERROR", "Customer code is invalid."));
  }

  req.customerCode = customerCode.toUpperCase();
  return next();
}

function validateTicketFilters(req, res, next) {
  try {
    rejectUnknownKeys(req.query, ["priority", "status"]);
    const { priority, status } = req.query;

    if (priority !== undefined && !TICKET_PRIORITIES.includes(priority)) {
      throw httpError(400, "VALIDATION_ERROR", "Ticket priority is invalid.");
    }
    if (status !== undefined && !TICKET_STATUSES.includes(status)) {
      throw httpError(400, "VALIDATION_ERROR", "Ticket status is invalid.");
    }

    req.ticketFilters = {};
    if (priority) req.ticketFilters.priority = priority;
    if (status) req.ticketFilters.status = status;
    return next();
  } catch (error) {
    return next(error);
  }
}

function validateCreateTicket(req, res, next) {
  try {
    requireObjectBody(req.body);
    rejectUnknownKeys(req.body, [
      "customerCode",
      "orderCode",
      "subject",
      "description",
      "category",
      "priority",
    ]);

    const { customerCode, orderCode, subject, description, category, priority } = req.body;
    if (typeof customerCode !== "string" || !/^C\d{3,}$/i.test(customerCode.trim())) {
      throw httpError(400, "VALIDATION_ERROR", "A valid customerCode is required.");
    }
    if (
      orderCode !== undefined &&
      (typeof orderCode !== "string" || !/^[A-Z0-9-]{3,30}$/i.test(orderCode.trim()))
    ) {
      throw httpError(400, "VALIDATION_ERROR", "Order code is invalid.");
    }
    if (typeof subject !== "string" || subject.trim().length < 3 || subject.trim().length > 160) {
      throw httpError(400, "VALIDATION_ERROR", "Subject must be between 3 and 160 characters.");
    }
    if (
      typeof description !== "string" ||
      description.trim().length < 5 ||
      description.trim().length > 3000
    ) {
      throw httpError(400, "VALIDATION_ERROR", "Description must be between 5 and 3000 characters.");
    }
    if (!TICKET_CATEGORIES.includes(category)) {
      throw httpError(400, "VALIDATION_ERROR", "Ticket category is invalid.");
    }
    if (!TICKET_PRIORITIES.includes(priority)) {
      throw httpError(400, "VALIDATION_ERROR", "Ticket priority is invalid.");
    }

    req.validatedTicket = {
      customerCode: customerCode.trim().toUpperCase(),
      orderCode: orderCode?.trim().toUpperCase(),
      subject: subject.trim(),
      description: description.trim(),
      category,
      priority,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

function validateTicketId(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    return next(httpError(400, "VALIDATION_ERROR", "Ticket ID is invalid."));
  }

  req.ticketId = req.params.id;
  return next();
}

function validateTicketPatch(req, res, next) {
  try {
    requireObjectBody(req.body);
    rejectUnknownKeys(req.body, ["status", "priority", "resolutionNotes", "assignedAgent"]);
    const keys = Object.keys(req.body);
    if (!keys.length) {
      throw httpError(400, "VALIDATION_ERROR", "Provide at least one ticket field to update.");
    }

    const updates = {};
    if (Object.hasOwn(req.body, "status")) {
      if (!TICKET_STATUSES.includes(req.body.status)) {
        throw httpError(400, "VALIDATION_ERROR", "Ticket status is invalid.");
      }
      updates.status = req.body.status;
    }
    if (Object.hasOwn(req.body, "priority")) {
      if (!TICKET_PRIORITIES.includes(req.body.priority)) {
        throw httpError(400, "VALIDATION_ERROR", "Ticket priority is invalid.");
      }
      updates.priority = req.body.priority;
    }
    if (Object.hasOwn(req.body, "resolutionNotes")) {
      if (typeof req.body.resolutionNotes !== "string" || req.body.resolutionNotes.trim().length > 3000) {
        throw httpError(400, "VALIDATION_ERROR", "Resolution notes must be a string up to 3000 characters.");
      }
      updates.resolutionNotes = req.body.resolutionNotes.trim();
    }
    if (Object.hasOwn(req.body, "assignedAgent")) {
      const { assignedAgent } = req.body;
      if (assignedAgent !== null && (typeof assignedAgent !== "string" || !/^[a-f\d]{24}$/i.test(assignedAgent))) {
        throw httpError(400, "VALIDATION_ERROR", "Assigned agent ID is invalid.");
      }
      updates.assignedAgent = assignedAgent;
    }

    req.validatedTicketPatch = updates;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  validateCreateTicket,
  validateCustomerCode,
  validateCustomerSearch,
  validateTicketFilters,
  validateTicketId,
  validateTicketPatch,
};
