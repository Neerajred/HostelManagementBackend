import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import mongoose from 'mongoose';
import { stringToNumber, booleanToString } from "../utils/stringCoercion.js";

// ==================== TENANT MANAGEMENT ====================

export const createTenant = asyncHandler(async (req, res) => {
  // Accept both JSON and base64-encoded files in the body
  const {
    name,
    phone,
    email,
    idNumber,
    branch,
    room,
    checkInDate,
    photoBase64,
    proofBase64,
    rentAmount,
    rentFrequency,
    allowRoomChange
  } = req.body;

  if (!name || !branch) {
    return res.status(400).json({ message: "Name and branch are required" });
  }

  // Resolve branch id
  const Branch = (await import('../models/Branch.js')).default;
  let branchIdResolved = branch;
  if (!mongoose.Types.ObjectId.isValid(branch)) {
    // try find branch by name or code
    const b = await Branch.findOne({ $or: [{ name: branch }, { code: branch }] });
    if (!b) return res.status(400).json({ message: 'Branch not found; provide branch id or existing branch name/code' });
    branchIdResolved = b._id;
  }

  // Resolve room input: allow ObjectId, numeric/string room number, or config-derived ids
  const Room = (await import('../models/Room.js')).default;
  let roomIdToUse = null;
  let roomNumberFromPayload = null;
  if (room) {
    if (mongoose.Types.ObjectId.isValid(room)) {
      roomIdToUse = room;
    } else if (typeof room === 'string') {
      // handle cfg-<floor>-<roomNumber> format created by frontend fallback
      let roomNumber = room;
      if (room.startsWith('cfg-')) {
        const parts = room.split('-');
        if (parts.length >= 3) roomNumber = parts[2];
      }
      // Try find existing Room by branch + number
      const existing = await Room.findOne({ branch: branchIdResolved, number: String(roomNumber), isArchived: "false" });
      if (existing) roomIdToUse = existing._id;
      else {
        // Fall back to config: create Room if config has that room
        const HostelConfig = (await import('../models/HostelConfig.js')).default;
        const cfg = await HostelConfig.findOne();
        if (cfg) {
          const cfgRoom = (cfg.rooms || []).find(r => String(r.roomNumber) === String(roomNumber));
          if (cfgRoom) {
            const capacity = String(cfgRoom.sharingSize || 1);
            const pricing = (cfg.roomPricing || []).find(p => String(stringToNumber(p.sharingSize)) === String(capacity));
            const rentAmount = pricing ? String(stringToNumber(pricing.monthlyPrice || pricing.price || 0)) : String(stringToNumber(cfgRoom.rentAmount || 0));
            const newRoom = new Room({ branch: branchIdResolved, number: String(roomNumber), floor: String(cfgRoom.floorNumber || 1), capacity, rentAmount, status: 'available', isArchived: "false" });
            await newRoom.save();
            roomIdToUse = newRoom._id;
          }
        }
      }
      roomNumberFromPayload = roomNumber;
    }
  }

  if (!roomIdToUse) {
    return res.status(400).json({ message: 'Room not found or invalid. Provide existing room id or a room number that exists in the branch/config.' });
  }

  // Get room's rent amount if tenant rent amount not provided
  const roomForRent = await Room.findById(roomIdToUse);
  const finalRentAmount = rentAmount !== undefined && rentAmount !== "0" && rentAmount !== 0
    ? String(rentAmount)
    : (roomForRent?.rentAmount || "0");

  // Create tenant record
  const tenant = new Tenant({
    branch: branchIdResolved,
    room: roomIdToUse,
    name,
    phone,
    email,
    idNumber,
    checkInDate: checkInDate || new Date(),
    status: "active",
    isArchived: "false",
    photo: photoBase64 || undefined,
    proofDocument: proofBase64 || undefined,
    rentAmount: finalRentAmount,
    rentFrequency: rentFrequency || 'monthly',
    allowRoomChange: allowRoomChange !== undefined ? booleanToString(!!allowRoomChange) : "true"
  });

  await tenant.save();

  // Auto-create a User account for the tenant
  try {
    const BranchModel = (await import('../models/Branch.js')).default;
    const branchDoc = await BranchModel.findById(branchIdResolved).lean();
    const roomDocForUser = await Room.findById(roomIdToUse).lean();

    const roomNumber = roomNumberFromPayload || (roomDocForUser && roomDocForUser.number) || '';
    const branchCode = branchDoc?.code || 'BR';

    // username/email convention: <branchcode><roomNumber><tenantId>@hostel.local
    const generatedUsername = `${branchCode}${roomNumber}${String(tenant._id).slice(-6)}`;
    const generatedEmail = `${generatedUsername}@hostel.local`;

    // password is tenant's mobile number (phone) as requested
    const password = tenant.phone;

    // Only create user if there isn't already one for this tenant
    const existingUser = await User.findOne({ tenantProfile: tenant._id });
    if (!existingUser) {
      const user = new User({
        email: generatedEmail,
        password,
        role: 'tenant',
        name,
        phone,
        tenantProfile: tenant._id
      });
      await user.save();
    }
  } catch (err) {
    console.warn('Could not auto-create tenant user account', err.message || err);
  }

  // Mark room as occupied
  try {
    // Assign a bed inside the room (if beds exist)
    const roomDoc = await Room.findById(roomIdToUse);
    let assignedBed = null;
    const requestedBed = req.body.bedNumber;
    if (roomDoc) {
      // initialize beds if missing
      if (!Array.isArray(roomDoc.beds) || roomDoc.beds.length === 0) {
        roomDoc.beds = Array.from({ length: Number(roomDoc.capacity || 1) }, (_, i) => ({ bedNumber: String(i + 1), available: "true", toBeVacated: "false" }));
      }

      if (requestedBed) {
        assignedBed = roomDoc.beds.find(b => String(b.bedNumber) === String(requestedBed) && b.available === "true");
      }
      if (!assignedBed) {
        assignedBed = roomDoc.beds.find(b => b.available === "true");
      }

      if (assignedBed) {
        assignedBed.available = "false";
      }

      // Update room status based on beds availability
      const anyAvailable = roomDoc.beds.some(b => b.available === "true");
      roomDoc.status = anyAvailable ? 'available' : 'occupied';
      await roomDoc.save();

      // Update tenant with bedNumber
      if (assignedBed) {
        await Tenant.findByIdAndUpdate(tenant._id, { bedNumber: String(assignedBed.bedNumber) });
      }
    }
  } catch (e) {
    // non-fatal
    console.warn('Could not update room status:', e.message || e);
  }

  res.status(201).json({ message: "Tenant registered successfully", data: tenant });
});

export const getAllTenants = asyncHandler(async (req, res) => {
  const { branch, status, archived, page = 1, limit = 50 } = req.query;
  let filter = {};

  // If caller is admin (not super-admin) enforce their assigned branch
  if (req.user && req.user.role === 'admin') {
    filter.branch = req.user.branch;
  } else if (branch) {
    filter.branch = branch;
  }
  if (status) filter.status = status; // active, vacated

  if (archived === "only") {
    filter.isArchived = "true";
  } else if (archived !== "include") {
    filter.isArchived = "false";
  }

  const skip = (page - 1) * limit;
  const tenants = await Tenant.find(filter)
    .populate("branch", "name code")
    .populate("room", "number floor capacity")
    .skip(skip)
    .limit(Number(limit))
    .sort({ createdAt: -1 });

  const total = await Tenant.countDocuments(filter);

  res.json({
    data: tenants,
    meta: { page: Number(page), limit: Number(limit), total }
  });
});

export const getTenantById = asyncHandler(async (req, res) => {
  const tenant = await Tenant.findById(req.params.id)
    .populate("branch", "name code")
    .populate("room", "number floor capacity rentAmount status");

  if (!tenant) {
    return res.status(404).json({ message: "Tenant not found" });
  }

  // If caller is admin, ensure tenant belongs to their branch
  if (req.user && req.user.role === 'admin') {
    const userBranch = String(req.user.branch || '');
    const tenantBranch = String(tenant.branch || '');
    if (userBranch !== tenantBranch) return res.status(403).json({ message: 'Forbidden' });
  }

  res.json({ data: tenant });
});

export const updateTenant = asyncHandler(async (req, res) => {
  const { name, phone, email, idNumber, room } = req.body;

  // If caller provided a room identifier that isn't an ObjectId, try to resolve it
  let roomIdToUse = room;
  if (room && typeof room === 'string' && !mongoose.Types.ObjectId.isValid(room)) {
    // find tenant to get current branch
    const existingTenant = await Tenant.findById(req.params.id).populate('branch');
    const branchIdForSearch = existingTenant?.branch ? existingTenant.branch._id : null;
    const Room = (await import('../models/Room.js')).default;
    if (branchIdForSearch) {
      const existing = await Room.findOne({ branch: branchIdForSearch, number: String(room), isArchived: "false" });
      if (existing) roomIdToUse = existing._id;
      else {
        // try creating from config
        const HostelConfig = (await import('../models/HostelConfig.js')).default;
        const cfg = await HostelConfig.findOne();
        const cfgRoom = (cfg?.rooms || []).find(r => String(r.roomNumber) === String(room));
        if (cfgRoom) {
          const capacity = String(cfgRoom.sharingSize || 1);
          const pricing = (cfg.roomPricing || []).find(p => String(stringToNumber(p.sharingSize)) === String(capacity));
          const rentAmount = pricing ? String(stringToNumber(pricing.monthlyPrice || pricing.price || 0)) : String(stringToNumber(cfgRoom.rentAmount || 0));
          const newRoom = new Room({ branch: branchIdForSearch, number: String(room), floor: String(cfgRoom.floorNumber || 1), capacity, rentAmount, status: 'available', isArchived: "false" });
          await newRoom.save();
          roomIdToUse = newRoom._id;
        }
      }
    }
  }

  const tenantDoc = await Tenant.findById(req.params.id);
  if (!tenantDoc) return res.status(404).json({ message: "Tenant not found" });

  const previousRoom = tenantDoc.room;
  const previousBranch = tenantDoc.branch;
  const prevBed = tenantDoc.bedNumber;

  // Update basic fields
  tenantDoc.name = name !== undefined ? name : tenantDoc.name;
  tenantDoc.phone = phone !== undefined ? phone : tenantDoc.phone;
  tenantDoc.email = email !== undefined ? email : tenantDoc.email;
  tenantDoc.idNumber = idNumber !== undefined ? idNumber : tenantDoc.idNumber;

  // If room change requested
  if (roomIdToUse && String(roomIdToUse) !== String(previousRoom)) {
    const RoomModel = (await import('../models/Room.js')).default;

    // Free previous bed if present
    try {
      const oldRoom = await RoomModel.findById(previousRoom);
      if (oldRoom && Array.isArray(oldRoom.beds) && prevBed) {
        const bedOld = oldRoom.beds.find(b => String(b.bedNumber) === String(prevBed));
        if (bedOld) { bedOld.available = "true"; bedOld.toBeVacated = "false"; }
        const anyAvailableOld = oldRoom.beds.some(b => b.available === "true");
        oldRoom.status = anyAvailableOld ? 'available' : 'occupied';
        await oldRoom.save();
      }
    } catch (err) { console.warn('Could not free previous bed on room change', err.message || err); }

    // Assign bed in new room
    try {
      const newRoom = await RoomModel.findById(roomIdToUse);
      if (newRoom) {
        if (!Array.isArray(newRoom.beds) || newRoom.beds.length === 0) {
          newRoom.beds = Array.from({ length: Number(newRoom.capacity || 1) }, (_, i) => ({ bedNumber: String(i + 1), available: "true", toBeVacated: "false" }));
        }
        const requestedBed = req.body.bedNumber;
        let assigned = null;
        if (requestedBed) assigned = newRoom.beds.find(b => String(b.bedNumber) === String(requestedBed) && b.available === "true");
        if (!assigned) assigned = newRoom.beds.find(b => b.available === "true");
        if (assigned) { assigned.available = "false"; tenantDoc.bedNumber = String(assigned.bedNumber); }
        const anyAvailable = newRoom.beds.some(b => b.available === "true");
        newRoom.status = anyAvailable ? 'available' : 'occupied';
        await newRoom.save();
      }
    } catch (err) { console.warn('Could not assign bed in new room', err.message || err); }

    // push change history
    tenantDoc.changeHistory = tenantDoc.changeHistory || [];
    tenantDoc.changeHistory.push({ previousRoom, previousBranch, newRoom: roomIdToUse, newBranch: tenantDoc.branch, reason: req.body.reason || 'Admin update', changedAt: new Date(), approvedBy: req.user.id });

    tenantDoc.room = roomIdToUse;
  }

  await tenantDoc.save();
  const populated = await Tenant.findById(tenantDoc._id).populate('branch', 'name code').populate('room', 'number floor capacity');
  res.json({ message: "Tenant updated successfully", data: populated });
});

export const vacateTenant = asyncHandler(async (req, res) => {
  const { checkOutDate } = req.body;

  const tenant = await Tenant.findByIdAndUpdate(
    req.params.id,
    { status: "vacated", checkOutDate: checkOutDate || new Date() },
    { new: true }
  )
    .populate("branch", "name code")
    .populate("room", "number floor");

  if (!tenant) {
    return res.status(404).json({ message: "Tenant not found" });
  }

  // Free the bed inside the room if tenant had one
  try {
    const roomDoc = await Room.findById(tenant.room);
    if (roomDoc && Array.isArray(roomDoc.beds) && tenant.bedNumber) {
      const bed = roomDoc.beds.find(b => String(b.bedNumber) === String(tenant.bedNumber));
      if (bed) {
        bed.available = "true";
        bed.toBeVacated = "false";
      }
      // Update room status based on remaining beds
      const anyAvailable = roomDoc.beds.some(b => b.available === "true");
      roomDoc.status = anyAvailable ? 'available' : 'occupied';
      await roomDoc.save();
    }
  } catch (err) {
    console.warn('Could not free bed during vacate:', err.message || err);
  }

  res.json({ message: "Tenant vacated successfully", data: tenant });
});

export const archiveTenant = asyncHandler(async (req, res) => {
  const tenant = await Tenant.findByIdAndUpdate(
    req.params.id,
    { isArchived: "true" },
    { new: true }
  ).populate("branch", "name code");

  if (!tenant) {
    return res.status(404).json({ message: "Tenant not found" });
  }

  res.json({ message: "Tenant archived successfully", data: tenant });
});

export default {
  createTenant,
  getAllTenants,
  getTenantById,
  updateTenant,
  vacateTenant,
  archiveTenant
};
