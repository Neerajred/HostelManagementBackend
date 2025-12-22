import express from "express";
import { auth } from "../middleware/auth.js";
import { extractBranchContext, validateBranchExists } from "../middleware/branchContext.js";
import * as paymentController from "../controllers/payment.controller.js";
import * as complaintController from "../controllers/complaint.controller.js";
import * as branchService from "../services/branchService.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

const router = express.Router();

// Protect all routes with JWT + admin role
router.use(auth("admin"));

// Extract branch context from query/body/header for all subroutes
router.use(extractBranchContext);
router.use(validateBranchExists);
import branchScope from "../middleware/branchScope.js";
// Enforce admin branch assignment (super-admin bypasses)
router.use(branchScope());

// ==================== BRANCH CONTEXT ENDPOINTS ====================

// Get branch summary and quick info
router.get("/info", asyncHandler(async (req, res) => {
  const summary = await branchService.getBranchSummary(req.branchContext.branchId);
  const floors = await branchService.getFloorsByBranch(req.branchContext.branchId);
  const config = await branchService.getBranchConfiguration(req.branchContext.branchId);

  res.json({
    data: {
      branch: req.branchContext.branch,
      summary,
      floors,
      config
    }
  });
}));

// Get rooms in branch
router.get("/rooms", asyncHandler(async (req, res) => {
  const { status, floor } = req.query;
  const rooms = await branchService.getRoomsByBranch(req.branchContext.branchId, { status, floor });
  res.json({ data: rooms });
}));

// Get room by number (quick lookup for UI)
router.get("/rooms/by-number/:roomNumber", asyncHandler(async (req, res) => {
  const room = await branchService.getRoomByNumberInBranch(
    req.branchContext.branchId,
    req.params.roomNumber
  );

  if (!room) {
    return res.status(404).json({ message: "Room not found in this branch" });
  }

  res.json({ data: room });
}));

// Get tenants in a specific room (for payment)
router.get("/rooms/:roomId/tenants", asyncHandler(async (req, res) => {
  const tenants = await branchService.getTenantsByRoom(req.params.roomId);
  res.json({ data: tenants });
}));

// Get all tenants in branch
router.get("/tenants", asyncHandler(async (req, res) => {
  const { status } = req.query;
  const tenants = await branchService.getTenantsByBranch(req.branchContext.branchId, { status });
  res.json({ data: tenants });
}));

// ==================== PAYMENT MANAGEMENT ====================

// Get payment preview before creating
router.get("/payments/preview", paymentController.getPaymentPreview);

// Create payment record
router.post("/payments", paymentController.createPayment);

// Get all payments in branch
router.get("/payments", paymentController.getPaymentsByBranch);

// Get payment details
router.get("/payments/:paymentId", paymentController.getPaymentDetails);

// Mark payment as completed
router.post("/payments/:paymentId/complete", paymentController.markPaymentCompleted);

// Manage charges on payment
router.post("/payments/:paymentId/remove-charge", paymentController.removeCharge);
router.post("/payments/:paymentId/add-charge", paymentController.addCharge);

// Get tenant payment history
router.get("/payments/tenant/:tenantId/history", paymentController.getTenantPaymentHistory);

// ==================== COMPLAINT MANAGEMENT ====================

// Create complaint
router.post("/complaints", complaintController.createComplaint);

// Get all complaints in branch
router.get("/complaints", complaintController.getComplaintsByBranch);

// Get tenant's complaints
router.get("/complaints/tenant/:tenantId", complaintController.getTenantComplaints);

// Get complaint details
router.get("/complaints/:complaintId", complaintController.getComplaintDetails);

// Update complaint status
router.patch("/complaints/:complaintId/status", complaintController.updateComplaintStatus);

// Add admin response to complaint
router.post("/complaints/:complaintId/respond", complaintController.addAdminResponse);

// Get complaint dashboard/summary
router.get("/complaints/dashboard/summary", complaintController.getComplaintSummary);

// Archive complaint
router.delete("/complaints/:complaintId", complaintController.archiveComplaint);

export default router;
