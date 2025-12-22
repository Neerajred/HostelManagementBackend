import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: "Room", required: true, index: true },
    rent: { type: mongoose.Schema.Types.ObjectId, ref: "Rent", index: true },

    // Payment details
    baseAmount: { type: String, required: true }, // Original rent amount
    delayCharges: { type: String, default: "0" }, // Late fees
    maintenanceCharges: { type: String, default: "0" }, // Utility/maintenance
    otherCharges: { type: String, default: "0" }, // Additional fees
    totalAmount: { type: String, required: true }, // baseAmount + all charges

    // Charge management
    chargesApplied: [
      {
        type: { type: String }, // Explicitly define 'type' field
        description: String,
        amount: Number
      }
    ],
    chargesRemoved: [
      {
        type: { type: String }, // Explicitly define 'type' field
        description: String,
        amount: Number,
        removedReason: String
      }
    ],

    // Payment details
    paymentMode: { type: String, enum: ["cash", "online"], required: true },
    status: { type: String, enum: ["pending", "completed", "partial", "failed"], default: "pending" },
    amountPaid: { type: String, default: "0" },
    paidAt: { type: Date },

    // For rent month reference
    forMonth: { type: String, pattern: "^\\d{4}-\\d{2}$" }, // YYYY-MM
    dueDate: { type: Date },

    // Notes and tracking
    notes: { type: String },
    adminNotes: { type: String },
    receiptNumber: { type: String, unique: true, sparse: true },

    // Audit trail
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    isArchived: { type: String, default: "false", enum: ["true", "false"], index: true }
  },
  { timestamps: true }
);

// Index for payment history queries
paymentSchema.index({ branch: 1, tenant: 1, createdAt: -1 });
paymentSchema.index({ branch: 1, status: 1 });
paymentSchema.index({ forMonth: 1, branch: 1 });

export default mongoose.model("Payment", paymentSchema);
