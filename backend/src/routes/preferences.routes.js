const express = require("express");
const {
  getPreferences,
  updatePreferences,
} = require("../controllers/preferences.controller");
const requireAuth = require("../middleware/auth.middleware");
const { validatePreferencePatch } = require("../middleware/preference-validation.middleware");

const router = express.Router();

router.get("/", requireAuth, getPreferences);
router.patch("/", requireAuth, validatePreferencePatch, updatePreferences);

module.exports = router;
