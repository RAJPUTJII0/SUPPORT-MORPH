const crypto = require("node:crypto");

const CSRF_COOKIE = "supportmorph_csrf";
const CSRF_HEADER = "x-csrf-token";

function signToken(token) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(token)
    .digest("hex");
}

function issueCsrfToken(req, res) {
  const token = crypto.randomBytes(32).toString("hex");
  const signedToken = `${token}.${signToken(token)}`;
  const isProduction = process.env.NODE_ENV === "production";

  res.cookie(CSRF_COOKIE, signedToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "strict",
    path: "/",
    maxAge: 2 * 60 * 60 * 1000,
  });

  return token;
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    crypto.timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function requireCsrf(req, res, next) {
  const configuredOrigin = process.env.CLIENT_URL?.replace(/\/$/, "");
  const origin = req.get("origin");
  const cookie = req.cookies?.[CSRF_COOKIE];
  const header = req.get(CSRF_HEADER);
  const parts = typeof cookie === "string" ? cookie.split(".") : [];

  if (
    !configuredOrigin ||
    origin !== configuredOrigin ||
    parts.length !== 2 ||
    !/^[a-f0-9]{64}$/.test(parts[0]) ||
    !/^[a-f0-9]{64}$/.test(parts[1])
  ) {
    return res.status(403).json({
      error: { code: "CSRF_REJECTED", message: "The request could not be verified." },
    });
  }

  const [token, signature] = parts;
  if (
    !header ||
    !safeEqual(header, token) ||
    !safeEqual(signature, signToken(token))
  ) {
    return res.status(403).json({
      error: { code: "CSRF_REJECTED", message: "The request could not be verified." },
    });
  }

  return next();
}

module.exports = { issueCsrfToken, requireCsrf };
