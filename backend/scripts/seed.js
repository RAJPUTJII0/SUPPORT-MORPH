const path = require("node:path");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const Customer = require("../src/models/customer.model");
const Order = require("../src/models/order.model");
const Payment = require("../src/models/payment.model");
const Ticket = require("../src/models/ticket.model");

const customers = [
  ["C101", "Aarav Mehta", "aarav.mehta@example.test", "+91 98765 01001", "14 Lake View Road, Pune, Maharashtra"],
  ["C102", "Diya Sharma", "diya.sharma@example.test", "+91 98765 01002", "28 Garden Street, Jaipur, Rajasthan"],
  ["C103", "Kabir Rao", "kabir.rao@example.test", "+91 98765 01003", "6 Sunrise Avenue, Bengaluru, Karnataka"],
  ["C104", "Anaya Iyer", "anaya.iyer@example.test", "+91 98765 01004", "42 Palm Grove, Chennai, Tamil Nadu"],
  ["C105", "Vihaan Kapoor", "vihaan.kapoor@example.test", "+91 98765 01005", "9 Hill Road, Mumbai, Maharashtra"],
  ["C106", "Ira Chatterjee", "ira.chatterjee@example.test", "+91 98765 01006", "31 River Lane, Kolkata, West Bengal"],
  ["C107", "Reyansh Nair", "reyansh.nair@example.test", "+91 98765 01007", "18 Green Park, Kochi, Kerala"],
  ["C108", "Myra Singh", "myra.singh@example.test", "+91 98765 01008", "55 Rose Garden, Chandigarh"],
  ["C109", "Arjun Patel", "arjun.patel@example.test", "+91 98765 01009", "73 Market Road, Ahmedabad, Gujarat"],
  ["C110", "Saanvi Das", "saanvi.das@example.test", "+91 98765 01010", "12 Orchard Street, Bhubaneswar, Odisha"],
].map(([customerCode, name, email, phone, address]) => ({
  customerCode,
  name,
  email,
  phone,
  address,
}));

const orderRows = [
  ["ORD-101", "C101", "Wireless headphones", 1, 7999, "pending", "processing", "2026-12-12"],
  ["ORD-102", "C101", "USB-C charger", 2, 1499, "confirmed", "shipped", "2026-12-08"],
  ["ORD-103", "C102", "Kitchen blender", 1, 6499, "delivered", "delivered", "2026-11-28"],
  ["ORD-104", "C102", "Ceramic dinner set", 1, 4299, "delivered", "delivered", "2026-11-24"],
  ["ORD-105", "C103", "Running shoes", 1, 5899, "confirmed", "delayed", "2026-12-04"],
  ["ORD-106", "C103", "Fitness watch", 1, 8999, "confirmed", "shipped", "2026-12-09"],
  ["ORD-107", "C104", "Table lamp", 1, 3599, "delivered", "delivered", "2026-11-27"],
  ["ORD-108", "C104", "Travel mug", 2, 1199, "confirmed", "shipped", "2026-12-07"],
  ["ORD-109", "C105", "Laptop backpack", 1, 4799, "confirmed", "shipped", "2026-12-06"],
  ["ORD-110", "C105", "Bluetooth speaker", 1, 5299, "pending", "processing", "2026-12-13"],
  ["ORD-111", "C106", "Computer monitor", 1, 18999, "pending", "processing", "2026-12-14"],
  ["ORD-112", "C106", "Mechanical keyboard", 1, 6999, "delivered", "delivered", "2026-11-29"],
  ["ORD-113", "C107", "Water bottle", 2, 899, "delivered", "delivered", "2026-11-22"],
  ["ORD-114", "C108", "Desk organizer", 1, 2199, "confirmed", "shipped", "2026-12-10"],
  ["ORD-115", "C109", "Reading lamp", 1, 3199, "confirmed", "processing", "2026-12-11"],
].map(([orderCode, customerCode, productName, quantity, price, orderStatus, deliveryStatus, expectedDeliveryDate]) => ({
  orderCode,
  customerCode,
  items: [{ productName, quantity, price }],
  totalAmount: quantity * price,
  orderStatus,
  deliveryStatus,
  expectedDeliveryDate: new Date(`${expectedDeliveryDate}T12:00:00.000Z`),
}));

const paymentRows = [
  ["TXN-101", "ORD-101", "failed", "upi", true, "not_initiated", 0, "Bank debit confirmed but payment authorization timed out."],
  ["TXN-102", "ORD-102", "successful", "card", false, "not_required", 0, ""],
  ["TXN-103", "ORD-103", "successful", "card", false, "not_required", 0, ""],
  ["TXN-104", "ORD-104", "successful", "upi", false, "not_required", 0, ""],
  ["TXN-105", "ORD-105", "successful", "net_banking", false, "not_required", 0, ""],
  ["TXN-106", "ORD-106", "pending", "upi", false, "not_initiated", 0, ""],
  ["TXN-107", "ORD-107", "successful", "card", false, "pending", 3599, ""],
  ["TXN-108", "ORD-108", "successful", "wallet", false, "not_required", 0, ""],
  ["TXN-109", "ORD-109", "successful", "card", false, "not_required", 0, ""],
  ["TXN-110", "ORD-110", "successful", "upi", false, "not_required", 0, ""],
  ["TXN-111", "ORD-111", "failed", "card", true, "pending", 18999, "Issuer reported a timeout after the debit was recorded."],
  ["TXN-112", "ORD-112", "successful", "card", false, "pending", 6999, ""],
  ["TXN-113", "ORD-113", "successful", "cash_on_delivery", false, "not_required", 0, ""],
  ["TXN-114", "ORD-114", "pending", "wallet", false, "not_initiated", 0, ""],
  ["TXN-115", "ORD-115", "successful", "upi", false, "not_required", 0, ""],
];

const ticketRows = [
  ["TKT-101", "C101", "ORD-101", "Payment failed after bank debit", "Customer reports a debit but the order remains unconfirmed.", "payment", "high", "open", ""],
  ["TKT-102", "C101", "ORD-102", "Order confirmation follow-up", "Customer asked for confirmation after checkout.", "general", "low", "resolved", "Confirmed the separate order and shared its current status."],
  ["TKT-103", "C102", "ORD-103", "Blender arrived damaged", "The blender jar was cracked when the parcel was opened.", "product", "high", "open", ""],
  ["TKT-104", "C102", "ORD-104", "Dinner set replacement question", "Customer wants to know the replacement process for one chipped plate.", "product", "medium", "in_progress", ""],
  ["TKT-105", "C103", "ORD-105", "Running shoes delivery delayed", "Tracking has not changed and the expected delivery date is near.", "delivery", "high", "in_progress", ""],
  ["TKT-106", "C103", "ORD-106", "Fitness watch tracking request", "Customer requested an update on the shipped parcel.", "delivery", "medium", "open", ""],
  ["TKT-107", "C104", "ORD-107", "Refund not received", "The order refund is still pending in the payment record.", "refund", "medium", "open", ""],
  ["TKT-108", "C104", "ORD-108", "Travel mug product question", "Customer asked about the color of the ordered travel mug.", "general", "low", "resolved", "Provided the item details from the order."],
  ["TKT-109", "C105", "ORD-109", "Urgent account of missing parcel", "Customer reports repeated delivery issues and requests immediate contact.", "delivery", "urgent", "open", ""],
  ["TKT-110", "C105", "ORD-110", "Urgent complaint about support delay", "Customer has an unresolved complaint and requests an urgent response.", "general", "urgent", "open", ""],
  ["TKT-111", "C106", "ORD-111", "Failed payment and debit recorded", "Customer needs help with a failed payment and pending refund.", "payment", "high", "open", ""],
  ["TKT-112", "C106", "ORD-112", "Refund status follow-up", "Customer is checking the pending refund for a completed order.", "refund", "high", "in_progress", ""],
  ["TKT-113", "C107", "ORD-113", "Bottle delivery confirmation", "Customer asks when the delivered bottle was received.", "general", "low", "open", ""],
  ["TKT-114", "C108", "ORD-114", "Desk organizer order details", "Customer requested a copy of the order information.", "general", "low", "resolved", "Shared the order details with the customer."],
  ["TKT-115", "C109", "ORD-115", "Reading lamp shipping question", "Customer asks when the lamp is expected to arrive.", "delivery", "medium", "open", ""],
];

function assertSafeSeedTarget() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Seeding is allowed only when NODE_ENV=development.");
  }
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required.");
  }

  const uri = new URL(process.env.MONGODB_URI);
  const databaseName = decodeURIComponent(uri.pathname.replace(/^\/+/, "").split("/")[0] || "");
  const localHosts = ["localhost", "127.0.0.1", "[::1]"];

  if (!databaseName || /admin|local|config|prod/i.test(databaseName)) {
    throw new Error("The seed script requires a non-production application database name.");
  }
  if (!localHosts.includes(uri.hostname) && process.env.ALLOW_REMOTE_SEED !== "true") {
    throw new Error("Remote seeding is disabled. Set ALLOW_REMOTE_SEED=true only for a development database.");
  }
}

async function seedDatabase() {
  await Customer.bulkWrite(
    customers.map((customer) => ({
      updateOne: {
        filter: { customerCode: customer.customerCode },
        update: { $set: customer },
        upsert: true,
      },
    }))
  );
  const customerDocuments = await Customer.find({
    customerCode: { $in: customers.map(({ customerCode }) => customerCode) },
  }).select("_id customerCode");
  const customerIds = new Map(
    customerDocuments.map((customer) => [customer.customerCode, customer._id])
  );

  await Order.bulkWrite(
    orderRows.map(({ customerCode, ...order }) => ({
      updateOne: {
        filter: { orderCode: order.orderCode },
        update: {
          $set: {
            ...order,
            customerId: customerIds.get(customerCode),
          },
        },
        upsert: true,
      },
    }))
  );
  const orderDocuments = await Order.find({
    orderCode: { $in: orderRows.map(({ orderCode }) => orderCode) },
  }).select("_id orderCode customerId totalAmount");
  const orderByCode = new Map(
    orderDocuments.map((order) => [order.orderCode, order])
  );

  await Payment.bulkWrite(
    paymentRows.map(([transactionCode, orderCode, paymentStatus, paymentMethod, amountDeducted, refundStatus, refundAmount, failureReason]) => {
      const order = orderByCode.get(orderCode);
      return {
        updateOne: {
          filter: { transactionCode },
          update: {
            $set: {
              transactionCode,
              customerId: order.customerId,
              orderId: order._id,
              amount: order.totalAmount,
              paymentMethod,
              paymentStatus,
              amountDeducted,
              refundStatus,
              refundAmount,
              failureReason,
            },
          },
          upsert: true,
        },
      };
    })
  );

  await Ticket.bulkWrite(
    ticketRows.map(([ticketCode, customerCode, orderCode, subject, description, category, priority, status, resolutionNotes]) => ({
      updateOne: {
        filter: { ticketCode },
        update: {
          $set: {
            ticketCode,
            customerId: customerIds.get(customerCode),
            orderId: orderCode ? orderByCode.get(orderCode)._id : null,
            subject,
            description,
            category,
            priority,
            status,
            resolutionNotes,
          },
        },
        upsert: true,
      },
    }))
  );

  const counts = await Promise.all([
    Customer.countDocuments({ customerCode: { $in: customers.map(({ customerCode }) => customerCode) } }),
    Order.countDocuments({ orderCode: { $in: orderRows.map(({ orderCode }) => orderCode) } }),
    Payment.countDocuments({ transactionCode: { $in: paymentRows.map(([transactionCode]) => transactionCode) } }),
    Ticket.countDocuments({ ticketCode: { $in: ticketRows.map(([ticketCode]) => ticketCode) } }),
  ]);
  console.log(`Seeded fixtures: ${counts[0]} customers, ${counts[1]} orders, ${counts[2]} payments, ${counts[3]} tickets.`);
}

async function runSeed() {
  assertSafeSeedTarget();
  await connectDB();
  try {
    await seedDatabase();
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  runSeed().catch((error) => {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { assertSafeSeedTarget, seedDatabase };
