import mongoose from "mongoose";

const bedSchema = new mongoose.Schema({
  bedNumber: { type: String, required: true },
  available: { type: String, required: true, enum: ["true", "false"], default: "true" },
  toBeVacated: { type: String, required: true, enum: ["true", "false"], default: "false" }
});

const roomPricingSchema = new mongoose.Schema({
  sharingSize: { type: String, required: true }, // "1", "2", "3", etc.
  monthlyPrice: { type: String, required: true },
  dailyPrice: { type: String, required: true }
});

const roomSchema = new mongoose.Schema({
  floorNumber: { type: String, required: true },
  roomNumber: { type: String, required: true }, // e.g. "101"
  sharingSize: { type: String, required: true }, // e.g. "3"
  beds: [bedSchema] // Array of bed objects with availability flags
});

const hostelConfigSchema = new mongoose.Schema(
  {
    hostelName: { type: String, required: true },
    branchName: { type: String, required: true },
    numberOfFloors: { type: String, required: true },
    numberOfRooms: { type: String, required: true },
    // Individual room allocations with sharing sizes
    rooms: [roomSchema], // [{ floorNumber: "1", roomNumber: "101", sharingSize: "5", beds: [...] }, ...]
    // Floor-wise room counts (kept for reference/analytics)
    floors: [
      {
        floorNumber: { type: String, required: true },
        roomsCount: { type: String, required: true }
      },
    ],
    // Room configuration with sharing sizes and prices (legacy)
    roomPricing: [roomPricingSchema], // [{ sharingSize: "2", monthlyPrice: "7000" }, ...]
    // Policy details
    termsAndConditions: { type: String }, // HTML or plain text
    vacateTerms: { type: String }, // Notice period, refund policy, etc.
    maintenanceCharges: { type: String, default: "0" }, // Flat maintenance fee per month (string)
    // Metadata
    isActive: { type: String, default: "true" },
    createdBy: { type: String, ref: "User" },
    lastModifiedBy: { type: String, ref: "User" }
  },
  { timestamps: true }
);

export default mongoose.model("HostelConfig", hostelConfigSchema);
