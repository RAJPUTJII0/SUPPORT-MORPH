const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    transactionCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z0-9-]{3,30}$/,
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
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
    paymentMethod: {
      type: String,
      required: true,
      enum: ["card", "upi", "net_banking", "wallet", "cash_on_delivery"],
    },
    paymentStatus: {
      type: String,
      required: true,
      enum: ["successful", "failed", "pending"],
      index: true,
    },
    failureReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    amountDeducted: {
      type: Boolean,
      required: true,
      default: false,
    },
    refundStatus: {
      type: String,
      required: true,
      enum: ["not_required", "not_initiated", "pending", "completed"],
      default: "not_required",
      index: true,
    },
    refundAmount: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
      default: 0,
    },
  },
  { timestamps: true }
);

paymentSchema.pre("validate", function validatePayment() {
  if (this.paymentStatus === "failed" && !this.failureReason) {
    this.invalidate("failureReason", "Failed payments must include a reason.");
  }

  if (
    ["pending", "completed"].includes(this.refundStatus) &&
    (this.refundAmount < 1 || this.refundAmount > this.amount)
  ) {
    this.invalidate("refundAmount", "Refund amount must be between 1 and the payment amount.");
  }

  if (
    ["not_required", "not_initiated"].includes(this.refundStatus) &&
    this.refundAmount !== 0
  ) {
    this.invalidate("refundAmount", "Refund amount must be zero when no refund is active.");
  }
});

paymentSchema.index({ customerId: 1, createdAt: -1 });

module.exports = mongoose.model("Payment", paymentSchema);
