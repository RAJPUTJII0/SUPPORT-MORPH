const asyncHandler = require("../middleware/async.middleware");
const Customer = require("../models/customer.model");
const Order = require("../models/order.model");
const Payment = require("../models/payment.model");
const Ticket = require("../models/ticket.model");
const httpError = require("../utils/httpError");

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function findCustomerByCode(customerCode) {
  const customer = await Customer.findOne({ customerCode });
  if (!customer) {
    throw httpError(404, "CUSTOMER_NOT_FOUND", "Customer was not found.");
  }
  return customer;
}

const listCustomers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.customerSearch) {
    const search = new RegExp(escapeRegex(req.customerSearch), "i");
    filter.$or = [
      { customerCode: search },
      { name: search },
      { email: search },
    ];
  }

  const customers = await Customer.find(filter)
    .select("-__v")
    .sort({ customerCode: 1 })
    .limit(100)
    .lean();

  return res.status(200).json({ customers });
});

const getCustomer = asyncHandler(async (req, res) => {
  const customer = await findCustomerByCode(req.customerCode);
  return res.status(200).json({ customer });
});

const getCustomerOrders = asyncHandler(async (req, res) => {
  const customer = await findCustomerByCode(req.customerCode);
  const orders = await Order.find({ customerId: customer._id })
    .select("-__v")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  return res.status(200).json({ orders });
});

const getCustomerPayments = asyncHandler(async (req, res) => {
  const customer = await findCustomerByCode(req.customerCode);
  const payments = await Payment.find({ customerId: customer._id })
    .select("-__v")
    .populate("orderId", "orderCode orderStatus")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  return res.status(200).json({ payments });
});

const getCustomerTickets = asyncHandler(async (req, res) => {
  const customer = await findCustomerByCode(req.customerCode);
  const tickets = await Ticket.find({ customerId: customer._id })
    .select("-__v")
    .populate("orderId", "orderCode")
    .populate("assignedAgent", "name email")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  return res.status(200).json({ tickets });
});

module.exports = {
  getCustomer,
  getCustomerOrders,
  getCustomerPayments,
  getCustomerTickets,
  listCustomers,
};
