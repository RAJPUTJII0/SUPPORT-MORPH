const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "intent-test-secret-with-at-least-thirty-two-characters";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.NODE_ENV = "test";
process.env.GEMINI_API_KEY = "";

const app = require("../src/app");
const Customer = require("../src/models/customer.model");
const Preference = require("../src/models/preference.model");
const {
  normalizeGlobalUrgentTicketResult,
  sanitizeGeminiErrorMessage,
  validateGeminiOutput,
} = require("../src/services/intent.service");

const mongoUri = `mongodb://127.0.0.1:27017/supportmorph_intent_test_${process.pid}`;
const cookies = new Map();
let server;
let baseUrl;
let csrfToken;
let currentUserId;
let currentUserEmail;

function cookieHeader(jar) {
  return Array.from(jar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function storeCookies(response, jar) {
  for (const setCookie of response.headers.getSetCookie()) {
    const [pair] = setCookie.split(";");
    const separator = pair.indexOf("=");
    jar.set(pair.slice(0, separator), pair.slice(separator + 1));
  }
}

async function request(path, options = {}, jar = cookies) {
  const headers = new Headers(options.headers || {});
  headers.set("origin", process.env.CLIENT_URL);
  if (jar.size) headers.set("cookie", cookieHeader(jar));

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

before(async () => {
  await mongoose.connect(mongoUri);
  await mongoose.connection.dropDatabase();
  await Customer.insertMany(
    Array.from({ length: 6 }, (_, index) => {
      const number = index + 101;
      return {
        customerCode: `C${number}`,
        name: `Test Customer ${number}`,
        email: `customer${number}@example.test`,
        phone: `+91 98765 0${String(number).slice(-3)}`,
        address: `${number} Test Road, Pune, Maharashtra`,
      };
    })
  );

  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const csrfResponse = await request("/api/auth/csrf");
  csrfToken = (await csrfResponse.json()).csrfToken;
  currentUserEmail = `intent-${process.pid}@example.test`;
  const registration = await requestJson("/api/auth/register", "POST", {
    name: "Intent Test Agent",
    email: currentUserEmail,
    password: "intent-test-password",
  });
  assert.equal(registration.status, 201);
  currentUserId = (await registration.json()).user.id;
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

test("Gemini error detail is retained while credentials are redacted", () => {
  const apiKey = "test-api-key-secret";
  const message = JSON.stringify({
    error: {
      message:
        `NOT_FOUND: model unavailable; key=${apiKey}; ` +
        `https://example.test?key=${apiKey}`,
    },
  });
  const sanitized = sanitizeGeminiErrorMessage({ message }, apiKey);

  assert.match(sanitized, /NOT_FOUND: model unavailable/);
  assert.doesNotMatch(sanitized, new RegExp(apiKey));
  assert.equal((sanitized.match(/\[REDACTED\]/g) || []).length, 2);
});

test("clear global urgent-ticket commands do not ask for customer clarification", () => {
  const geminiResult = {
    intents: ["URGENT_TICKETS"],
    customerCode: null,
    urgency: "high",
    clarificationRequired: true,
    clarificationQuestion: "Which customer?",
  };
  const result = normalizeGlobalUrgentTicketResult(
    geminiResult,
    "Show all urgent support tickets."
  );
  assert.equal(result.clarificationRequired, false);
  assert.equal(result.clarificationQuestion, null);

  const ambiguous = normalizeGlobalUrgentTicketResult(
    geminiResult,
    "Show urgent tickets for the region"
  );
  assert.equal(ambiguous.clarificationRequired, true);
});

test("intent API handles supported, combined, follow-up, and ambiguous requests", async () => {
  const cases = [
    {
      prompt: "Show failed payments of customer C101.",
      intents: ["PAYMENT_FAILURE"],
      customerCode: "C101",
      clarificationRequired: false,
    },
    {
      prompt: "Check the payment issue for C101 whenever you have time",
      intents: ["PAYMENT_FAILURE"],
      customerCode: "C101",
      clarificationRequired: false,
      urgency: "low",
    },
    {
      prompt: "C104 ke liye pending refund dikhao",
      intents: ["REFUND_PENDING"],
      customerCode: "C104",
      clarificationRequired: false,
    },
    {
      prompt: "C102 received a damaged product",
      intents: ["DAMAGED_PRODUCT"],
      customerCode: "C102",
      clarificationRequired: false,
    },
    {
      prompt: "C102 ka product toot gaya",
      intents: ["DAMAGED_PRODUCT"],
      customerCode: "C102",
      clarificationRequired: false,
    },
    {
      prompt: "Show the delayed delivery for customer C103",
      intents: ["DELIVERY_DELAY"],
      customerCode: "C103",
      clarificationRequired: false,
    },
    {
      prompt: "C103 ka parcel abhi tak nahi aaya",
      intents: ["DELIVERY_DELAY"],
      customerCode: "C103",
      clarificationRequired: false,
    },
    {
      prompt: "C101 ka payment fail ho gaya hai.",
      intents: ["PAYMENT_FAILURE"],
      customerCode: "C101",
      clarificationRequired: false,
    },
    {
      prompt: "C104 ka refund status dikhao.",
      intents: [],
      customerCode: "C104",
      clarificationRequired: false,
    },
    {
      prompt: "C103 ka order late kyu hai?",
      intents: ["DELIVERY_DELAY"],
      customerCode: "C103",
      clarificationRequired: false,
    },
    {
      prompt: "C106 ka payment aur refund dono dikhao.",
      intents: [],
      customerCode: "C106",
      clarificationRequired: false,
    },
    {
      prompt: "Show urgent unresolved tickets",
      intents: ["URGENT_TICKETS"],
      customerCode: null,
      clarificationRequired: false,
      urgency: "high",
    },
    {
      prompt: "C106 ka payment fail hua aur refund pending hai",
      intents: ["PAYMENT_FAILURE", "REFUND_PENDING"],
      customerCode: "C106",
      clarificationRequired: false,
    },
    {
      prompt: "Ab refund status batao",
      currentCustomerCode: "C101",
      intents: [],
      customerCode: "C101",
      clarificationRequired: false,
    },
    {
      prompt: "Complaint of customer C103",
      intents: [],
      customerCode: "C103",
      clarificationRequired: false,
    },
    {
      prompt: "Show all orders of C103",
      intents: [],
      customerCode: "C103",
      clarificationRequired: false,
    },
    {
      prompt: "Show pending payment of C103",
      intents: [],
      customerCode: "C103",
      clarificationRequired: false,
    },
    {
      prompt: "Show customer details of C999",
      intents: [],
      customerCode: null,
      clarificationRequired: true,
    },
    {
      prompt: "Show pending refunds",
      intents: ["REFUND_PENDING"],
      customerCode: null,
      clarificationRequired: true,
    },
    {
      prompt: "Can you take care of this?",
      intents: [],
      customerCode: null,
      clarificationRequired: true,
    },
    {
      prompt: "Investigate the failed payment for C999",
      intents: ["PAYMENT_FAILURE"],
      customerCode: null,
      clarificationRequired: true,
    },
    {
      prompt: "Review payment failure for C101 and refund for C102",
      intents: ["PAYMENT_FAILURE"],
      customerCode: null,
      clarificationRequired: true,
    },
  ];

  for (const example of cases) {
    const response = await requestJson("/api/intent/detect", "POST", {
      prompt: example.prompt,
      currentCustomerCode: example.currentCustomerCode,
    });
    assert.equal(response.status, 200, example.prompt);

    const result = await response.json();
    assert.deepEqual(result.intents, example.intents, example.prompt);
    assert.equal(result.customerCode, example.customerCode, example.prompt);
    assert.equal(
      result.clarificationRequired,
      example.clarificationRequired,
      example.prompt
    );
    assert.deepEqual(
      Object.keys(result).sort(),
      [
        "intents",
        "customerCode",
        "requirements",
        "urgency",
        "clarificationRequired",
        "clarificationQuestion",
        "detectionMode",
      ].sort()
    );
    assert.equal(result.detectionMode, "keyword");
    assert.equal(result.requirements.customerCode, result.customerCode);
    assert.ok(["low", "normal", "high"].includes(result.urgency));
    if (example.urgency) assert.equal(result.urgency, example.urgency);
    assert.equal(
      typeof result.clarificationQuestion === "string",
      result.clarificationRequired,
      example.prompt
    );
  }
});

test("intent endpoint requires authentication and validates input and Gemini output", async () => {
  const unauthenticatedCookies = new Map(cookies);
  unauthenticatedCookies.delete("supportmorph_token");
  const unauthorized = await requestJson(
    "/api/intent/detect",
    "POST",
    { prompt: "Show urgent tickets" },
    unauthenticatedCookies
  );
  assert.equal(unauthorized.status, 401);
  const unauthorizedWorkspace = await requestJson(
    "/api/workspace/generate",
    "POST",
    { prompt: "Show urgent tickets" },
    unauthenticatedCookies
  );
  assert.equal(unauthorizedWorkspace.status, 401);

  const invalidPrompt = await requestJson("/api/intent/detect", "POST", {
    prompt: "   ",
  });
  assert.equal(invalidPrompt.status, 400);
  const missingCustomerWorkspace = await requestJson(
    "/api/workspace/generate",
    "POST",
    { prompt: "Investigate failed payment of customer C999" }
  );
  assert.equal(missingCustomerWorkspace.status, 200);
  const clarificationWorkspace = await missingCustomerWorkspace.json();
  assert.equal(clarificationWorkspace.clarificationRequired, true);
  assert.deepEqual(clarificationWorkspace.components, []);

  const unknownField = await requestJson("/api/intent/detect", "POST", {
    prompt: "Show urgent tickets",
    businessRecords: ["not allowed"],
  });
  assert.equal(unknownField.status, 400);

  const invalidContext = await requestJson("/api/intent/detect", "POST", {
    prompt: "Show urgent tickets",
    currentCustomerCode: "customer-101",
  });
  assert.equal(invalidContext.status, 400);
  const invalidWorkspaceContext = await requestJson("/api/workspace/generate", "POST", {
    prompt: "Also show order details",
    currentIntents: ["UNSUPPORTED_INTENT"],
  });
  assert.equal(invalidWorkspaceContext.status, 400);

  assert.throws(
    () =>
      validateGeminiOutput(
        {
          intents: ["UNKNOWN_INTENT"],
          customerCode: null,
          urgency: "normal",
          clarificationRequired: false,
          clarificationQuestion: null,
        },
        null
      ),
    { code: "INVALID_GEMINI_OUTPUT" }
  );
});

test("preferences and feedback are private, bounded, and persist across login", async () => {
  const unauthenticatedCookies = new Map(cookies);
  unauthenticatedCookies.delete("supportmorph_token");
  assert.equal((await request("/api/preferences", {}, unauthenticatedCookies)).status, 401);
  assert.equal(
    (
      await requestJson(
        "/api/preferences",
        "PATCH",
        { action: "pin", componentId: "PaymentHistory" },
        unauthenticatedCookies
      )
    ).status,
    401
  );
  assert.equal(
    (
      await requestJson(
        "/api/feedback",
        "POST",
        { helpful: true },
        unauthenticatedCookies
      )
    ).status,
    401
  );

  const initialResponse = await request("/api/preferences");
  assert.equal(initialResponse.status, 200);
  const initialPreferences = (await initialResponse.json()).preferences;
  assert.deepEqual(initialPreferences.pinnedComponents, []);
  assert.deepEqual(initialPreferences.hiddenComponents, []);
  assert.ok(
    Object.values(initialPreferences.componentScores).every((score) => score === 50)
  );

  const unknownComponent = await requestJson("/api/preferences", "PATCH", {
    action: "hide",
    componentId: "UnknownPanel",
  });
  assert.equal(unknownComponent.status, 400);
  const hideRecommended = await requestJson("/api/preferences", "PATCH", {
    action: "hide",
    componentId: "TicketQueue",
  });
  assert.equal(hideRecommended.status, 200);
  assert.ok(
    (await hideRecommended.json()).preferences.hiddenComponents.includes("TicketQueue")
  );

  const pinResponse = await requestJson("/api/preferences", "PATCH", {
    action: "pin",
    componentId: "PaymentHistory",
  });
  assert.equal(pinResponse.status, 200);
  const pinnedPreferences = (await pinResponse.json()).preferences;
  assert.ok(pinnedPreferences.pinnedComponents.includes("PaymentHistory"));

  const hideResponse = await requestJson("/api/preferences", "PATCH", {
    action: "hide",
    componentId: "RefundStatus",
  });
  assert.ok((await hideResponse.json()).preferences.hiddenComponents.includes("RefundStatus"));
  const showResponse = await requestJson("/api/preferences", "PATCH", {
    action: "show",
    componentId: "RefundStatus",
  });
  assert.ok(!(await showResponse.json()).preferences.hiddenComponents.includes("RefundStatus"));

  const workspaceFeedback = await requestJson("/api/feedback", "POST", {
    helpful: false,
  });
  assert.equal(workspaceFeedback.status, 200);
  const workspaceFeedbackPreferences = (await workspaceFeedback.json()).preferences;
  assert.equal(workspaceFeedbackPreferences.workspaceFeedback, false);
  assert.ok(
    Object.values(workspaceFeedbackPreferences.componentScores).every((score) => score === 50)
  );

  const baselineWorkspaceResponse = await requestJson("/api/workspace/generate", "POST", {
    prompt: "Show failed payments of customer C101",
  });
  const baselineWorkspace = await baselineWorkspaceResponse.json();
  const baselineOrderPriority = baselineWorkspace.components.find(
    ({ componentId }) => componentId === "OrderDetails"
  ).priority;

  const componentFeedback = await requestJson("/api/feedback", "POST", {
    helpful: true,
    componentId: "OrderDetails",
  });
  assert.equal(
    (await componentFeedback.json()).componentFeedback.score,
    60
  );
  const adaptedWorkspaceResponse = await requestJson("/api/workspace/generate", "POST", {
    prompt: "Show failed payments of customer C101",
  });
  const adaptedWorkspace = await adaptedWorkspaceResponse.json();
  assert.ok(
    adaptedWorkspace.components.find(
      ({ componentId }) => componentId === "OrderDetails"
    ).priority > baselineOrderPriority
  );

  for (let index = 0; index < 6; index += 1) {
    await requestJson("/api/feedback", "POST", {
      helpful: false,
      componentId: "OrderDetails",
    });
  }
  const boundedResponse = await request("/api/preferences");
  const boundedPreferences = (await boundedResponse.json()).preferences;
  assert.equal(boundedPreferences.componentScores.OrderDetails, 0);
  assert.equal(boundedPreferences.workspaceFeedback, false);

  const logoutResponse = await requestJson("/api/auth/logout", "POST", {});
  assert.equal(logoutResponse.status, 200);
  const loginResponse = await requestJson("/api/auth/login", "POST", {
    email: currentUserEmail,
    password: "intent-test-password",
  });
  assert.equal(loginResponse.status, 200);

  const persistedResponse = await request("/api/preferences");
  const persistedPreferences = (await persistedResponse.json()).preferences;
  assert.ok(persistedPreferences.pinnedComponents.includes("PaymentHistory"));
  assert.equal(persistedPreferences.componentScores.OrderDetails, 0);
  assert.equal(persistedPreferences.workspaceFeedback, false);

  const resetResponse = await requestJson("/api/preferences", "PATCH", {
    action: "reset",
  });
  assert.equal(resetResponse.status, 200);
  const resetPreferences = (await resetResponse.json()).preferences;
  assert.deepEqual(resetPreferences.pinnedComponents, []);
  assert.deepEqual(resetPreferences.hiddenComponents, []);
  assert.equal(resetPreferences.workspaceFeedback, null);
  assert.ok(Object.values(resetPreferences.componentScores).every((score) => score === 50));

  const legacyUserId = new mongoose.Types.ObjectId();
  await Preference.collection.insertOne({
    userId: legacyUserId,
    pinnedComponents: [],
    hiddenComponents: [],
    componentScores: { PaymentHistory: -10, OrderDetails: 10 },
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const migratedPreference = await Preference.findOne({ userId: legacyUserId });
  assert.equal(migratedPreference.componentScores.get("PaymentHistory"), 0);
  assert.equal(migratedPreference.componentScores.get("OrderDetails"), 100);
});

test("workspace API generates adaptive components and uses only the signed-in agent's preferences", async () => {
  const paymentResponse = await requestJson("/api/workspace/generate", "POST", {
    prompt: "Show failed payments of customer C101",
  });
  assert.equal(paymentResponse.status, 200);
  const paymentWorkspace = await paymentResponse.json();
  const paymentIds = paymentWorkspace.components.map(
    ({ componentId }) => componentId
  );
  assert.equal(paymentWorkspace.customerCode, "C101");
  assert.ok(paymentIds.includes("PaymentHistory"));
  assert.ok(paymentIds.includes("OrderDetails"));
  assert.ok(paymentIds.includes("TicketQueue"));
  assert.equal(new Set(paymentIds).size, paymentIds.length);
  assert.equal(paymentWorkspace.components[0].componentId, "PaymentHistory");

  const combinedResponse = await requestJson("/api/workspace/generate", "POST", {
    prompt: "C106 ka payment fail hua aur refund pending hai",
  });
  assert.equal(combinedResponse.status, 200);
  const combinedWorkspace = await combinedResponse.json();
  const combinedIds = combinedWorkspace.components.map(
    ({ componentId }) => componentId
  );
  assert.ok(combinedIds.includes("PaymentHistory"));
  assert.ok(combinedIds.includes("RefundStatus"));
  assert.deepEqual(
    combinedWorkspace.components.find(
      ({ componentId }) => componentId === "PaymentHistory"
    ).filters,
    { paymentStatus: "failed" }
  );
  assert.deepEqual(
    combinedWorkspace.components.find(
      ({ componentId }) => componentId === "RefundStatus"
    ).filters,
    { refundStatus: "pending" }
  );

  const orderDetailsFollowup = await requestJson("/api/workspace/generate", "POST", {
    prompt: "Also show order details",
    currentCustomerCode: "C106",
    currentIntents: combinedWorkspace.intents,
  });
  assert.equal(orderDetailsFollowup.status, 200);
  const orderDetailsWorkspace = await orderDetailsFollowup.json();
  assert.equal(orderDetailsWorkspace.customerCode, "C106");
  assert.deepEqual(orderDetailsWorkspace.intents, combinedWorkspace.intents);
  assert.equal(orderDetailsWorkspace.clarificationRequired, false);
  assert.ok(
    orderDetailsWorkspace.components.some(
      ({ componentId }) => componentId === "OrderDetails"
    )
  );

  const followupResponse = await requestJson("/api/workspace/generate", "POST", {
    prompt: "Also show refund status",
    currentCustomerCode: "C101",
  });
  const followupWorkspace = await followupResponse.json();
  assert.equal(followupWorkspace.customerCode, "C101");
  assert.ok(
    followupWorkspace.components.some(
      ({ componentId }) => componentId === "RefundStatus"
    )
  );

  await Preference.create({
    userId: new mongoose.Types.ObjectId(),
    hiddenComponents: ["PaymentHistory"],
  });
  const privatePreferenceResponse = await requestJson(
    "/api/workspace/generate",
    "POST",
    { prompt: "Show failed payments of customer C101" }
  );
  const privatePreferenceWorkspace = await privatePreferenceResponse.json();
  assert.ok(
    privatePreferenceWorkspace.components.some(
      ({ componentId }) => componentId === "PaymentHistory"
    )
  );

  const pinPreferenceResponse = await requestJson("/api/preferences", "PATCH", {
    action: "pin",
    componentId: "PaymentHistory",
  });
  assert.equal(pinPreferenceResponse.status, 200);
  const pinnedResponse = await requestJson("/api/workspace/generate", "POST", {
    prompt: "Show failed payments of customer C101",
  });
  const pinnedWorkspace = await pinnedResponse.json();
  assert.ok(
    pinnedWorkspace.components.find(
      ({ componentId }) => componentId === "PaymentHistory"
    ).priority >
      paymentWorkspace.components.find(
        ({ componentId }) => componentId === "PaymentHistory"
      ).priority
  );
});
