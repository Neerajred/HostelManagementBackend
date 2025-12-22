import mongoose from "mongoose";

const roomSchema = new mongoose.Schema(
  {
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    number: { type: String, required: true },
    floor: { type: String, required: true },
    capacity: { type: String, default: "1" },
      status: { type: String, enum: ["available", "occupied", "maintenance"], default: "available", index: true },
      // Beds array to track per-bed occupancy
      beds: [
        {
          bedNumber: { type: String },
          available: { type: String, enum: ["true", "false"], default: "true" },
          toBeVacated: { type: String, enum: ["true", "false"], default: "false" }
        }
      ],
    rentAmount: { type: String, default: "0" },
    notes: { type: String },
    isArchived: { type: String, default: "false", enum: ["true", "false"], index: true }
  },
  { timestamps: true }
);


roomSchema.index({ branch: 1, number: 1 }, { unique: true });

export default mongoose.model("Room", roomSchema);
