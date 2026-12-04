const express = require("express");
const { recordFeedback } = require("../controllers/preferences.controller");
const requireAuth = require("../middleware/auth.middleware");
const { validateFeedback } = require("../middleware/preference-validation.middleware");

const router = express.Router();

router.post("/", requireAuth, validateFeedback, recordFeedback);

module.exports = router;
