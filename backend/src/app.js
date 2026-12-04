const cors = require("cors");
const cookieParser = require("cookie-parser");
const express = require("express");
const mongoose = require("mongoose");
const authRoutes = require("./routes/auth.routes");
const customerRoutes = require("./routes/customers.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const intentRoutes = require("./routes/intent.routes");
const ticketRoutes = require("./routes/tickets.routes");
const workspaceRoutes = require("./routes/workspace.routes");
const preferencesRoutes = require("./routes/preferences.routes");
const feedbackRoutes = require("./routes/feedback.routes");
const { requireCsrf } = require("./middleware/csrf.middleware");
const { errorHandler, notFound } = require("./middleware/error.middleware");

const app = express();
const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origin === clientUrl) {
        return callback(null, true);
      }

      const error = new Error("Origin is not allowed.");
      error.statusCode = 403;
      error.code = "ORIGIN_REJECTED";
      return callback(error);
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
  })
);
app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    return requireCsrf(req, res, next);
  }
  return next();
});

app.get("/api/health", (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  return res.status(databaseConnected ? 200 : 503).json({
    status: databaseConnected ? "ok" : "unavailable",
    database: databaseConnected ? "connected" : "disconnected",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/tickets", ticketRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/intent", intentRoutes);
app.use("/api/workspace", workspaceRoutes);
app.use("/api/preferences", preferencesRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
