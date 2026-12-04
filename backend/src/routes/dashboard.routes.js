const express = require("express");
const { getDashboardStats } = require("../controllers/dashboard.controller");
const requireAuth = require("../middleware/auth.middleware");

const router = express.Router();

router.use(requireAuth);
router.get("/stats", getDashboardStats);

module.exports = router;
