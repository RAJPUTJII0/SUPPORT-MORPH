const mongoose = require("mongoose");
const asyncHandler = require("../middleware/async.middleware");
const Customer = require("../models/customer.model");
const Order = require("../models/order.model");
const Ticket = require("../models/ticket.model");
const User = require("../models/user.model");
const httpError = require("../utils/httpError");

const STATUS_TRANSITIONS = {
  open: ["in_progress"],
  in_progress: ["open", "resolved"],
  resolved: ["in_progress"],
};

function populateTicket(ticketQuery) {
  return ticketQuery
    .populate("customerId", "customerCode name")
    .populate("orderId", "orderCode")
    .populate("assignedAgent", "name email");
}

const listTickets = asyncHandler(async (req, res) => {
  const tickets = await populateTicket(
    Ticket.find(req.ticketFilters)
      .select("-__v")
      .sort({ createdAt: -1 })
      .limit(100)
  ).lean();

  return res.status(200).json({ tickets });
});

const createTicket = asyncHandler(async (req, res) => {
  const { customerCode, orderCode, subject, description, category, priority } =
    req.validatedTicket;
  const customer = await Customer.findOne({ customerCode }).select("_id");
  if (!customer) {
    throw httpError(404, "CUSTOMER_NOT_FOUND", "Customer was not found.");
  }

  let orderId = null;
  if (orderCode) {
    const order = await Order.findOne({ orderCode }).select("_id customerId");
    if (!order) {
      throw httpError(404, "ORDER_NOT_FOUND", "Order was not found.");
    }
    if (!order.customerId.equals(customer._id)) {
      throw httpError(400, "INVALID_REFERENCE", "Order does not belong to this customer.");
    }
    orderId = order._id;
  }

  const assignedAgent = await User.findById(req.user.id).select("_id");
  if (!assignedAgent) {
    throw httpError(401, "UNAUTHENTICATED", "Please sign in to continue.");
  }

  const ticketId = new mongoose.Types.ObjectId();
  const ticket = await Ticket.create({
    _id: ticketId,
    ticketCode: `TKT-${ticketId.toString().toUpperCase()}`,
    customerId: customer._id,
    orderId,
    assignedAgent: assignedAgent._id,
    subject,
    description,
    category,
    priority,
    status: "open",
  });

  const populatedTicket = await populateTicket(Ticket.findById(ticket._id));
  return res.status(201).json({ ticket: populatedTicket });
});

const updateTicket = asyncHandler(async (req, res) => {
  const ticket = await Ticket.findById(req.ticketId);
  if (!ticket) {
    throw httpError(404, "TICKET_NOT_FOUND", "Ticket was not found.");
  }

  const updates = req.validatedTicketPatch;
  if (
    updates.status &&
    updates.status !== ticket.status &&
    !STATUS_TRANSITIONS[ticket.status].includes(updates.status)
  ) {
    throw httpError(
      400,
      "INVALID_STATUS_TRANSITION",
      `A ticket cannot move from ${ticket.status} to ${updates.status}.`
    );
  }

  if (Object.hasOwn(updates, "assignedAgent") && updates.assignedAgent !== null) {
    const agentExists = await User.exists({ _id: updates.assignedAgent });
    if (!agentExists) {
      throw httpError(400, "INVALID_REFERENCE", "Assigned agent does not exist.");
    }
  }

  Object.assign(ticket, updates);
  await ticket.save();

  const populatedTicket = await populateTicket(Ticket.findById(ticket._id));
  return res.status(200).json({ ticket: populatedTicket });
});

module.exports = { createTicket, listTickets, updateTicket };
