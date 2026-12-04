const mongoose = require("mongoose");
const componentIds = require("../constants/componentIds");

const preferenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    pinnedComponents: {
      type: [String],
      enum: componentIds,
      default: [],
      validate: {
        validator: (items) => new Set(items).size === items.length,
        message: "Pinned component IDs must be unique.",
      },
    },
    hiddenComponents: {
      type: [String],
      enum: componentIds,
      default: [],
      validate: {
        validator: (items) => new Set(items).size === items.length,
        message: "Hidden component IDs must be unique.",
      },
    },
    componentScores: {
      type: Map,
      of: { type: Number, min: 0, max: 100 },
      default: () => new Map(componentIds.map((componentId) => [componentId, 50])),
    },
    componentScoreVersion: {
      type: Number,
      default: 2,
    },
    workspaceFeedback: {
      type: Boolean,
      default: null,
    },
    workspaceFeedbackAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

preferenceSchema.pre("init", function migrateLegacyComponentScores(document) {
  if (document.componentScoreVersion === 2 || !document.componentScores) return;

  for (const [componentId, score] of Object.entries(document.componentScores)) {
    if (typeof score === "number" && score >= -10 && score <= 10) {
      document.componentScores[componentId] = 50 + score * 5;
    }
  }
  document.componentScoreVersion = 2;
});

preferenceSchema.pre("validate", function validateScoreComponentIds() {
  for (const componentId of this.componentScores.keys()) {
    if (!componentIds.includes(componentId)) {
      this.invalidate("componentScores", `Unknown component ID: ${componentId}.`);
    }
  }
});

module.exports = mongoose.model("Preference", preferenceSchema);
