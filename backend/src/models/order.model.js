const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    productName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isInteger,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderCode: {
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
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "An order must contain at least one item.",
      },
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    orderStatus: {
      type: String,
      required: true,
      enum: ["pending", "confirmed", "cancelled", "delivered"],
      default: "pending",
      index: true,
    },
    deliveryStatus: {
      type: String,
      required: true,
      enum: ["processing", "shipped", "delayed", "delivered"],
      default: "processing",
      index: true,
    },
    expectedDeliveryDate: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

orderSchema.pre("validate", function validateTotalAmount() {
  if (!Array.isArray(this.items)) {
    return;
  }

  const calculatedTotal = this.items.reduce(
    (total, item) => total + item.quantity * item.price,
    0
  );

  if (calculatedTotal !== this.totalAmount) {
    this.invalidate("totalAmount", "Order total must equal the sum of its items.");
  }
});

orderSchema.index({ customerId: 1, createdAt: -1 });

module.exports = mongoose.model("Order", orderSchema);
