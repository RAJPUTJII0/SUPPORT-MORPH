const jwt = require("jsonwebtoken");
const asyncHandler = require("../middleware/async.middleware");
const { issueCsrfToken } = require("../middleware/csrf.middleware");
const User = require("../models/user.model");

const AUTH_COOKIE = "supportmorph_token";
const TOKEN_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function cookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "strict",
    path: "/",
  };
}

function safeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
  };
}

function validateCredentials({ name, email, password }, includeName) {
  if (includeName && (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 60)) {
    return "Name must be between 2 and 60 characters.";
  }

  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    return "Enter a valid email address.";
  }

  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return "Password must be at least 8 characters and no more than 72 bytes.";
  }

  return null;
}

function issueAuthCookie(res, user) {
  const token = jwt.sign({}, process.env.JWT_SECRET, {
    subject: user.id,
    expiresIn: "7d",
  });

  res.cookie(AUTH_COOKIE, token, {
    ...cookieOptions(),
    maxAge: TOKEN_AGE_MS,
  });
}

const getCsrfToken = asyncHandler(async (req, res) => {
  const csrfToken = issueCsrfToken(req, res);
  res.status(200).json({ csrfToken });
});

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  const validationMessage = validateCredentials({ name, email, password }, true);

  if (validationMessage) {
    return res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: validationMessage },
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail }).select("_id");
  if (existingUser) {
    return res.status(409).json({
      error: { code: "EMAIL_IN_USE", message: "An account with this email already exists." },
    });
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
  });

  issueAuthCookie(res, user);
  return res.status(201).json({ user: safeUser(user) });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const validationMessage = validateCredentials({ email, password }, false);

  if (validationMessage) {
    return res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: validationMessage },
    });
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
  const passwordMatches = user ? await user.comparePassword(password) : false;

  if (!passwordMatches) {
    return res.status(401).json({
      error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." },
    });
  }

  issueAuthCookie(res, user);
  return res.status(200).json({ user: safeUser(user) });
});

const logout = asyncHandler(async (req, res) => {
  res.clearCookie(AUTH_COOKIE, cookieOptions());
  return res.status(200).json({ message: "You have been signed out." });
});

const getCurrentUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select("name email");

  if (!user) {
    res.clearCookie(AUTH_COOKIE, cookieOptions());
    return res.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Please sign in to continue." },
    });
  }

  return res.status(200).json({ user: safeUser(user) });
});

module.exports = { getCsrfToken, getCurrentUser, login, logout, register };
