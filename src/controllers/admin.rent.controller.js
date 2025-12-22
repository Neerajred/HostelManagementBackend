import Rent from "../models/Rent.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

// ==================== RENT MANAGEMENT ====================

export const createRent = asyncHandler(async (req, res) => {
  const { branch, tenant, room, month, amount, dueDate, notes } = req.body;

  if (!branch || !tenant || !room || !month || !amount) {
    return res.status(400).json({ message: "Branch, tenant, room, month, and amount are required" });
  }

  const rent = new Rent({
    branch,
    tenant,
    room,
    month,
    amount,
    dueDate,
    paid: "false",
    notes,
    isArchived: "false"
  });

  await rent.save();
  res.status(201).json({ message: "Rent record created", data: rent });
});

export const getAllRents = asyncHandler(async (req, res) => {
  const { branch, tenant, month, paid, archived, page = 1, limit = 50 } = req.query;
  let filter = {};

  if (branch) filter.branch = branch;
  if (tenant) filter.tenant = tenant;
  if (month) filter.month = month;
  if (paid !== undefined) filter.paid = paid === "true" ? "true" : "false";

  if (archived === "only") {
    filter.isArchived = "true";
  } else if (archived !== "include") {
    filter.isArchived = "false";
  }

  const skip = (page - 1) * limit;
  const rents = await Rent.find(filter)
    .populate("branch", "name code")
    .populate("tenant", "name email phone")
    .populate("room", "number floor")
    .skip(skip)
    .limit(Number(limit))
    .sort({ dueDate: -1 });

  const total = await Rent.countDocuments(filter);

  res.json({
    data: rents,
    meta: { page: Number(page), limit: Number(limit), total }
  });
});

export const getRentById = asyncHandler(async (req, res) => {
  const rent = await Rent.findById(req.params.id)
    .populate("branch", "name code")
    .populate("tenant", "name email phone")
    .populate("room", "number floor rentAmount");

  if (!rent) {
    return res.status(404).json({ message: "Rent record not found" });
  }

  res.json({ data: rent });
});

export const updateRent = asyncHandler(async (req, res) => {
  const { amount, dueDate, notes } = req.body;

  const rent = await Rent.findByIdAndUpdate(
    req.params.id,
    { amount, dueDate, notes },
    { new: true, runValidators: true }
  )
    .populate("branch", "name code")
    .populate("tenant", "name email")
    .populate("room", "number");

  if (!rent) {
    return res.status(404).json({ message: "Rent record not found" });
  }

  res.json({ message: "Rent updated successfully", data: rent });
});

export const markRentAsPaid = asyncHandler(async (req, res) => {
  const { paidAt } = req.body;

  const rent = await Rent.findByIdAndUpdate(
    req.params.id,
    { paid: "true", paidAt: paidAt || new Date() },
    { new: true }
  )
    .populate("branch", "name code")
    .populate("tenant", "name email")
    .populate("room", "number");

  if (!rent) {
    return res.status(404).json({ message: "Rent record not found" });
  }

  res.json({ message: "Rent marked as paid", data: rent });
});

export const markRentAsUnpaid = asyncHandler(async (req, res) => {
  const rent = await Rent.findByIdAndUpdate(
    req.params.id,
    { paid: "false", paidAt: null },
    { new: true }
  )
    .populate("branch", "name code")
    .populate("tenant", "name email")
    .populate("room", "number");

  if (!rent) {
    return res.status(404).json({ message: "Rent record not found" });
  }

  res.json({ message: "Rent marked as unpaid", data: rent });
});

export const archiveRent = asyncHandler(async (req, res) => {
  const rent = await Rent.findByIdAndUpdate(
    req.params.id,
    { isArchived: "true" },
    { new: true }
  );

  if (!rent) {
    return res.status(404).json({ message: "Rent record not found" });
  }

  res.json({ message: "Rent record archived", data: rent });
});

export default {
  createRent,
  getAllRents,
  getRentById,
  updateRent,
  markRentAsPaid,
  markRentAsUnpaid,
  archiveRent
};
