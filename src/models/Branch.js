import mongoose from "mongoose";

const branchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true, index: true },
    address: { type: String },
    isArchived: { type: String, default: "false", enum: ["true", "false"], index: true },

    // Branch Configuration
    floors: [{ type: String }], // List of floor names/numbers
    sharingTypes: [
      {
        type: { type: String, required: true }, // e.g., "1 Sharing", "2 Sharing", "Single", "Triple"
        capacity: { type: Number, default: 1 }, // Number of beds/tenants in this sharing type
        priceMonthly: { type: Number, default: 0 },
        priceDaily: { type: Number, default: 0 }
      }
    ],
    vacateNoticeDays: { type: Number, default: 30 },
    securityDeposit: { type: Number, default: 0 },
    termsAndConditions: { type: String },
    preBookingAmount: { type: Number, default: 0 }
  },
  { timestamps: true }
);


export default mongoose.model("Branch", branchSchema);
