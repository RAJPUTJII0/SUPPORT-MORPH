const express = require("express");
const { generateWorkspace } = require("../controllers/workspace.controller");
const requireAuth = require("../middleware/auth.middleware");
const validateIntentRequest = require("../middleware/intent-validation.middleware");

const router = express.Router();

router.post(
  "/generate",
  requireAuth,
  validateIntentRequest({ allowCurrentIntents: true }),
  generateWorkspace
);

module.exports = router;
