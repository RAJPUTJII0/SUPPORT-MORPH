const jwt = require("jsonwebtoken");

function requireAuth(req, res, next) {
  const token = req.cookies?.supportmorph_token;

  if (!token) {
    return res.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Please sign in to continue." },
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || typeof payload === "string" || typeof payload.sub !== "string") {
      return res.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "Please sign in to continue." },
      });
    }

    req.user = { id: payload.sub };
    return next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "Please sign in to continue." },
      });
    }

    return next(error);
  }
}

module.exports = requireAuth;
