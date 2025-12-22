import Branch from "../models/Branch.js";
import Room from "../models/Room.js";
import Tenant from "../models/Tenant.js";
import HostelConfig from "../models/HostelConfig.js";
import Rent from "../models/Rent.js";
import { stringToNumber } from "../utils/stringCoercion.js";

// Get all rooms in a branch (with occupancy status)
export const getRoomsByBranch = async (branchId, filters = {}) => {
  const query = { branch: branchId, isArchived: "false" };
  if (filters.status) query.status = filters.status;
  if (filters.floor) query.floor = filters.floor;

  const rooms = await Room.find(query)
    .populate("branch", "name code")
    .sort({ floor: 1, number: 1 });

  return rooms;
};

// Get room by number in a branch (auto-fetch for UI)
export const getRoomByNumberInBranch = async (branchId, roomNumber) => {
  const room = await Room.findOne({
    branch: branchId,
    number: roomNumber,
    isArchived: "false"
  }).populate("branch", "name code");

  return room;
};

// Get all tenants in a room
export const getTenantsByRoom = async (roomId) => {
  const tenants = await Tenant.find({
    room: roomId,
    status: "active",
    isArchived: "false"
  })
    .populate("branch", "name code")
    .populate("room", "number floor capacity rentAmount")
    .select("_id name phone email idNumber room branch");

  return tenants;
};

// Get all tenants in a branch
export const getTenantsByBranch = async (branchId, filters = {}) => {
  const query = { branch: branchId, isArchived: "false" };
  if (filters.status) query.status = filters.status;

  const tenants = await Tenant.find(query)
    .populate("branch", "name code")
    .populate("room", "number floor capacity rentAmount")
    .sort({ createdAt: -1 });

  return tenants;
};

// Get branch configuration with pricing
export const getBranchConfiguration = async (branchId) => {
  const config = await HostelConfig.findOne();

  if (!config) {
    // Return default empty config instead of throwing error
    return {
      roomPricing: [],
      maintenanceCharges: "0",
      termsAndConditions: "",
      vacateTerms: ""
    };
  }

  return {
    roomPricing: config.roomPricing,
    maintenanceCharges: config.maintenanceCharges,
    termsAndConditions: config.termsAndConditions,
    vacateTerms: config.vacateTerms
  };
};

// Calculate payment amount with auto-charges
export const calculatePaymentAmount = async (branchId, tenantId, roomId, forMonth) => {
  // Get room details for base rent
  const room = await Room.findById(roomId);
  if (!room) throw new Error("Room not found");

  // Get existing rent for this month
  let rent = await Rent.findOne({
    tenant: tenantId,
    room: roomId,
    month: forMonth,
    isArchived: "false"
  });

  // If rent record doesn't exist, create it on the fly
  if (!rent) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) throw new Error("Tenant not found");

    const rentAmount = stringToNumber(tenant.rentAmount) > 0
      ? tenant.rentAmount
      : room.rentAmount;

    // Default due date: 5th of the month
    const [year, month] = forMonth.split('-');
    const dueDate = new Date(Number(year), Number(month) - 1, 5);

    rent = new Rent({
      branch: branchId,
      tenant: tenantId,
      room: roomId,
      month: forMonth,
      amount: String(rentAmount),
      dueDate: dueDate,
      paid: "false",
      isArchived: "false"
    });

    await rent.save();
  }

  // Get config for maintenance charges
  const config = await HostelConfig.findOne();

  // Calculate delay charges if due date has passed
  const now = new Date();
  let delayCharges = 0;

  const rentAmountNum = stringToNumber(rent.amount || 0);
  const paidFlag = String(rent.paid) === "true";

  if (rent.dueDate && now > rent.dueDate && !paidFlag) {
    // Calculate days late
    const daysLate = Math.floor((now - rent.dueDate) / (1000 * 60 * 60 * 24));
    // Assume 0.05% per day late charge of rent (customize as needed)
    const delayChargePercentage = 0.05;
    if (daysLate > 0) {
      delayCharges = Math.round(rentAmountNum * delayChargePercentage * daysLate);
    }
  }

  const maintenanceCharges = stringToNumber(config?.maintenanceCharges || 0);

  const totalAmount = rentAmountNum + delayCharges + maintenanceCharges;

  return {
    baseAmount: rentAmountNum,
    delayCharges,
    maintenanceCharges,
    totalAmount,
    rentId: rent._id,
    dueDate: rent.dueDate
  };
};

// Get floor list in a branch
export const getFloorsByBranch = async (branchId) => {
  const floors = await Room.find({ branch: branchId, isArchived: "false" }).distinct("floor");

  // Sort numerically/alphabetically
  floors.sort((a, b) => {
    const numA = Number(a);
    const numB = Number(b);
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return String(a).localeCompare(String(b));
  });

  return floors;
};

// Get branch summary (total rooms, occupancy, etc.)
export const getBranchSummary = async (branchId) => {
  // Compute based on beds if available on room documents
  const rooms = await Room.find({ branch: branchId, isArchived: "false" }).select("capacity beds status");
  let totalRooms = rooms.length;
  let maintenanceRooms = 0;
  let totalBeds = 0;
  let occupiedBeds = 0;

  for (const r of rooms) {
    if (String(r.status) === 'maintenance') maintenanceRooms++;
    if (Array.isArray(r.beds) && r.beds.length) {
      totalBeds += r.beds.length;
      occupiedBeds += r.beds.filter(b => String(b.available) === 'false').length;
    } else {
      const cap = Number(r.capacity || 1);
      totalBeds += cap;
      // infer occupied by status
      if (String(r.status) === 'occupied') occupiedBeds += cap;
    }
  }

  const activeTenants = await Tenant.countDocuments({ branch: branchId, status: "active", isArchived: "false" });

  return {
    totalRooms,
    maintenanceRooms,
    totalBeds,
    occupiedBeds,
    availableBeds: totalBeds - occupiedBeds,
    activeTenants
  };
};

export default {
  getRoomsByBranch,
  getRoomByNumberInBranch,
  getTenantsByRoom,
  getTenantsByBranch,
  getBranchConfiguration,
  calculatePaymentAmount,
  getFloorsByBranch,
  getBranchSummary
};
