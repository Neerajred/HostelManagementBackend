import Tenant from "../models/Tenant.js";
import User from "../models/User.js";
import Room from "../models/Room.js";
import Rent from "../models/Rent.js";
import HostelConfig from "../models/HostelConfig.js";
import Complaint from "../models/Complaint.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { z } from "zod";
import { notify } from "../config/notifier.js";
import { stringToNumber } from "../utils/stringCoercion.js";

const RegisterSchema = z.object({
  branch: z.string().min(1),
  room: z.string().min(1),
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  idNumber: z.string().optional(),
  checkInDate: z.string().optional()
});

const VacateSchema = z.object({
  tenantId: z.string().min(1),
  checkOutDate: z.string().optional()
});

const pagify = (req) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  return { page, limit, skip: (page - 1) * limit };
};
const applyArchived = (q, a) => (a === "only" ? { ...q, isArchived: "true" } : a === "include" ? q : { ...q, isArchived: "false" });

// ==================== EXISTING METHODS (KEEP FOR BACKWARD COMPATIBILITY) ====================

export const registerTenant = async (req, res) => {
  const parse = RegisterSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ errors: parse.error.flatten() });

  const room = await Room.findById(parse.data.room);
  if (!room) return res.status(404).json({ message: "Room not found" });
  if (room.status !== "available") {
    return res.status(400).json({ message: `Room is not available (status=${room.status})` });
  }

  const tenant = await Tenant.create({
    ...parse.data,
    checkInDate: parse.data.checkInDate ? new Date(parse.data.checkInDate) : new Date()
  });

  room.status = "occupied";
  await room.save();

  res.status(201).json(tenant);
};

// enhance: assign bed in room when tenant registers
export const registerTenantWithBed = async (req, res) => {
  const parse = RegisterSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ errors: parse.error.flatten() });

  const room = await Room.findById(parse.data.room);
  if (!room) return res.status(404).json({ message: "Room not found" });
  if (room.status !== "available" && (!Array.isArray(room.beds) || !room.beds.some(b => b.available === "true"))) {
    return res.status(400).json({ message: `Room is not available (status=${room.status})` });
  }

  const tenant = await Tenant.create({
    ...parse.data,
    checkInDate: parse.data.checkInDate ? new Date(parse.data.checkInDate) : new Date()
  });

  // initialize beds if missing
  if (!Array.isArray(room.beds) || room.beds.length === 0) {
    room.beds = Array.from({ length: Number(room.capacity || 1) }, (_, i) => ({ bedNumber: String(i + 1), available: "true", toBeVacated: "false" }));
  }

  // assign first available bed
  const requestedBed = req.body.bedNumber;
  let assigned = null;
  if (requestedBed) {
    assigned = room.beds.find(b => String(b.bedNumber) === String(requestedBed) && b.available === "true");
  }
  if (!assigned) {
    assigned = room.beds.find(b => b.available === "true");
  }
  if (assigned) {
    assigned.available = "false";
    // save bed assignment
    await room.save();
    await Tenant.findByIdAndUpdate(tenant._id, { bedNumber: String(assigned.bedNumber) });
  }

  // Update room status
  const anyAvailable = room.beds.some(b => b.available === "true");
  room.status = anyAvailable ? 'available' : 'occupied';
  await room.save();

  res.status(201).json(tenant);
};

export const vacateTenant = async (req, res) => {
  const parse = VacateSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ errors: parse.error.flatten() });

  const tenant = await Tenant.findById(parse.data.tenantId);
  if (!tenant) return res.status(404).json({ message: "Tenant not found" });
  if (tenant.status === "vacated") return res.status(400).json({ message: "Already vacated" });

  tenant.status = "vacated";
  tenant.checkOutDate = parse.data.checkOutDate ? new Date(parse.data.checkOutDate) : new Date();
  await tenant.save();

  const room = await Room.findById(tenant.room);
  if (room) {
    // free the bed if assigned
    if (Array.isArray(room.beds) && tenant.bedNumber) {
      const bed = room.beds.find(b => String(b.bedNumber) === String(tenant.bedNumber));
      if (bed) { bed.available = "true"; bed.toBeVacated = "false"; }
    }
    // update room status based on bed availability
    const anyAvailable = Array.isArray(room.beds) ? room.beds.some(b => b.available === "true") : true;
    room.status = anyAvailable ? 'available' : 'occupied';
    await room.save();
  }

  // Notify
  await notify("tenant.vacated", {
    tenantId: String(tenant._id),
    name: tenant.name,
    room: String(tenant.room),
    branch: String(tenant.branch),
    checkOutDate: tenant.checkOutDate
  });

  res.json({ message: "Tenant vacated", tenant });
};

export const listTenants = async (req, res) => {
  const { branch, status, archived } = req.query;
  const q = {};
  if (branch) q.branch = branch;
  if (status) q.status = status;

  const q2 = applyArchived(q, archived);
  const { page, limit, skip } = pagify(req);

  const [data, total] = await Promise.all([
    Tenant.find(q2).populate("room branch").sort({ createdAt: -1 }).skip(skip).limit(limit),
    Tenant.countDocuments(q2)
  ]);

  res.json({ data, meta: { page, limit, total } });
};

// ==================== NEW TENANT-SPECIFIC ENDPOINTS ====================

export const getTenantProfile = asyncHandler(async (req, res) => {
  // Tenant JWT contains tenantId directly
  const tenantId = req.user.tenantId;

  if (!tenantId) {
    return res.status(403).json({ message: "Tenant ID not found in token" });
  }

  const tenant = await Tenant.findById(tenantId)
    .populate("branch", "name code address")
    .populate("room", "number floor capacity rentAmount status");

  if (!tenant) {
    return res.status(404).json({ message: "Tenant profile not found" });
  }

  res.json({ data: tenant });
});

export const updateTenantProfile = asyncHandler(async (req, res) => {
  const { phone, name } = req.body;
  const tenantId = req.user.tenantId;

  if (!tenantId) {
    return res.status(403).json({ message: "Tenant ID not found in token" });
  }

  const tenant = await Tenant.findByIdAndUpdate(
    tenantId,
    { phone, name },
    { new: true }
  );

  if (!tenant) {
    return res.status(404).json({ message: "Tenant not found" });
  }

  res.json({ message: "Profile updated", data: tenant });
});

export const getTenantRents = asyncHandler(async (req, res) => {
  const tenantId = req.user.tenantId;

  if (!tenantId) {
    return res.status(403).json({ message: "Tenant ID not found in token" });
  }

  const { paid, page = 1, limit = 50 } = req.query;
  let filter = { tenant: tenantId };

  if (paid !== undefined) filter.paid = paid === "true";

  const skip = (page - 1) * limit;
  const rents = await Rent.find(filter)
    .populate("branch", "name code")
    .populate("room", "number floor rentAmount")
    .skip(skip)
    .limit(Number(limit))
    .sort({ dueDate: -1 });

  const total = await Rent.countDocuments(filter);

  res.json({
    data: rents,
    meta: { page: Number(page), limit: Number(limit), total }
  });
});

export const getRentDetails = asyncHandler(async (req, res) => {
  const tenantId = req.user.tenantId;

  const rent = await Rent.findById(req.params.rentId)
    .populate("branch", "name code")
    .populate("room", "number floor rentAmount");

  if (!rent || rent.tenant.toString() !== tenantId.toString()) {
    return res.status(403).json({ message: "Unauthorized" });
  }

  res.json({ data: rent });
});

export const getHostelConfiguration = asyncHandler(async (req, res) => {
  const config = await HostelConfig.findOne()
    .select("hostelName branchName roomPricing termsAndConditions vacateTerms maintenanceCharges");

  if (!config) {
    return res.status(404).json({ message: "Configuration not found" });
  }

  res.json({ data: config });
});

// Request vacate (tenant-facing)
export const requestVacate = asyncHandler(async (req, res) => {
  const { checkOutDate } = req.body;
  const tenantId = req.user.tenantId;

  if (!tenantId) return res.status(403).json({ message: 'Tenant ID not found in token' });

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) return res.status(404).json({ message: 'Tenant not found' });
  if (tenant.status === 'vacated') return res.status(400).json({ message: 'Already vacated' });

  const requestedDate = checkOutDate ? new Date(checkOutDate) : null;
  if (!requestedDate) return res.status(400).json({ message: 'checkOutDate is required' });

  // Ensure at least 15 days notice
  const min = new Date(); min.setDate(min.getDate() + 15);
  if (requestedDate < min) return res.status(400).json({ message: 'Check-out date must be at least 15 days from today to be eligible for deposit refund' });

  tenant.checkOutDate = requestedDate;
  await tenant.save();

  res.json({ message: 'Vacate requested', data: tenant });
});

export const getTermsAndConditions = asyncHandler(async (req, res) => {
  const config = await HostelConfig.findOne()
    .select("termsAndConditions vacateTerms maintenanceCharges");

  if (!config) {
    return res.status(404).json({ message: "Configuration not found" });
  }

  res.json({ data: config });
});

export const browseAvailableRooms = asyncHandler(async (req, res) => {
  const { branch } = req.query;

  let filter = { status: "available", isArchived: "false" };
  if (branch) filter.branch = branch;

  const rooms = await Room.find(filter)
    .populate("branch", "name code address")
    .sort({ floor: 1, number: 1 });

  // Enrich with pricing from config
  const config = await HostelConfig.findOne().select("roomPricing maintenanceCharges");
  const roomsWithPricing = rooms.map(room => ({
    ...room.toObject(),
    pricing: config?.roomPricing.find(p => String(stringToNumber(p.sharingSize)) === String(stringToNumber(room.capacity))),
    maintenanceCharges: config?.maintenanceCharges || "0"
  }));

  res.json({ data: roomsWithPricing });
});

// ==================== TENANT COMPLAINTS (TENANT-FACING) ====================

export const createTenantComplaint = asyncHandler(async (req, res) => {
  const tenantId = req.user.tenantId;
  const accountId = req.user.accountId;

  if (!tenantId) return res.status(403).json({ message: 'Tenant ID not found in token' });

  const { title, description, category, priority = 'medium', notes = '' } = req.body;
  if (!title || !description || !category) return res.status(400).json({ message: 'title, description and category are required' });

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) return res.status(404).json({ message: 'Tenant profile not found' });

  const complaint = new Complaint({
    branch: tenant.branch,
    tenant: tenant._id,
    room: tenant.room,
    title,
    description,
    category,
    priority,
    status: 'open',
    statusHistory: [{ status: 'open', changedAt: new Date(), changedBy: accountId, notes: `Created: ${notes}` }],
    createdBy: accountId
  });

  await complaint.save();

  res.status(201).json({ message: 'Complaint created', data: complaint });
});

export const getMyComplaints = asyncHandler(async (req, res) => {
  const tenantId = req.user.tenantId;

  if (!tenantId) return res.status(403).json({ message: 'Tenant ID not found in token' });

  const complaints = await Complaint.find({ tenant: tenantId, isArchived: "false" }).populate('room', 'number floor').sort({ createdAt: -1 });
  res.json({ data: complaints });
});

export const getMyComplaintDetails = asyncHandler(async (req, res) => {
  const tenantId = req.user.tenantId;

  if (!tenantId) return res.status(403).json({ message: 'Tenant ID not found in token' });

  const complaint = await Complaint.findById(req.params.complaintId).populate('room', 'number floor').populate('branch', 'name code');
  if (!complaint || complaint.tenant.toString() !== tenantId.toString()) return res.status(404).json({ message: 'Complaint not found' });
  res.json({ data: complaint });
});
