import Branch from "../models/Branch.js";
import Room from "../models/Room.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import User from "../models/User.js";

// ==================== BRANCH MANAGEMENT ====================

export const createBranch = asyncHandler(async (req, res) => {
  const { name, code, address, floors, sharingTypes, vacateNoticeDays, securityDeposit, termsAndConditions, preBookingAmount } = req.body;

  if (!name || !code) {
    return res.status(400).json({ message: "Branch name and code are required" });
  }

  const branch = new Branch({
    name,
    code,
    address,
    isArchived: "false",
    floors,
    sharingTypes,
    vacateNoticeDays,
    securityDeposit,
    termsAndConditions,
    preBookingAmount
  });
  await branch.save();

  res.status(201).json({ message: "Branch created successfully", data: branch });
});

export const getAllBranches = asyncHandler(async (req, res) => {
  const { archived } = req.query; // "only", "include", or not specified
  let filter = {};

  if (archived === "only") {
    filter.isArchived = true;
  } else if (archived !== "include") {
    filter.isArchived = false; // default: only active
  }

  const branches = await Branch.find(filter).sort({ createdAt: -1 });
  res.json({ data: branches, count: branches.length });
});

export const getBranchById = asyncHandler(async (req, res) => {
  const branch = await Branch.findById(req.params.id);

  if (!branch) {
    return res.status(404).json({ message: "Branch not found" });
  }

  res.json({ data: branch });
});

export const updateBranch = asyncHandler(async (req, res) => {
  const { name, code, address, floors, sharingTypes, vacateNoticeDays, securityDeposit, termsAndConditions, preBookingAmount } = req.body;
  const branch = await Branch.findByIdAndUpdate(
    req.params.id,
    { name, code, address, floors, sharingTypes, vacateNoticeDays, securityDeposit, termsAndConditions, preBookingAmount },
    { new: true, runValidators: true }
  );

  if (!branch) {
    return res.status(404).json({ message: "Branch not found" });
  }

  res.json({ message: "Branch updated successfully", data: branch });
});

export const archiveBranch = asyncHandler(async (req, res) => {
  const branch = await Branch.findByIdAndUpdate(
    req.params.id,
    { isArchived: "true" },
    { new: true }
  );

  if (!branch) {
    return res.status(404).json({ message: "Branch not found" });
  }

  res.json({ message: "Branch archived successfully", data: branch });
});

// Assign an admin user to this branch
export const assignAdminToBranch = asyncHandler(async (req, res) => {
  const branchId = req.params.id;
  const { userId } = req.body;

  if (!userId) return res.status(400).json({ message: 'userId is required' });

  const branch = await Branch.findById(branchId);
  if (!branch) return res.status(404).json({ message: 'Branch not found' });

  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ message: 'User not found' });

  // Make the user an admin if they are not already
  if (user.role !== 'admin' && user.role !== 'super-admin') {
    user.role = 'admin';
  }

  user.branch = branch._id;
  await user.save();

  res.json({ message: 'Admin assigned to branch', data: { user, branch } });
});

export default {
  createBranch,
  getAllBranches,
  getBranchById,
  updateBranch,
  archiveBranch,
  assignAdminToBranch
};

