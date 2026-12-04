const express = require("express");
const { detect } = require("../controllers/intent.controller");
const requireAuth = require("../middleware/auth.middleware");
const validateIntentRequest = require("../middleware/intent-validation.middleware");

const router = express.Router();

router.post("/detect", requireAuth, validateIntentRequest(), detect);

module.exports = router;
