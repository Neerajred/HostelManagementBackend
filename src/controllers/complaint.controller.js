import Complaint from "../models/Complaint.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

// ==================== COMPLAINT CREATION & MANAGEMENT ====================

// Create complaint
export const createComplaint = asyncHandler(async (req, res) => {
  const { tenantId, roomId, title, description, category, priority = "medium", notes = "" } = req.body;
  const branchId = req.branchContext.branchId;

  if (!tenantId || !roomId || !title || !description || !category) {
    return res.status(400).json({ message: "tenantId, roomId, title, description, and category are required" });
  }

  const validCategories = ["maintenance", "cleanliness", "noise", "utilities", "safety", "food", "other"];
  if (!validCategories.includes(category)) {
    return res.status(400).json({ message: `category must be one of: ${validCategories.join(", ")}` });
  }

  const complaint = new Complaint({
    branch: branchId,
    tenant: tenantId,
    room: roomId,
    title,
    description,
    category,
    priority,
    status: "open",
    statusHistory: [
      {
        status: "open",
        changedAt: new Date(),
        changedBy: req.user.id,
        notes: `Created: ${notes}`
      }
    ],
    createdBy: req.user.id
  });

  await complaint.save();

  res.status(201).json({
    message: "Complaint created",
    data: await complaint.populate("tenant", "name email phone").populate("room", "number floor")
  });
});

// Get all complaints in branch
export const getComplaintsByBranch = asyncHandler(async (req, res) => {
  const { status, priority, category, page = 1, limit = 50 } = req.query;
  const branchId = req.branchContext.branchId;

  let filter = { branch: branchId, isArchived: "false" };
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (category) filter.category = category;

  const skip = (page - 1) * limit;
  const complaints = await Complaint.find(filter)
    .populate("tenant", "name email phone")
    .populate("room", "number floor")
    .populate("statusHistory.changedBy", "name email")
    .skip(skip)
    .limit(Number(limit))
    .sort({ priority: -1, createdAt: -1 }); // High priority first

  const total = await Complaint.countDocuments(filter);

  res.json({
    data: complaints,
    meta: { page: Number(page), limit: Number(limit), total }
  });
});

// Get tenant's complaints
export const getTenantComplaints = asyncHandler(async (req, res) => {
  const { tenantId } = req.params;
  const branchId = req.branchContext.branchId;

  const complaints = await Complaint.find({
    branch: branchId,
    tenant: tenantId,
    isArchived: "false"
  })
    .populate("room", "number floor")
    .sort({ createdAt: -1 });

  res.json({ data: complaints });
});

// Get complaint details
export const getComplaintDetails = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findById(req.params.complaintId)
    .populate("tenant", "name email phone")
    .populate("room", "number floor")
    .populate("branch", "name code")
    .populate("statusHistory.changedBy", "name email")
    .populate("respondedBy", "name email")
    .populate("resolvedBy", "name email");

  if (!complaint) {
    return res.status(404).json({ message: "Complaint not found" });
  }

  res.json({ data: complaint });
});

// ==================== COMPLAINT STATUS UPDATES ====================

// Update complaint status
export const updateComplaintStatus = asyncHandler(async (req, res) => {
  const { complaintId } = req.params;
  const { newStatus, notes = "" } = req.body;

  const validStatuses = ["open", "in-progress", "resolved", "rejected"];
  if (!validStatuses.includes(newStatus)) {
    return res.status(400).json({ message: `newStatus must be one of: ${validStatuses.join(", ")}` });
  }

  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    return res.status(404).json({ message: "Complaint not found" });
  }

  const previousStatus = complaint.status;
  complaint.status = newStatus;

  // Add status history entry
  complaint.statusHistory.push({
    status: newStatus,
    changedAt: new Date(),
    changedBy: req.user.id,
    notes: notes || `Changed from ${previousStatus} to ${newStatus}`
  });

  // If resolving, set resolution details
  if (newStatus === "resolved") {
    complaint.resolutionNotes = notes;
    complaint.resolvedAt = new Date();
    complaint.resolvedBy = req.user.id;
  }

  complaint.updatedBy = req.user.id;
  await complaint.save();

  res.json({
    message: `Complaint status updated to ${newStatus}`,
    data: complaint
  });
});

// Add admin response
export const addAdminResponse = asyncHandler(async (req, res) => {
  const { complaintId } = req.params;
  const { response, newStatus = "in-progress" } = req.body;

  if (!response) {
    return res.status(400).json({ message: "response is required" });
  }

  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    return res.status(404).json({ message: "Complaint not found" });
  }

  complaint.adminResponse = response;
  complaint.respondedAt = new Date();
  complaint.respondedBy = req.user.id;

  // If admin provides response, mark as in-progress
  if (complaint.status === "open") {
    complaint.status = newStatus;
    complaint.statusHistory.push({
      status: newStatus,
      changedAt: new Date(),
      changedBy: req.user.id,
      notes: "Admin responded"
    });
  }

  await complaint.save();

  res.json({
    message: "Admin response added",
    data: complaint
  });
});

// ==================== COMPLAINT ANALYTICS ====================

// Get complaint summary/dashboard
export const getComplaintSummary = asyncHandler(async (req, res) => {
  const branchId = req.branchContext.branchId;

  const [totalComplaints, openComplaints, inProgressComplaints, resolvedComplaints, rejectedComplaints] = await Promise.all([
    Complaint.countDocuments({ branch: branchId, isArchived: "false" }),
    Complaint.countDocuments({ branch: branchId, status: "open", isArchived: "false" }),
    Complaint.countDocuments({ branch: branchId, status: "in-progress", isArchived: "false" }),
    Complaint.countDocuments({ branch: branchId, status: "resolved", isArchived: "false" }),
    Complaint.countDocuments({ branch: branchId, status: "rejected", isArchived: "false" })
  ]);

  const byCategory = await Complaint.aggregate([
    { $match: { branch: req.branchContext.branchId, isArchived: "false" } },
    { $group: { _id: "$category", count: { $sum: 1 } } }
  ]);

  const byPriority = await Complaint.aggregate([
    { $match: { branch: req.branchContext.branchId, isArchived: "false" } },
    { $group: { _id: "$priority", count: { $sum: 1 } } }
  ]);

  res.json({
    data: {
      totalComplaints,
      byStatus: {
        open: openComplaints,
        inProgress: inProgressComplaints,
        resolved: resolvedComplaints,
        rejected: rejectedComplaints
      },
      byCategory: Object.fromEntries(byCategory.map(c => [c._id, c.count])),
      byPriority: Object.fromEntries(byPriority.map(p => [p._id, p.count]))
    }
  });
});

// Archive complaint
export const archiveComplaint = asyncHandler(async (req, res) => {
  const complaint = await Complaint.findByIdAndUpdate(
    req.params.complaintId,
    { isArchived: "true", updatedBy: req.user.id },
    { new: true }
  );

  if (!complaint) {
    return res.status(404).json({ message: "Complaint not found" });
  }

  res.json({ message: "Complaint archived", data: complaint });
});

export default {
  createComplaint,
  getComplaintsByBranch,
  getTenantComplaints,
  getComplaintDetails,
  updateComplaintStatus,
  addAdminResponse,
  getComplaintSummary,
  archiveComplaint
};
