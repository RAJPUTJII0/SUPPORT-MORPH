const assert = require("node:assert/strict");
const { test } = require("node:test");
const connectDB = require("../src/config/db");
const { assertSafeSeedTarget } = require("../scripts/seed");

test("database connection rejects malformed MongoDB URI schemes", async () => {
  const originalUri = process.env.MONGODB_URI;
  process.env.MONGODB_URI = "mongodb+srv:mongodb+srv://example.invalid/database";

  try {
    await assert.rejects(
      connectDB(),
      /MONGODB_URI must start with "mongodb:\/\/" or "mongodb\+srv:\/\/"\./
    );
  } finally {
    if (originalUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalUri;
    }
  }
});

test("seeding is blocked in production even when remote seeding is enabled", () => {
  const originalEnvironment = process.env.NODE_ENV;
  const originalUri = process.env.MONGODB_URI;
  const originalRemoteSeed = process.env.ALLOW_REMOTE_SEED;
  process.env.NODE_ENV = "production";
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/supportmorph_seed_safety_test";
  process.env.ALLOW_REMOTE_SEED = "true";

  try {
    assert.throws(
      assertSafeSeedTarget,
      /Seeding is allowed only when NODE_ENV=development\./
    );
  } finally {
    if (originalEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnvironment;
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
    if (originalRemoteSeed === undefined) delete process.env.ALLOW_REMOTE_SEED;
    else process.env.ALLOW_REMOTE_SEED = originalRemoteSeed;
  }
});
