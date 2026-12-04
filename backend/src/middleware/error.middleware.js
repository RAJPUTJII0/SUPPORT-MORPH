function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  error.code = "NOT_FOUND";
  next(error);
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
  let code = error.code || "INTERNAL_SERVER_ERROR";
  let message = statusCode < 500 ? error.message : "An unexpected error occurred.";

  if (error.type === "entity.parse.failed") {
    statusCode = 400;
    code = "INVALID_JSON";
    message = "Request body must contain valid JSON.";
  } else if (error.name === "ValidationError" || error.name === "CastError") {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "The supplied data is invalid.";
  } else if (error.code === 11000) {
    statusCode = 409;
    code = "DUPLICATE_RESOURCE";
    message = "A record with the supplied unique value already exists.";
  }

  if (statusCode >= 500) {
    console.error(error);
  }

  return res.status(statusCode).json({
    error: { code, message },
  });
}

module.exports = { errorHandler, notFound };
