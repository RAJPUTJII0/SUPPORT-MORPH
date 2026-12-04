const asyncHandler = require("../middleware/async.middleware");
const Customer = require("../models/customer.model");
const Order = require("../models/order.model");
const Payment = require("../models/payment.model");
const Ticket = require("../models/ticket.model");

const getDashboardStats = asyncHandler(async (req, res) => {
  const [
    customers,
    orders,
    payments,
    tickets,
    openTickets,
    urgentTickets,
    failedPayments,
    pendingRefunds,
  ] = await Promise.all([
    Customer.countDocuments(),
    Order.countDocuments(),
    Payment.countDocuments(),
    Ticket.countDocuments(),
    Ticket.countDocuments({ status: "open" }),
    Ticket.countDocuments({ priority: "urgent", status: { $ne: "resolved" } }),
    Payment.countDocuments({ paymentStatus: "failed" }),
    Payment.countDocuments({ refundStatus: "pending" }),
  ]);

  return res.status(200).json({
    stats: {
      customers,
      orders,
      payments,
      tickets,
      openTickets,
      urgentTickets,
      failedPayments,
      pendingRefunds,
    },
  });
});

module.exports = { getDashboardStats };
