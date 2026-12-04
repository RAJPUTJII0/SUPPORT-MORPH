const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "phase-two-test-secret-with-at-least-thirty-two-characters";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.NODE_ENV = "test";
process.env.GEMINI_API_KEY = "";

const app = require("../src/app");
const Customer = require("../src/models/customer.model");
const Order = require("../src/models/order.model");
const Payment = require("../src/models/payment.model");
const Preference = require("../src/models/preference.model");
const Ticket = require("../src/models/ticket.model");
const { seedDatabase } = require("../scripts/seed");

const mongoUri = `mongodb://127.0.0.1:27017/supportmorph_phase2_api_test_${process.pid}`;
const cookies = new Map();
let server;
let baseUrl;
let csrfToken;
let currentUser;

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
  await seedDatabase();
  await seedDatabase();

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

test("seed data is idempotent and all support APIs validate and serve records", async () => {
  assert.equal(await Customer.countDocuments(), 10);
  assert.equal(await Order.countDocuments(), 15);
  assert.equal(await Payment.countDocuments(), 15);
  assert.equal(await Ticket.countDocuments(), 15);

  const c101 = await Customer.findOne({ customerCode: "C101" });
  await assert.rejects(
    new Order({
      orderCode: "ORD-INVALID",
      customerId: c101._id,
      items: [{ productName: "Sample item", quantity: 1, price: 100 }],
      totalAmount: 99,
      expectedDeliveryDate: new Date("2026-12-10T12:00:00.000Z"),
    }).validate(),
    { name: "ValidationError" }
  );
  await assert.rejects(
    new Preference({
      userId: new mongoose.Types.ObjectId(),
      pinnedComponents: ["UnknownComponent"],
    }).validate(),
    { name: "ValidationError" }
  );

  const [allOrders, allPayments, allTickets] = await Promise.all([
    Order.find().populate("customerId"),
    Payment.find().populate("customerId").populate("orderId"),
    Ticket.find().populate("customerId").populate("orderId"),
  ]);
  assert.ok(allOrders.every((order) => order.customerId));
  assert.ok(allPayments.every((payment) => payment.customerId && payment.orderId));
  assert.ok(allTickets.every((ticket) => ticket.customerId && ticket.orderId));

  const unauthorizedPaths = [
    "/api/customers",
    "/api/customers/C101",
    "/api/customers/C101/orders",
    "/api/customers/C101/payments",
    "/api/customers/C101/tickets",
    "/api/tickets",
    "/api/dashboard/stats",
  ];
  for (const path of unauthorizedPaths) {
    const response = await request(path, {}, new Map());
    assert.equal(response.status, 401, `${path} must require authentication`);
  }

  const csrfResponse = await request("/api/auth/csrf");
  csrfToken = (await csrfResponse.json()).csrfToken;
  const registration = await requestJson("/api/auth/register", "POST", {
    name: "Support Agent",
    email: `phase2-${process.pid}@example.test`,
    password: "phase-two-test-password",
  });
  assert.equal(registration.status, 201);
  currentUser = (await registration.json()).user;

  const customerSearch = await request("/api/customers?search=mehta");
  assert.equal(customerSearch.status, 200);
  assert.equal((await customerSearch.json()).customers[0].customerCode, "C101");

  const customerResponse = await request("/api/customers/C101");
  assert.equal(customerResponse.status, 200);
  assert.equal((await customerResponse.json()).customer.name, "Aarav Mehta");
  assert.equal((await request("/api/customers/not-a-code")).status, 400);
  assert.equal((await request("/api/customers/C999")).status, 404);
  assert.equal((await request("/api/customers?search=" + "x".repeat(101))).status, 400);

  const c101Orders = await request("/api/customers/C101/orders");
  assert.equal(c101Orders.status, 200);
  const orders = (await c101Orders.json()).orders;
  assert.ok(orders.length > 0);
  assert.ok(orders.every((order) => Number.isInteger(order.totalAmount)));

  const c101Payments = await request("/api/customers/C101/payments");
  assert.equal(c101Payments.status, 200);
  const failedPayment = (await c101Payments.json()).payments.find(
    (payment) => payment.paymentStatus === "failed"
  );
  assert.equal(failedPayment.amountDeducted, true);

  const c104Payments = await request("/api/customers/C104/payments");
  assert.ok(
    (await c104Payments.json()).payments.some((payment) => payment.refundStatus === "pending")
  );

  const c106Payments = await request("/api/customers/C106/payments");
  const c106PaymentRecords = (await c106Payments.json()).payments;
  assert.ok(c106PaymentRecords.some((payment) => payment.paymentStatus === "failed"));
  assert.ok(c106PaymentRecords.some((payment) => payment.refundStatus === "pending"));

  const c102Tickets = await request("/api/customers/C102/tickets");
  assert.ok((await c102Tickets.json()).tickets.some((ticket) => ticket.category === "product"));
  const c103Tickets = await request("/api/customers/C103/tickets");
  assert.ok((await c103Tickets.json()).tickets.some((ticket) => ticket.category === "delivery"));
  const c105Tickets = await request("/api/customers/C105/tickets");
  assert.ok(
    (await c105Tickets.json()).tickets.some(
      (ticket) => ticket.priority === "urgent" && ticket.status === "open"
    )
  );

  const urgentQueue = await request("/api/tickets?priority=urgent&status=open");
  assert.equal(urgentQueue.status, 200);
  assert.equal((await urgentQueue.json()).tickets.length, 2);
  assert.equal((await request("/api/tickets?priority=unknown")).status, 400);

  const csrfOnlyCookies = new Map(cookies);
  csrfOnlyCookies.delete("supportmorph_token");
  const unauthenticatedCreate = await requestJson(
    "/api/tickets",
    "POST",
    {
      customerCode: "C101",
      subject: "Example subject",
      description: "An example ticket description.",
      category: "general",
      priority: "low",
    },
    csrfOnlyCookies
  );
  assert.equal(unauthenticatedCreate.status, 401);
  const seededTicket = await Ticket.findOne({ ticketCode: "TKT-101" });
  const unauthenticatedUpdate = await requestJson(
    `/api/tickets/${seededTicket._id}`,
    "PATCH",
    { status: "in_progress" },
    csrfOnlyCookies
  );
  assert.equal(unauthenticatedUpdate.status, 401);
  assert.notEqual(currentUser.id, "");

  const missingCustomer = await requestJson("/api/tickets", "POST", {
    customerCode: "C999",
    subject: "Unknown customer",
    description: "This customer does not exist.",
    category: "general",
    priority: "low",
  });
  assert.equal(missingCustomer.status, 404);

  const mismatchedOrder = await requestJson("/api/tickets", "POST", {
    customerCode: "C102",
    orderCode: "ORD-101",
    subject: "Mismatched order",
    description: "The order belongs to a different customer.",
    category: "product",
    priority: "medium",
  });
  assert.equal(mismatchedOrder.status, 400);

  const createdResponse = await requestJson("/api/tickets", "POST", {
    customerCode: "C101",
    orderCode: "ORD-101",
    subject: "New support request",
    description: "Please investigate the payment issue.",
    category: "payment",
    priority: "high",
  });
  assert.equal(createdResponse.status, 201);
  const createdTicket = (await createdResponse.json()).ticket;
  assert.equal(createdTicket.assignedAgent._id, currentUser.id);
  assert.equal(createdTicket.orderId.orderCode, "ORD-101");

  const invalidTransition = await requestJson(
    `/api/tickets/${createdTicket._id}`,
    "PATCH",
    { status: "resolved" }
  );
  assert.equal(invalidTransition.status, 400);

  const startedTicket = await requestJson(
    `/api/tickets/${createdTicket._id}`,
    "PATCH",
    { status: "in_progress", resolutionNotes: "Reviewing payment details." }
  );
  assert.equal(startedTicket.status, 200);
  const resolvedTicket = await requestJson(
    `/api/tickets/${createdTicket._id}`,
    "PATCH",
    { status: "resolved", resolutionNotes: "Payment issue reviewed." }
  );
  assert.equal(resolvedTicket.status, 200);
  assert.equal((await resolvedTicket.json()).ticket.status, "resolved");

  const invalidReopen = await requestJson(
    `/api/tickets/${createdTicket._id}`,
    "PATCH",
    { status: "open" }
  );
  assert.equal(invalidReopen.status, 400);
  assert.equal((await requestJson("/api/tickets/not-an-id", "PATCH", { status: "open" })).status, 400);
  assert.equal(
    (await requestJson(`/api/tickets/${createdTicket._id}`, "PATCH", { ticketCode: "FORGED" })).status,
    400
  );

  const nonexistentAgent = new mongoose.Types.ObjectId().toString();
  const invalidAgentReference = await requestJson(
    `/api/tickets/${createdTicket._id}`,
    "PATCH",
    { assignedAgent: nonexistentAgent }
  );
  assert.equal(invalidAgentReference.status, 400);

  const statsResponse = await request("/api/dashboard/stats");
  assert.equal(statsResponse.status, 200);
  assert.deepEqual((await statsResponse.json()).stats, {
    customers: 10,
    orders: 15,
    payments: 15,
    tickets: 16,
    openTickets: 9,
    urgentTickets: 2,
    failedPayments: 2,
    pendingRefunds: 3,
  });
});

test("seeded demo prompts generate expected workspaces and retain follow-up context", async () => {
  const scenarios = [
    {
      prompt: "Investigate failed payment of customer C101",
      customerCode: "C101",
      intent: "PAYMENT_FAILURE",
      components: ["CustomerProfile", "PaymentHistory", "OrderDetails"],
    },
    {
      prompt: "Customer C102 received a damaged product",
      customerCode: "C102",
      intent: "DAMAGED_PRODUCT",
      components: ["CustomerProfile", "ComplaintHistory", "OrderDetails"],
    },
    {
      prompt: "Why is customer C103's order delayed?",
      customerCode: "C103",
      intent: "DELIVERY_DELAY",
      components: ["DeliveryTracker", "OrderDetails"],
    },
    {
      prompt: "Show pending refund of customer C104",
      customerCode: "C104",
      intent: "REFUND_PENDING",
      components: ["RefundStatus", "PaymentHistory"],
    },
    {
      prompt: "Show urgent unresolved complaints",
      customerCode: null,
      intent: "URGENT_TICKETS",
      components: ["TicketQueue"],
    },
    {
      prompt: "Show failed payments and pending refunds of customer C106",
      customerCode: "C106",
      intents: ["PAYMENT_FAILURE", "REFUND_PENDING"],
      components: ["PaymentHistory", "RefundStatus"],
    },
  ];

  let latestWorkspace;
  for (const scenario of scenarios) {
    const response = await requestJson("/api/workspace/generate", "POST", {
      prompt: scenario.prompt,
    });
    assert.equal(response.status, 200, scenario.prompt);
    latestWorkspace = await response.json();
    assert.equal(latestWorkspace.customerCode, scenario.customerCode);
    assert.equal(latestWorkspace.clarificationRequired, false);
    if (scenario.intents) {
      assert.deepEqual(latestWorkspace.intents, scenario.intents);
    } else {
      assert.deepEqual(latestWorkspace.intents, [scenario.intent]);
    }

    const componentIds = latestWorkspace.components.map(
      ({ componentId }) => componentId
    );
    for (const componentId of scenario.components) {
      assert.ok(componentIds.includes(componentId), `${scenario.prompt}: ${componentId}`);
    }
    assert.equal(new Set(componentIds).size, componentIds.length);
  }

  const orderDetailsFollowup = await requestJson("/api/workspace/generate", "POST", {
    prompt: "Also show order details",
    currentCustomerCode: latestWorkspace.customerCode,
    currentIntents: latestWorkspace.intents,
  });
  assert.equal(orderDetailsFollowup.status, 200);
  const followupWorkspace = await orderDetailsFollowup.json();
  assert.equal(followupWorkspace.customerCode, "C106");
  assert.deepEqual(followupWorkspace.intents, ["PAYMENT_FAILURE", "REFUND_PENDING"]);
  assert.ok(
    followupWorkspace.components.some(
      ({ componentId }) => componentId === "OrderDetails"
    )
  );

  const hinglishScenarios = [
    ["C101 ka payment fail ho gaya hai.", "C101", "PAYMENT_FAILURE", "PaymentHistory"],
    ["C104 ka refund status dikhao.", "C104", null, "RefundStatus"],
    ["C103 ka order late kyu hai?", "C103", "DELIVERY_DELAY", "DeliveryTracker"],
    ["C106 ka payment aur refund dono dikhao.", "C106", null, "PaymentHistory"],
  ];
  for (const [prompt, customerCode, intent, componentId] of hinglishScenarios) {
    const response = await requestJson("/api/workspace/generate", "POST", { prompt });
    assert.equal(response.status, 200, prompt);
    const workspace = await response.json();
    assert.equal(workspace.customerCode, customerCode, prompt);
    assert.deepEqual(workspace.intents, intent ? [intent] : [], prompt);
    assert.ok(
      workspace.components.some((component) => component.componentId === componentId),
      prompt
    );
  }
});

test("composable requirements generate data-backed layouts for the regression query matrix", async () => {
  const cases = [
    ["Complaint of customer C103", ["ComplaintHistory"]],
    ["Show all orders of C103", ["OrderDetails"]],
    ["Payment history of C103", ["PaymentHistory"]],
    ["Show pending payment of C103", ["PaymentHistory"]],
    ["Customer details of C103", ["CustomerProfile"]],
    ["Show delivery status of C103", ["DeliveryTracker"]],
    ["Show unresolved complaints of C103", ["ComplaintHistory"]],
    ["Show complete customer overview of C106", [
      "CustomerProfile",
      "OrderDetails",
      "PaymentHistory",
      "RefundStatus",
      "DeliveryTracker",
      "ComplaintHistory",
      "TicketQueue",
      "ResolutionPanel",
    ]],
    ["Show complaints and payments of C103", ["ComplaintHistory", "PaymentHistory"]],
    ["Show payment history and delivery status of C103", [
      "PaymentHistory",
      "DeliveryTracker",
    ]],
    ["Show orders, complaints, and refunds of C106", [
      "OrderDetails",
      "ComplaintHistory",
      "RefundStatus",
    ]],
    ["Only show payment history of C103", ["PaymentHistory"]],
    ["Only show complaints of C103", ["ComplaintHistory"]],
    ["Show payments of C103 without customer profile", ["PaymentHistory"]],
    ["C103 ki complaints dikhao", ["ComplaintHistory"]],
    ["C101 ka paisa kat gaya lekin payment fail ho gaya", ["PaymentHistory"]],
    ["Failed payment for C103", ["PaymentHistory"]],
    ["Show all urgent support tickets", ["TicketQueue"]],
  ];

  const workspaces = new Map();
  for (const [prompt, expectedComponents] of cases) {
    const response = await requestJson("/api/workspace/generate", "POST", { prompt });
    assert.equal(response.status, 200, prompt);
    const workspace = await response.json();
    assert.equal(workspace.clarificationRequired, false, prompt);
    const ids = workspace.components.map(({ componentId }) => componentId);
    assert.equal(new Set(ids).size, ids.length, prompt);
    for (const componentId of expectedComponents) {
      assert.ok(ids.includes(componentId), `${prompt} should render ${componentId}`);
    }
    workspaces.set(prompt, workspace);
  }

  const allOrders = workspaces.get("Show all orders of C103");
  assert.equal(
    allOrders.components.find(({ componentId }) => componentId === "OrderDetails")
      .filters.orderHistory,
    true
  );
  assert.equal(
    (await request("/api/customers/C103/orders")).status,
    200
  );
  const c103Orders = await (await request("/api/customers/C103/orders")).json();
  assert.equal(c103Orders.orders.length, 2);

  const pendingPayment = workspaces.get("Show pending payment of C103");
  assert.equal(
    pendingPayment.components.find(({ componentId }) => componentId === "PaymentHistory")
      .filters.paymentStatus,
    "pending"
  );
  const c103PaymentsResponse = await request("/api/customers/C103/payments");
  const c103Payments = (await c103PaymentsResponse.json()).payments;
  assert.ok(c103Payments.some(({ paymentStatus }) => paymentStatus === "pending"));
  assert.ok(c103Payments.some(({ paymentStatus }) => paymentStatus === "successful"));
  assert.ok(!c103Payments.some(({ paymentStatus }) => paymentStatus === "failed"));
  const failedPayment = workspaces.get("Failed payment for C103");
  assert.equal(
    failedPayment.components.find(({ componentId }) => componentId === "PaymentHistory")
      .filters.paymentStatus,
    "failed"
  );

  const c103ComplaintResponse = await request("/api/customers/C103/tickets");
  const c103Complaints = (await c103ComplaintResponse.json()).tickets.filter(
    ({ category }) => ["product", "delivery"].includes(category)
  );
  assert.deepEqual(
    c103Complaints.map(({ ticketCode }) => ticketCode).sort(),
    ["TKT-105", "TKT-106"]
  );
  assert.equal(
    workspaces
      .get("Show unresolved complaints of C103")
      .components.find(({ componentId }) => componentId === "ComplaintHistory")
      .filters.ticketStatus,
    "unresolved"
  );

  const onlyPayment = workspaces.get("Only show payment history of C103");
  assert.deepEqual(
    onlyPayment.components.map(({ componentId }) => componentId),
    ["PaymentHistory"]
  );
  const onlyComplaints = workspaces.get("Only show complaints of C103");
  assert.deepEqual(
    onlyComplaints.components.map(({ componentId }) => componentId),
    ["ComplaintHistory"]
  );
  const withoutProfile = workspaces.get(
    "Show payments of C103 without customer profile"
  );
  assert.ok(
    !withoutProfile.components.some(
      ({ componentId }) => componentId === "CustomerProfile"
    )
  );

  const basePriority = workspaces.get("Show complaints and payments of C103");
  const complaintsFirst = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show complaints and payments of C103, prioritize complaints",
    })
  ).json();
  const paymentsFirst = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show complaints and payments of C103, prioritize payments",
    })
  ).json();
  assert.equal(complaintsFirst.components[0].componentId, "ComplaintHistory");
  assert.equal(paymentsFirst.components[0].componentId, "PaymentHistory");
  assert.ok(
    complaintsFirst.components.find(({ componentId }) => componentId === "ComplaintHistory")
      .gridSpan >
      basePriority.components.find(({ componentId }) => componentId === "ComplaintHistory")
        .gridSpan
  );
  assert.ok(
    paymentsFirst.components.find(({ componentId }) => componentId === "PaymentHistory")
      .gridSpan >
      basePriority.components.find(({ componentId }) => componentId === "PaymentHistory")
        .gridSpan
  );

  const missingCustomer = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show customer details of C999",
    })
  ).json();
  assert.equal(missingCustomer.clarificationRequired, true);
  assert.match(missingCustomer.clarificationQuestion, /C999.*not found/i);
  assert.deepEqual(missingCustomer.components, []);

  const unsupported = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show the weather in Singapore",
    })
  ).json();
  assert.equal(unsupported.clarificationRequired, true);
  assert.deepEqual(unsupported.components, []);
  assert.equal(
    (
      await requestJson("/api/workspace/generate", "POST", {
        prompt: "",
      })
    ).status,
    400
  );
});

test("workspace follow-ups add, scope, switch customers, replace filters, and remove panels", async () => {
  const initial = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show failed payment for C101",
    })
  ).json();
  const addedRefund = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Also show refund status",
      currentCustomerCode: initial.customerCode,
      currentIntents: initial.intents,
      currentRequirements: initial.requirements,
    })
  ).json();
  assert.deepEqual(addedRefund.intents, ["PAYMENT_FAILURE"]);
  assert.equal(addedRefund.customerCode, "C101");
  assert.ok(
    addedRefund.components.some(({ componentId }) => componentId === "PaymentHistory")
  );
  assert.ok(
    addedRefund.components.some(({ componentId }) => componentId === "RefundStatus")
  );
  assert.equal(
    addedRefund.components.find(({ componentId }) => componentId === "PaymentHistory")
      .filters.paymentStatus,
    "failed"
  );

  const scoped = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Only show payment history",
      currentCustomerCode: addedRefund.customerCode,
      currentIntents: addedRefund.intents,
      currentRequirements: addedRefund.requirements,
    })
  ).json();
  assert.deepEqual(
    scoped.components.map(({ componentId }) => componentId),
    ["PaymentHistory"]
  );
  assert.equal(
    scoped.components[0].filters.paymentStatus,
    "failed"
  );

  const switched = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "What about customer C103?",
      currentCustomerCode: scoped.customerCode,
      currentIntents: scoped.intents,
      currentRequirements: scoped.requirements,
    })
  ).json();
  assert.equal(switched.customerCode, "C103");
  assert.deepEqual(switched.intents, ["PAYMENT_FAILURE"]);
  assert.equal(
    switched.components.find(({ componentId }) => componentId === "PaymentHistory")
      .filters.paymentStatus,
    "failed"
  );

  const replacement = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show all orders of C103",
      currentCustomerCode: switched.customerCode,
      currentIntents: switched.intents,
      currentRequirements: switched.requirements,
    })
  ).json();
  assert.deepEqual(replacement.intents, []);
  assert.ok(
    replacement.components.some(({ componentId }) => componentId === "OrderDetails")
  );
  assert.ok(
    !replacement.components.some(({ componentId }) => componentId === "PaymentHistory")
  );

  const removal = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Without payment history",
      currentCustomerCode: initial.customerCode,
      currentIntents: initial.intents,
      currentRequirements: initial.requirements,
    })
  ).json();
  assert.ok(
    !removal.components.some(({ componentId }) => componentId === "PaymentHistory")
  );
  assert.ok(removal.components.some(({ componentId }) => componentId === "OrderDetails"));

  const changedFilter = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show successful payments of C103",
      currentCustomerCode: switched.customerCode,
      currentIntents: switched.intents,
      currentRequirements: switched.requirements,
    })
  ).json();
  assert.deepEqual(changedFilter.intents, []);
  assert.equal(
    changedFilter.components.find(({ componentId }) => componentId === "PaymentHistory")
      .filters.paymentStatus,
    "successful"
  );

  const combined = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show complaints and payments of C103",
    })
  ).json();
  const complaintsFirst = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Prioritize complaints",
      currentCustomerCode: combined.customerCode,
      currentIntents: combined.intents,
      currentRequirements: combined.requirements,
    })
  ).json();
  assert.equal(complaintsFirst.customerCode, "C103");
  assert.deepEqual(
    complaintsFirst.components.map(({ componentId }) => componentId),
    ["ComplaintHistory", "PaymentHistory"]
  );
  assert.deepEqual(complaintsFirst.requirements.prioritizedComponentIds, [
    "ComplaintHistory",
  ]);
  assert.ok(
    complaintsFirst.components[0].priority >
      combined.components.find(({ componentId }) => componentId === "ComplaintHistory")
        .priority
  );

  const paymentsFirst = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Prioritize payments",
      currentCustomerCode: complaintsFirst.customerCode,
      currentIntents: complaintsFirst.intents,
      currentRequirements: complaintsFirst.requirements,
    })
  ).json();
  assert.equal(paymentsFirst.customerCode, "C103");
  assert.deepEqual(
    paymentsFirst.components.map(({ componentId }) => componentId),
    ["PaymentHistory", "ComplaintHistory"]
  );
  assert.deepEqual(paymentsFirst.requirements.prioritizedComponentIds, [
    "PaymentHistory",
  ]);

  const c104Workspace = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show pending refund for C104",
    })
  ).json();
  const globalUrgent = await (
    await requestJson("/api/workspace/generate", "POST", {
      prompt: "Show all urgent tickets",
      currentCustomerCode: c104Workspace.customerCode,
      currentIntents: c104Workspace.intents,
      currentRequirements: c104Workspace.requirements,
    })
  ).json();
  assert.equal(globalUrgent.customerCode, null);
  assert.equal(globalUrgent.requirements.customerCode, null);
  assert.ok(
    !globalUrgent.components.some(({ componentId }) =>
      ["CustomerProfile", "PaymentHistory", "RefundStatus", "OrderDetails"].includes(
        componentId
      )
    )
  );
  assert.equal(
    globalUrgent.components.find(({ componentId }) => componentId === "TicketQueue")
      .filters.customerCode,
    undefined
  );
});
