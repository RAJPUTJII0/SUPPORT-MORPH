const componentIds = require("../constants/componentIds");
const httpError = require("../utils/httpError");

const COMPONENT_ID_SET = new Set(componentIds);
const PREFERENCE_ACTIONS = new Set(["pin", "unpin", "hide", "show", "reset"]);

function validatePreferencePatch(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return next(httpError(400, "VALIDATION_ERROR", "Request body must be a JSON object."));
  }

  if (
    typeof body.action !== "string" ||
    !PREFERENCE_ACTIONS.has(body.action)
  ) {
    return next(httpError(400, "VALIDATION_ERROR", "Preference action is invalid."));
  }

  if (body.action === "reset") {
    if (Object.keys(body).length !== 1) {
      return next(
        httpError(400, "VALIDATION_ERROR", "Reset does not accept additional fields.")
      );
    }
    req.validatedPreferenceAction = { action: "reset" };
    return next();
  }

  if (
    Object.keys(body).length !== 2 ||
    typeof body.componentId !== "string" ||
    !COMPONENT_ID_SET.has(body.componentId)
  ) {
    return next(
      httpError(400, "VALIDATION_ERROR", "A registered component ID is required.")
    );
  }

  req.validatedPreferenceAction = {
    action: body.action,
    componentId: body.componentId,
  };
  return next();
}

function validateFeedback(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return next(httpError(400, "VALIDATION_ERROR", "Request body must be a JSON object."));
  }

  const allowedKeys = new Set(["helpful", "componentId"]);
  const unknownKey = Object.keys(body).find((key) => !allowedKeys.has(key));
  if (unknownKey || typeof body.helpful !== "boolean") {
    return next(
      httpError(400, "VALIDATION_ERROR", "Feedback requires a helpful boolean.")
    );
  }

  if (
    body.componentId !== undefined &&
    (typeof body.componentId !== "string" || !COMPONENT_ID_SET.has(body.componentId))
  ) {
    return next(
      httpError(400, "UNKNOWN_COMPONENT_ID", "Feedback component ID is invalid.")
    );
  }

  req.validatedFeedback = {
    helpful: body.helpful,
    componentId: body.componentId,
  };
  return next();
}

module.exports = {
  validateFeedback,
  validatePreferencePatch,
};
