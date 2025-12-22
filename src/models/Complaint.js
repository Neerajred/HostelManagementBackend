import mongoose from "mongoose";

const complaintSchema = new mongoose.Schema(
  {
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: "Room", required: true, index: true },

    // Complaint details
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ["maintenance", "cleanliness", "noise", "utilities", "safety", "food", "other"],
      required: true
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium"
    },

    // Status tracking
    status: {
      type: String,
      enum: ["open", "in-progress", "resolved", "rejected"],
      default: "open"
    },
    statusHistory: [
      {
        status: String,
        changedAt: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        notes: String
      }
    ],

    // Admin response
    adminResponse: { type: String },
    respondedAt: { type: Date },
    respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    // Resolution details
    resolutionNotes: { type: String },
    resolvedAt: { type: Date },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    // Attachments reference
    attachments: [
      {
        filename: String,
        url: String,
        uploadedAt: Date
      }
    ],

    // Audit
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    isArchived: { type: String, default: "false", enum: ["true", "false"], index: true }
  },
  { timestamps: true }
);

// Index for complaint queries
complaintSchema.index({ branch: 1, status: 1 });
complaintSchema.index({ branch: 1, tenant: 1, createdAt: -1 });
complaintSchema.index({ priority: 1, status: 1 });

export default mongoose.model("Complaint", complaintSchema);
