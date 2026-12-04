const express = require("express");
const { rateLimit } = require("express-rate-limit");
const {
  getCsrfToken,
  getCurrentUser,
  login,
  logout,
  register,
} = require("../controllers/auth.controller");
const requireAuth = require("../middleware/auth.middleware");

const router = express.Router();
const authenticationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({
      error: {
        code: "RATE_LIMITED",
        message: "Too many authentication attempts. Please try again later.",
      },
    });
  },
});

router.get("/csrf", getCsrfToken);
router.post("/register", authenticationLimiter, register);
router.post("/login", authenticationLimiter, login);
router.post("/logout", logout);
router.get("/me", requireAuth, getCurrentUser);

module.exports = router;
