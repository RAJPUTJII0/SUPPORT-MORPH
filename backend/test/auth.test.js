const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "test-only-secret-with-at-least-thirty-two-characters";
process.env.CLIENT_URL = "https://supportmorph.example";
process.env.NODE_ENV = "production";

const app = require("../src/app");
const User = require("../src/models/user.model");

const mongoUri = `mongodb://127.0.0.1:27017/supportmorph_phase1_auth_test_${process.pid}`;
const cookies = new Map();
let server;
let baseUrl;
let csrfToken;

function cookieHeader(jar = cookies) {
  return Array.from(jar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function storeCookies(response, jar = cookies) {
  for (const setCookie of response.headers.getSetCookie()) {
    const [pair] = setCookie.split(";");
    const separator = pair.indexOf("=");
    jar.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
}

async function request(path, options = {}, jar = cookies) {
  const headers = new Headers(options.headers || {});
  headers.set("origin", process.env.CLIENT_URL);

  if (jar.size) {
    headers.set("cookie", cookieHeader(jar));
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers,
  });
  storeCookies(response, jar);
  return response;
}

async function requestJson(path, method, body, jar = cookies, token = csrfToken) {
  return request(
    path,
    {
      method,
      headers: {
        "content-type": "application/json",
        "x-csrf-token": token || "",
      },
      body: JSON.stringify(body),
    },
    jar
  );
}

async function getCsrfToken(jar = cookies) {
  const response = await request("/api/auth/csrf", {}, jar);
  assert.equal(response.status, 200);
  return (await response.json()).csrfToken;
}

before(async () => {
  await mongoose.connect(mongoUri);
  await mongoose.connection.dropDatabase();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("registration, login, protected session persistence, logout, and CSRF protection", async () => {
  const preflight = await request(
    "/api/auth/login",
    {
      method: "OPTIONS",
      headers: {
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type,x-csrf-token",
      },
    },
    new Map()
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), process.env.CLIENT_URL);
  assert.equal(preflight.headers.get("access-control-allow-credentials"), "true");

  const csrfResponse = await request("/api/auth/csrf", {}, cookies);
  assert.equal(csrfResponse.status, 200);
  const csrfCookie = csrfResponse.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("supportmorph_csrf="));
  assert.match(csrfCookie, /HttpOnly/i);
  assert.match(csrfCookie, /Secure/i);
  assert.match(csrfCookie, /SameSite=None/i);
  csrfToken = (await csrfResponse.json()).csrfToken;

  const registration = await requestJson("/api/auth/register", "POST", {
    name: "Riya Agent",
    email: "Riya@example.com",
    password: "correct-horse-42",
  });
  assert.equal(registration.status, 201);

  const registeredBody = await registration.json();
  assert.deepEqual(registeredBody.user, {
    id: registeredBody.user.id,
    name: "Riya Agent",
    email: "riya@example.com",
  });
  assert.equal("password" in registeredBody.user, false);
  assert.match(
    registration.headers.getSetCookie().join(";"),
    /supportmorph_token=.*HttpOnly/i
  );
  const authCookie = registration.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("supportmorph_token="));
  assert.match(authCookie, /Secure/i);
  assert.match(authCookie, /SameSite=None/i);

  const storedUser = await User.findOne({ email: "riya@example.com" }).select("+password");
  assert.ok(storedUser);
  assert.notEqual(storedUser.password, "correct-horse-42");
  assert.equal(await storedUser.comparePassword("correct-horse-42"), true);

  const duplicate = await requestJson("/api/auth/register", "POST", {
    name: "Riya Agent",
    email: "riya@example.com",
    password: "correct-horse-42",
  });
  assert.equal(duplicate.status, 409);

  const currentUser = await request("/api/auth/me");
  assert.equal(currentUser.status, 200);
  assert.equal((await currentUser.json()).user.id, registeredBody.user.id);

  const reloadedBrowserCookies = new Map(cookies);
  const restoredSession = await request("/api/auth/me", {}, reloadedBrowserCookies);
  assert.equal(restoredSession.status, 200);
  assert.equal((await restoredSession.json()).user.email, "riya@example.com");

  const loggedOutBrowserCookies = new Map(cookies);
  loggedOutBrowserCookies.delete("supportmorph_token");
  const invalidLogin = await requestJson(
    "/api/auth/login",
    "POST",
    { email: "riya@example.com", password: "incorrect-password" },
    loggedOutBrowserCookies
  );
  assert.equal(invalidLogin.status, 401);
  assert.equal((await invalidLogin.json()).error.code, "INVALID_CREDENTIALS");

  const loginResponse = await requestJson(
    "/api/auth/login",
    "POST",
    { email: "RIYA@example.com", password: "correct-horse-42" },
    loggedOutBrowserCookies
  );
  assert.equal(loginResponse.status, 200);
  assert.equal((await loginResponse.json()).user.email, "riya@example.com");

  const logoutResponse = await requestJson(
    "/api/auth/logout",
    "POST",
    {},
    loggedOutBrowserCookies
  );
  assert.equal(logoutResponse.status, 200);
  loggedOutBrowserCookies.delete("supportmorph_token");

  const protectedAfterLogout = await request(
    "/api/auth/me",
    {},
    loggedOutBrowserCookies
  );
  assert.equal(protectedAfterLogout.status, 401);

  const protectedWithoutCookie = await request(
    "/api/auth/me",
    {},
    new Map()
  );
  assert.equal(protectedWithoutCookie.status, 401);

  const missingCsrf = await requestJson(
    "/api/auth/logout",
    "POST",
    {},
    new Map(cookies),
    "invalid-token"
  );
  assert.equal(missingCsrf.status, 403);
  assert.equal((await missingCsrf.json()).error.code, "CSRF_REJECTED");

  const health = await request("/api/health");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: "ok", database: "connected" });

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const invalidAttempt = await requestJson(
      "/api/auth/login",
      "POST",
      {},
      new Map(cookies)
    );
    assert.equal(invalidAttempt.status, 400);
  }

  const rateLimited = await requestJson(
    "/api/auth/login",
    "POST",
    {},
    new Map(cookies)
  );
  assert.equal(rateLimited.status, 429);
  assert.equal((await rateLimited.json()).error.code, "RATE_LIMITED");
});

test("development CSRF cookies remain Secure=false and SameSite=Strict", async () => {
  const originalEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";

  try {
    const response = await request("/api/auth/csrf", {}, new Map());
    const csrfCookie = response.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith("supportmorph_csrf="));

    assert.equal(response.status, 200);
    assert.match(csrfCookie, /SameSite=Strict/i);
    assert.doesNotMatch(csrfCookie, /;\s*Secure(?:;|$)/i);
  } finally {
    process.env.NODE_ENV = originalEnvironment;
  }
});
