const mongoose = require("mongoose");

const ticketSchema = new mongoose.Schema(
  {
    ticketCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z0-9-]{3,40}$/,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
    assignedAgent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 3000,
    },
    category: {
      type: String,
      required: true,
      enum: ["payment", "refund", "product", "delivery", "general"],
      index: true,
    },
    priority: {
      type: String,
      required: true,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
      index: true,
    },
    status: {
      type: String,
      required: true,
      enum: ["open", "in_progress", "resolved"],
      default: "open",
      index: true,
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: "",
    },
  },
  { timestamps: true }
);

ticketSchema.index({ priority: 1, status: 1, createdAt: -1 });
ticketSchema.index({ customerId: 1, createdAt: -1 });

module.exports = mongoose.model("Ticket", ticketSchema);
