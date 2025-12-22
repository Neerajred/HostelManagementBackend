import mongoose from "mongoose";

// Helper: generate a valid 10-digit mobile number for demo/data completeness
function generateMobileNumber() {
  // Use a realistic-looking Indian mobile prefix starting with 9
  const prefix = "9";
  let num = prefix;
  for (let i = 0; i < 9; i++) {
    num += Math.floor(Math.random() * 10).toString();
  }
  return num;
}

const tenantSchema = new mongoose.Schema(
  {
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    name: { type: String, required: true },
    phone: { type: String, required: true, index: true }, // Primary contact & login identifier
    email: { type: String },
    idNumber: { type: String },
    room: { type: mongoose.Schema.Types.ObjectId, ref: "Room", required: true, index: true },
    checkInDate: { type: Date, default: () => new Date() },
    checkOutDate: { type: Date },
    status: { type: String, enum: ["active", "vacated"], default: "active", index: true },
    isArchived: { type: String, default: "false", enum: ["true", "false"], index: true },

    // Link to tenant credentials account
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TenantAccount",
    },

    // Photo and proof (stored as base64 data URLs or URLs)
    photo: { type: String },
    proofDocument: { type: String },

    // Rent info saved at time of check-in
    rentAmount: { type: String, default: "0" },
    rentFrequency: { type: String, enum: ["monthly", "daily"], default: "monthly" },

    // Assigned bed in the room (e.g., "1" or "B1")
    bedNumber: { type: String },

    // Allow tenant to request room change in future
    allowRoomChange: { type: String, default: "true", enum: ["true", "false"] },

    // Room change history (snapshot of all room changes)
    changeHistory: [
      {
        previousRoom: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Room",
        },
        previousBranch: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Branch",
        },
        newRoom: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Room",
        },
        newBranch: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Branch",
        },
        reason: String,
        changedAt: {
          type: Date,
          default: Date.now,
        },
        approvedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      },
    ],
  },
  { timestamps: true }
);


export default mongoose.model("Tenant", tenantSchema);
