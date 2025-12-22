import mongoose from "mongoose";

const rentSchema = new mongoose.Schema(
  {
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    tenant: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    room: { type: mongoose.Schema.Types.ObjectId, ref: "Room", required: true },
    month: { type: String, required: true }, // YYYY-MM
    amount: { type: String, required: true },
    dueDate: { type: Date },
    paid: { type: String, default: "false", enum: ["true", "false"] },
    paidAt: { type: Date },
    notes: { type: String },
    isArchived: { type: String, default: "false", enum: ["true", "false"], index: true }
  },
  { timestamps: true }
);


rentSchema.index({ tenant: 1, month: 1 }, { unique: true });

export default mongoose.model("Rent", rentSchema);
