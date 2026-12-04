const path = require("node:path");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const app = require("./app");
const connectDB = require("./config/db");

function validateEnvironment() {
  const required = ["MONGODB_URI", "JWT_SECRET", "CLIENT_URL"];
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  if (process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters long.");
  }

  try {
    new URL(process.env.CLIENT_URL);
  } catch {
    throw new Error("CLIENT_URL must be a valid absolute URL.");
  }
}

async function startServer() {
  validateEnvironment();
  await connectDB();

  const port = Number(process.env.PORT) || 5000;
  app.listen(port, () => {
    console.log(`SupportMorph API listening on port ${port}.`);
  });
}

startServer().catch((error) => {
  console.error("Unable to start the SupportMorph API:", error.message);
  process.exitCode = 1;
});
