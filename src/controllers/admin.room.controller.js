import Room from "../models/Room.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

// ==================== ROOM MANAGEMENT ====================

export const createRoom = asyncHandler(async (req, res) => {
  const { branch, number, floor, capacity, rentAmount, notes } = req.body;

  if (!branch || !number || !floor) {
    return res.status(400).json({ message: "Branch, room number, and floor are required" });
  }

  const room = new Room({
    branch,
    number,
    floor,
    capacity: capacity || "1",
    // initialize beds according to capacity
    beds: Array.from({ length: Number(capacity || 1) }, (_, i) => ({ bedNumber: String(i + 1), available: "true", toBeVacated: "false" })),
    rentAmount: rentAmount || "0",
    notes,
    status: "available",
    isArchived: "false"
  });

  await room.save();
  res.status(201).json({ message: "Room created successfully", data: room });
});

export const getAllRooms = asyncHandler(async (req, res) => {
  const { branch, status, floor, archived, page = 1, limit = 50 } = req.query;
  let filter = {};

  if (branch) filter.branch = branch;
  if (status) filter.status = status;
  if (floor) filter.floor = floor;

  if (archived === "only") {
    filter.isArchived = "true";
  } else if (archived !== "include") {
    filter.isArchived = "false";
  }

  const skip = (page - 1) * limit;
  const rooms = await Room.find(filter)
    .populate("branch", "name code")
    .skip(skip)
    .limit(Number(limit))
    .sort({ floor: 1, number: 1 });

  const total = await Room.countDocuments(filter);

  res.json({
    data: rooms,
    meta: { page: Number(page), limit: Number(limit), total }
  });
});

export const getRoomById = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id).populate("branch", "name code");

  if (!room) {
    return res.status(404).json({ message: "Room not found" });
  }

  res.json({ data: room });
});

export const updateRoom = asyncHandler(async (req, res) => {
  const { number, floor, capacity, rentAmount, status, notes, beds } = req.body;

  // Build update object dynamically so we only set provided fields
  const update = {};
  if (number !== undefined) update.number = number;
  if (floor !== undefined) update.floor = floor;
  if (capacity !== undefined) update.capacity = capacity;
  if (rentAmount !== undefined) update.rentAmount = rentAmount;
  if (status !== undefined) update.status = status;
  if (notes !== undefined) update.notes = notes;
  if (beds !== undefined) update.beds = beds; // allow updating beds array

  const room = await Room.findByIdAndUpdate(
    req.params.id,
    update,
    { new: true, runValidators: true }
  ).populate("branch", "name code");

  if (!room) {
    return res.status(404).json({ message: "Room not found" });
  }

  res.json({ message: "Room updated successfully", data: room });
});

export const updateRoomStatus = asyncHandler(async (req, res) => {
  const { status } = req.body; // available, occupied, maintenance

  if (!["available", "occupied", "maintenance"].includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  const room = await Room.findByIdAndUpdate(
    req.params.id,
    { status },
    { new: true }
  ).populate("branch", "name code");

  if (!room) {
    return res.status(404).json({ message: "Room not found" });
  }

  res.json({ message: "Room status updated", data: room });
});

export const archiveRoom = asyncHandler(async (req, res) => {
  const room = await Room.findByIdAndUpdate(
    req.params.id,
    { isArchived: "true" },
    { new: true }
  ).populate("branch", "name code");

  if (!room) {
    return res.status(404).json({ message: "Room not found" });
  }

  res.json({ message: "Room archived successfully", data: room });
});

// Return counts: vacant (available), occupied, toBeVacate (tenants with scheduled checkOutDate)
export const getRoomStats = asyncHandler(async (req, res) => {
  const { branch } = req.query;
  const match = { isArchived: "false" };
  if (branch) match.branch = branch;

  // compute room-level and bed-level stats
  const rooms = await Room.find(match).select('status beds');
  let vacant = 0;
  let occupied = 0;
  let totalBeds = 0;
  let occupiedBeds = 0;

  for(const r of rooms){
    if(String(r.status) === 'available') vacant++;
    if(String(r.status) === 'occupied') occupied++;
    if(Array.isArray(r.beds) && r.beds.length){
      totalBeds += r.beds.length;
      occupiedBeds += r.beds.filter(b => String(b.available) === 'false').length;
    } else {
      // fallback: assume entire room occupies capacity 1
      totalBeds += 1;
      if(String(r.status) === 'occupied') occupiedBeds += 1;
    }
  }

  // toBeVacate: tenants who are active and have a checkOutDate set in future
  const Tenant = (await import('../models/Tenant.js')).default;
  const now = new Date();
  const toBeVacate = await Tenant.countDocuments({ branch: branch || undefined, status: 'active', checkOutDate: { $exists: true, $gt: now } });

  res.json({ data: { vacantRooms: vacant, occupiedRooms: occupied, totalBeds, occupiedBeds, availableBeds: totalBeds - occupiedBeds, toBeVacate } });
});

export default {
  createRoom,
  getAllRooms,
  getRoomById,
  updateRoom,
  updateRoomStatus,
  archiveRoom
};
