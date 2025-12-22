import HostelConfig from "../models/HostelConfig.js";
import Room from "../models/Room.js";
import Branch from "../models/Branch.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { stringToNumber } from "../utils/stringCoercion.js";

// Create or update hostel configuration
export const createOrUpdateConfig = asyncHandler(async (req, res) => {
  const {
    hostelName,
    branchName,
    numberOfFloors,
    rooms,
    roomPricing,
    termsAndConditions,
  } = req.body;

  // Validate required fields
  if (!hostelName || !branchName || !numberOfFloors) {
    return res.status(400).json({ message: "hostelName, branchName, and numberOfFloors are required" });
  }

  // Validate rooms array
  if (!Array.isArray(rooms) || rooms.length === 0) {
    return res.status(400).json({ message: "rooms must be a non-empty array of { floorNumber, roomNumber, sharingSize }" });
  }

  // Validate each room
  for (const room of rooms) {
    if (typeof room.floorNumber !== 'number' || typeof room.roomNumber !== 'number' || typeof room.sharingSize !== 'number') {
      return res.status(400).json({ message: 'Each room must have floorNumber, roomNumber (numbers), and sharingSize (1-5)' });
    }
    if (room.sharingSize < 1 || room.sharingSize > 5) {
      return res.status(400).json({ message: 'sharingSize must be between 1 and 5' });
    }
  }

  // Check for duplicate room numbers per floor
  const roomKeys = new Set();
  for (const room of rooms) {
    const key = `${room.floorNumber}-${room.roomNumber}`;
    if (roomKeys.has(key)) {
      return res.status(400).json({ message: `Duplicate room: ${key}` });
    }
    roomKeys.add(key);
  }

  // Validate roomPricing array (if provided)
  if (Array.isArray(roomPricing) && roomPricing.length > 0) {
    for (const pricing of roomPricing) {
      if (typeof pricing.sharingSize !== 'number' || typeof pricing.monthlyPrice !== 'number' || typeof pricing.dailyPrice !== 'number') {
        return res.status(400).json({ message: 'Each pricing entry must have sharingSize, monthlyPrice, and dailyPrice (numbers)' });
      }
      if (pricing.sharingSize < 1 || pricing.sharingSize > 5) {
        return res.status(400).json({ message: 'sharingSize in pricing must be between 1 and 5' });
      }
      if (pricing.monthlyPrice < 0 || pricing.dailyPrice < 0) {
        return res.status(400).json({ message: 'Prices must be non-negative' });
      }
    }
  }

  // Compute numberOfRooms from rooms array
  const numberOfRooms = rooms.length;

  // Optionally compute floors array for reference
  const floorsMap = new Map();
  for (const room of rooms) {
    const key = room.floorNumber;
    floorsMap.set(key, (floorsMap.get(key) || 0) + 1);
  }
  const floors = Array.from(floorsMap).map(([floorNumber, roomsCount]) => ({ floorNumber, roomsCount })).sort((a, b) => a.floorNumber - b.floorNumber);

  // Check if config already exists
  let config = await HostelConfig.findOne();

  if (config) {
    // Update existing
    config.hostelName = hostelName;
    config.branchName = branchName;
    config.numberOfFloors = numberOfFloors;
    config.numberOfRooms = numberOfRooms;
    config.rooms = rooms;
    config.floors = floors;
    if (Array.isArray(roomPricing) && roomPricing.length > 0) {
      config.roomPricing = roomPricing;
    }
    config.termsAndConditions = termsAndConditions || config.termsAndConditions;
    config.lastModifiedBy = req.user.id;
  } else {
    // Create new
    config = new HostelConfig({
      hostelName,
      branchName,
      numberOfFloors,
      numberOfRooms,
      rooms,
      floors,
      roomPricing: Array.isArray(roomPricing) ? roomPricing : [],
      termsAndConditions: termsAndConditions || '',
      createdBy: req.user.id,
      lastModifiedBy: req.user.id,
    });
  }

  await config.save();
  
  // After saving config, ensure Room documents reflect the config.rooms for the associated branch
  try{
    await syncRoomsFromConfig(config, req.user.id);
  }catch(syncErr){
    console.error('Failed to sync rooms from config:', syncErr);
  }

  res.status(201).json({ message: 'Configuration saved successfully', data: config });
});

// Helper: sync hostel config rooms into Room collection for the branch
async function syncRoomsFromConfig(config, userId){
  if(!config || !Array.isArray(config.rooms)) return;

  // Try to resolve the branch by name (create if missing)
  let branch = await Branch.findOne({ name: config.branchName });
  if(!branch){
    // create a simple code (first 3 chars uppercase) and save branch
    const code = (config.branchName || 'BR').toString().substring(0,3).toUpperCase();
    branch = new Branch({ name: config.branchName, code, isArchived: "false" });
    await branch.save();
  }

  // Build a set of room numbers from config to know which rooms should exist
  const configuredNumbers = new Set();

  for(const r of config.rooms){
    // Map config room fields to Room model fields
    const number = String(r.roomNumber || r.room || r.number);
    const floor = String(r.floorNumber || r.floor || 1);
    const capacity = String(r.sharingSize || r.capacity || 1);

    if(!number) continue;
    configuredNumbers.add(number);

    // Try to derive rent from roomPricing if present
    let rentAmount = "0";
    if(Array.isArray(config.roomPricing) && config.roomPricing.length){
      const pricing = config.roomPricing.find(p => String(stringToNumber(p.sharingSize)) === String(capacity));
      if(pricing) rentAmount = String(stringToNumber(pricing.monthlyPrice || pricing.price || 0));
    }

    // Upsert room by branch + number
    // ensure beds array exists per capacity
    const beds = Array.from({ length: Number(capacity || 1) }, (_, i) => ({ bedNumber: String(i + 1), available: "true", toBeVacated: "false" }));
    await Room.findOneAndUpdate(
      { branch: branch._id, number },
      {
        branch: branch._id,
        number,
        floor,
        capacity,
        rentAmount,
        status: 'available',
        isArchived: 'false',
        beds
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  // Archive any rooms in this branch that are not present in the config (optional cleanup)
  await Room.updateMany(
    { branch: branch._id, isArchived: 'false', number: { $nin: Array.from(configuredNumbers) } },
    { isArchived: 'true' }
  );

  return true;
}
// Get hostel configuration
export const getConfig = asyncHandler(async (req, res) => {
  const config = await HostelConfig.findOne()
    .populate("createdBy", "name email")
    .populate("lastModifiedBy", "name email");

  if (!config) {
    return res.status(404).json({ message: "Configuration not found" });
  }

  res.json({ data: config });
});

// Get all room pricing options
export const getRoomPricing = asyncHandler(async (req, res) => {
  const config = await HostelConfig.findOne().select("roomPricing");

  if (!config) {
    return res.status(404).json({ message: "Configuration not found" });
  }

  res.json({ data: config.roomPricing });
});

// Get terms and conditions
export const getTermsAndConditions = asyncHandler(async (req, res) => {
  const config = await HostelConfig.findOne().select("termsAndConditions vacateTerms maintenanceCharges");

  if (!config) {
    return res.status(404).json({ message: "Configuration not found" });
  }

  res.json({ data: config });
});

// Activate/Deactivate configuration
export const toggleConfigStatus = asyncHandler(async (req, res) => {
  const config = await HostelConfig.findOne();

  if (!config) {
    return res.status(404).json({ message: "Configuration not found" });
  }

  config.isActive = config.isActive === "true" ? "false" : "true";
  config.lastModifiedBy = req.user.id;
  await config.save();

  res.json({ message: `Configuration ${config.isActive === "true" ? "activated" : "deactivated"}`, data: config });
});

// Update branch details and keep config in sync
export const updateConfigBranch = asyncHandler(async (req, res) => {
  const { branchId, name, code, address } = req.body;

  if (!branchId && !name) {
    return res.status(400).json({ message: "Provide `branchId` or current `name` to locate branch" });
  }

  // Find branch by id if provided, otherwise try to locate branch by current config branchName
  let branch = null;
  if (branchId) {
    branch = await Branch.findById(branchId);
  } else {
    const config = await HostelConfig.findOne();
    if (!config) return res.status(404).json({ message: "Configuration not found" });
    branch = await Branch.findOne({ name: config.branchName });
  }

  if (!branch) {
    return res.status(404).json({ message: "Branch not found" });
  }

  // Apply provided updates
  if (typeof name === "string" && name.trim() !== "") branch.name = name;
  if (typeof code === "string" && code.trim() !== "") branch.code = code;
  if (typeof address === "string") branch.address = address;

  await branch.save();

  // Keep the single HostelConfig.document in sync if it refers to this branch
  const config = await HostelConfig.findOne();
  if (config) {
    if (config.branchName !== branch.name) {
      config.branchName = branch.name;
      config.lastModifiedBy = req.user?.id;
      await config.save();

      // Re-sync rooms after branch rename/code change
      try {
        await syncRoomsFromConfig(config, req.user?.id);
      } catch (err) {
        console.error("Failed to sync rooms after branch update:", err);
      }
    }
  }

  res.json({ message: "Branch updated and config synchronized", data: { branch, config } });
});

export default {
  createOrUpdateConfig,
  getConfig,
  getRoomPricing,
  getTermsAndConditions,
  toggleConfigStatus,
  updateConfigBranch
};
