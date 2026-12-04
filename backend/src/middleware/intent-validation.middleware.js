const httpError = require("../utils/httpError");
const componentMetadata = require("../constants/componentMetadata");
const { validateRequirements } = require("../services/requirements.service");

const SUPPORTED_INTENTS = new Set(
  componentMetadata.flatMap(({ supportedIntents }) => supportedIntents)
);

function validateIntentRequest({ allowCurrentIntents = false } = {}) {
  return function validateIntent(req, res, next) {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return next(httpError(400, "VALIDATION_ERROR", "Request body must be a JSON object."));
    }

    const allowedKeys = ["prompt", "currentCustomerCode"];
    if (allowCurrentIntents) allowedKeys.push("currentIntents");
    if (allowCurrentIntents) allowedKeys.push("currentRequirements");
    const unknownKeys = Object.keys(body).filter((key) => !allowedKeys.includes(key));
    if (unknownKeys.length) {
      return next(
        httpError(400, "VALIDATION_ERROR", `Unexpected field: ${unknownKeys[0]}.`)
      );
    }

    if (
      typeof body.prompt !== "string" ||
      body.prompt.trim().length === 0 ||
      body.prompt.trim().length > 2000
    ) {
      return next(
        httpError(400, "VALIDATION_ERROR", "Prompt must contain 1 to 2000 characters.")
      );
    }

    let currentCustomerCode = null;
    if (body.currentCustomerCode !== undefined && body.currentCustomerCode !== null) {
      if (
        typeof body.currentCustomerCode !== "string" ||
        !/^C\d{3,}$/i.test(body.currentCustomerCode.trim())
      ) {
        return next(
          httpError(400, "VALIDATION_ERROR", "Current customer code is invalid.")
        );
      }

      currentCustomerCode = body.currentCustomerCode.trim().toUpperCase();
    }

    let currentIntents = [];
    if (allowCurrentIntents && body.currentIntents !== undefined) {
      if (
        !Array.isArray(body.currentIntents) ||
        body.currentIntents.some((intent) => !SUPPORTED_INTENTS.has(intent)) ||
        new Set(body.currentIntents).size !== body.currentIntents.length
      ) {
        return next(
          httpError(400, "VALIDATION_ERROR", "Current intent context is invalid.")
        );
      }
      currentIntents = body.currentIntents;
    }

    let currentRequirements = null;
    if (allowCurrentIntents && body.currentRequirements !== undefined) {
      try {
        currentRequirements = validateRequirements(body.currentRequirements);
        if (currentCustomerCode) {
          currentRequirements = validateRequirements({
            ...currentRequirements,
            customerCode: currentCustomerCode,
          });
        }
      } catch (error) {
        return next(
          httpError(400, "VALIDATION_ERROR", error.message || "Current requirements are invalid.")
        );
      }
    }

    req.validatedIntent = {
      prompt: body.prompt.trim(),
      currentCustomerCode,
      currentIntents,
      currentRequirements,
    };
    return next();
  };
}

module.exports = validateIntentRequest;
