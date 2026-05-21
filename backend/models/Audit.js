const mongoose = require("mongoose");

const toolSchema = new mongoose.Schema({
  tool: String,
  plan: String,
  cost: Number,
  seats: Number,
  totalCost: Number,
  
});


const auditSchema = new mongoose.Schema(
  {
    userEmail: {
      type: String,
      required: true,
    },

    tools: [
      {
        tool: String,
        plan: String,
        cost: Number,
        seats: Number,
        totalCost: Number
      },
    ],
    
    totalSavings: {
      type: Number,
      default: 0
    },

    recommendations: [
      {
        tool: String,
        action: String,
        savings: Number,
        reason: String
      }
    ],

    summary: String,

    pricingSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    isOutdated: {
      type: Boolean,
      default: false,
    },

    pricingChanges: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    lastCheckedAt: {
      type: Date,
    },

    notificationSent: {
      type: Boolean,
      default: false,
    },

    /**
     * parentAuditId — optional linkage field for re-audit lineage.
     * When a user triggers a re-audit, a NEW audit document is created and
     * this field points to the original audit that was re-run.
     * The original audit is NEVER modified (immutability principle).
     * Older audits without this field are fully backward compatible (default: null).
     */
    parentAuditId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Audit",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  "Audit",
  auditSchema
);