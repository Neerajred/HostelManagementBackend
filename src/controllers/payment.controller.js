import Payment from "../models/Payment.js";
import Rent from "../models/Rent.js";
import Tenant from "../models/Tenant.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import * as branchService from "../services/branchService.js";
import { stringToNumber } from "../utils/stringCoercion.js";

// ==================== PAYMENT CALCULATION & CREATION ====================

// Get payment preview (what will be charged)
export const getPaymentPreview = asyncHandler(async (req, res) => {
  const { tenantId, roomId, forMonth } = req.query;
  const branchId = req.branchContext.branchId;

  if (!tenantId || !roomId || !forMonth) {
    return res.status(400).json({ message: "tenantId, roomId, and forMonth are required" });
  }

  const preview = await branchService.calculatePaymentAmount(branchId, tenantId, roomId, forMonth);

  res.json({
    data: {
      baseAmount: preview.baseAmount,
      delayCharges: preview.delayCharges,
      maintenanceCharges: preview.maintenanceCharges,
      totalAmount: preview.totalAmount,
      dueDate: preview.dueDate,
      breakdown: [
        { type: "base_rent", description: "Base Rent Amount", amount: preview.baseAmount },
        ...(preview.delayCharges > 0 ? [{ type: "delay", description: "Late Payment Charges", amount: preview.delayCharges }] : []),
        ...(preview.maintenanceCharges > 0 ? [{ type: "maintenance", description: "Maintenance Charges", amount: preview.maintenanceCharges }] : [])
      ]
    }
  });
});

// Create payment record
export const createPayment = asyncHandler(async (req, res) => {
  const { tenantId, roomId, forMonth, paymentMode, amountPaid = null, notes = "" } = req.body;
  const branchId = req.branchContext.branchId;

  if (!tenantId || !roomId || !forMonth || !paymentMode) {
    return res.status(400).json({ message: "tenantId, roomId, forMonth, and paymentMode are required" });
  }

  if (!["cash", "online"].includes(paymentMode)) {
    return res.status(400).json({ message: "paymentMode must be 'cash' or 'online'" });
  }

  // Check for duplicate payment
  const existingPayment = await Payment.findOne({
    tenant: tenantId,
    forMonth: forMonth,
    status: { $in: ["completed", "pending"] }, // Prevent duplicates if completed or pending
    isArchived: "false"
  });

  if (existingPayment) {
    return res.status(400).json({
      message: `Payment for month ${forMonth} already exists (Status: ${existingPayment.status}).`
    });
  }

  // Validate joining date
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) {
    return res.status(404).json({ message: "Tenant not found" });
  }

  const joiningMonth = new Date(tenant.checkInDate).toISOString().slice(0, 7); // Format: YYYY-MM
  if (forMonth < joiningMonth) {
    return res.status(400).json({
      message: `Cannot pay rent for ${forMonth}. You joined in ${joiningMonth}.`
    });
  }

  // Calculate amounts
  const preview = await branchService.calculatePaymentAmount(branchId, tenantId, roomId, forMonth);

  // Create payment record
  const payment = new Payment({
    branch: branchId,
    tenant: tenantId,
    room: roomId,
    rent: preview.rentId,
    forMonth,
    dueDate: preview.dueDate,

    baseAmount: String(preview.baseAmount),
    delayCharges: String(preview.delayCharges),
    maintenanceCharges: String(preview.maintenanceCharges),
    totalAmount: String(preview.totalAmount),

    chargesApplied: [
      { type: "base_rent", description: "Base Rent", amount: preview.baseAmount },
      ...(preview.delayCharges > 0 ? [{ type: "delay_charges", description: "Late Payment Charges", amount: preview.delayCharges }] : []),
      ...(preview.maintenanceCharges > 0 ? [{ type: "maintenance", description: "Maintenance Charges", amount: preview.maintenanceCharges }] : [])
    ],

    paymentMode,
    status: amountPaid !== null ? (amountPaid >= preview.totalAmount ? "completed" : "partial") : "completed",
    amountPaid: String(amountPaid !== null ? amountPaid : preview.totalAmount),
    paidAt: new Date(),
    notes,
    createdBy: req.user.id
  });

  await payment.save();

  // If full payment, mark rent as paid
  if (payment.status === "completed") {
    await Rent.findByIdAndUpdate(preview.rentId, { paid: "true", paidAt: new Date() });
  }

  await payment.populate([
    { path: "tenant", select: "name email phone" },
    { path: "room", select: "number floor" }
  ]);

  res.status(201).json({
    message: "Payment record created",
    data: payment
  });
});

// ==================== CHARGE MANAGEMENT ====================

// Remove specific charges from payment
export const removeCharge = asyncHandler(async (req, res) => {
  const { paymentId } = req.params;
  const { chargeType, reason } = req.body;

  if (!chargeType || !reason) {
    return res.status(400).json({ message: "chargeType and reason are required" });
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    return res.status(404).json({ message: "Payment not found" });
  }

  // Find the charge to remove
  const chargeIndex = payment.chargesApplied.findIndex(c => c.type === chargeType);
  if (chargeIndex === -1) {
    return res.status(400).json({ message: `Charge type '${chargeType}' not found` });
  }

  const removedCharge = payment.chargesApplied[chargeIndex];

  // Move to chargesRemoved
  payment.chargesRemoved.push({
    ...removedCharge,
    removedReason: reason
  });

  // Remove from chargesApplied
  payment.chargesApplied.splice(chargeIndex, 1);

  // Recalculate totalAmount
  const newTotal = payment.chargesApplied.reduce((sum, c) => sum + c.amount, 0);
  payment.totalAmount = String(newTotal);

  // Update specific charge fields
  if (chargeType === "delay_charges") payment.delayCharges = "0";
  if (chargeType === "maintenance") payment.maintenanceCharges = "0";

  payment.updatedBy = req.user.id;
  await payment.save();

  res.json({
    message: `Charge '${chargeType}' removed`,
    data: payment
  });
});

// Add additional charges
export const addCharge = asyncHandler(async (req, res) => {
  const { paymentId } = req.params;
  const { chargeType, description, amount } = req.body;

  if (!chargeType || !amount || amount <= 0) {
    return res.status(400).json({ message: "chargeType and valid amount are required" });
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    return res.status(404).json({ message: "Payment not found" });
  }

  // Add new charge
  payment.chargesApplied.push({
    type: chargeType,
    description: description || chargeType,
    amount: Number(amount)
  });

  payment.otherCharges = String(stringToNumber(payment.otherCharges) + amount);
  payment.totalAmount = String(stringToNumber(payment.baseAmount) + stringToNumber(payment.delayCharges) + stringToNumber(payment.maintenanceCharges) + stringToNumber(payment.otherCharges));
  payment.updatedBy = req.user.id;

  await payment.save();

  res.json({
    message: "Charge added",
    data: payment
  });
});

// ==================== PAYMENT STATUS & HISTORY ====================

// Get all payments for a branch
export const getPaymentsByBranch = asyncHandler(async (req, res) => {
  const { status, forMonth, tenant, page = 1, limit = 50 } = req.query;
  const branchId = req.branchContext.branchId;

  let filter = { branch: branchId, isArchived: "false" };
  if (status) filter.status = status;
  if (forMonth) filter.forMonth = forMonth;
  if (tenant) filter.tenant = tenant;

  const skip = (page - 1) * limit;
  const payments = await Payment.find(filter)
    .populate("tenant", "name email phone")
    .populate("room", "number floor")
    .skip(skip)
    .limit(Number(limit))
    .sort({ createdAt: -1 });

  const total = await Payment.countDocuments(filter);

  res.json({
    data: payments,
    meta: { page: Number(page), limit: Number(limit), total }
  });
});

// Get payment details
export const getPaymentDetails = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.paymentId)
    .populate("tenant", "name email phone room")
    .populate("room", "number floor capacity rentAmount")
    .populate("branch", "name code")
    .populate("createdBy", "name email")
    .populate("updatedBy", "name email");

  if (!payment) {
    return res.status(404).json({ message: "Payment not found" });
  }

  res.json({ data: payment });
});

// Mark payment as completed
export const markPaymentCompleted = asyncHandler(async (req, res) => {
  const { paymentId } = req.params;
  const { amountPaid, notes } = req.body;

  const payment = await Payment.findById(paymentId);
  if (!payment) {
    return res.status(404).json({ message: "Payment not found" });
  }

  payment.amountPaid = String(amountPaid || stringToNumber(payment.totalAmount));
  payment.status = stringToNumber(payment.amountPaid) >= stringToNumber(payment.totalAmount) ? "completed" : "partial";
  payment.paidAt = new Date();
  payment.adminNotes = notes || payment.adminNotes;
  payment.updatedBy = req.user.id;

  await payment.save();

  // If full payment, also mark rent as paid
  if (payment.status === "completed" && payment.rent) {
    await Rent.findByIdAndUpdate(payment.rent, { paid: "true", paidAt: new Date() });
  }

  res.json({
    message: "Payment marked as completed",
    data: payment
  });
});

// Get payment summary by tenant
export const getTenantPaymentHistory = asyncHandler(async (req, res) => {
  const { tenantId } = req.params;
  const branchId = req.branchContext.branchId;

  const payments = await Payment.find({
    branch: branchId,
    tenant: tenantId,
    isArchived: "false"
  })
    .populate("room", "number floor")
    .sort({ createdAt: -1 });

  const summary = {
    totalPayments: payments.length,
    completedPayments: payments.filter(p => p.status === "completed").length,
    pendingPayments: payments.filter(p => p.status === "pending").length,
    partialPayments: payments.filter(p => p.status === "partial").length,
    totalPaid: payments.reduce((sum, p) => sum + stringToNumber(p.amountPaid), 0),
    totalDue: payments.filter(p => p.status !== "completed").reduce((sum, p) => sum + (stringToNumber(p.totalAmount) - stringToNumber(p.amountPaid)), 0)
  };

  res.json({
    data: payments,
    summary
  });
});

export default {
  getPaymentPreview,
  createPayment,
  removeCharge,
  addCharge,
  getPaymentsByBranch,
  getPaymentDetails,
  markPaymentCompleted,
  getTenantPaymentHistory
};
