import TenantAccount from "../models/TenantAccount.js";
import Tenant from "../models/Tenant.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import * as tenantCredentialService from "../services/tenantCredentialService.js";

/**
 * Generate Initial Credentials for Tenant
 * POST /admin/tenant-credentials/generate
 * Body: { tenantId: "tenant_id", allowRoomChange: false, allowBranchChange: false }
 * Header: Authorization: Bearer <admin_token>
 */
export const generateTenantCredentials = asyncHandler(async (req, res) => {
  const { tenantId, allowRoomChange = false, allowBranchChange = false } =
    req.body;

  if (!tenantId) {
    return res.status(400).json({
      message: "Tenant ID is required",
    });
  }

  try {
    const result = await tenantCredentialService.createTenantAccount(tenantId, {
      status: "active",
      allowRoomChange,
      allowBranchChange,
    });

    return res.status(201).json(result);
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Get All Tenant Accounts (with filters)
 * GET /admin/tenant-credentials?branch=branch_id&status=active&page=1&limit=50
 * Header: Authorization: Bearer <admin_token>
 */
export const getAllTenantAccounts = asyncHandler(async (req, res) => {
  const { branch, status, page = 1, limit = 50 } = req.query;

  const query = {};
  if (branch) query.currentBranch = branch;
  if (status) query.status = status;

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const accounts = await TenantAccount.find(query)
    .populate("tenant")
    .populate("currentRoom")
    .populate("currentBranch")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));

  const total = await TenantAccount.countDocuments(query);

  return res.status(200).json({
    message: "Tenant accounts retrieved",
    accounts,
    pagination: {
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      pages: Math.ceil(total / parseInt(limit)),
    },
  });
});

/**
 * Get Single Tenant Account Details
 * GET /admin/tenant-credentials/:accountId
 * Header: Authorization: Bearer <admin_token>
 */
export const getTenantAccountDetails = asyncHandler(async (req, res) => {
  const { accountId } = req.params;

  try {
    const result = await tenantCredentialService.getAccountWithDetails(
      accountId
    );
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Get Pending Room Change Requests (all tenants)
 * GET /admin/room-change-requests/pending?branch=branch_id&page=1&limit=50
 * Header: Authorization: Bearer <admin_token>
 */
export const getPendingRoomChangeRequests = asyncHandler(async (req, res) => {
  const { branch, page = 1, limit = 50 } = req.query;

  const query = { "roomChangeRequests.status": "pending" };
  if (branch) query.currentBranch = branch;

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const accounts = await TenantAccount.find(query)
    .populate("tenant")
    .populate("currentRoom")
    .populate("currentBranch")
    .populate("roomChangeRequests.newRoom")
    .populate("roomChangeRequests.newBranch")
    .sort({ "roomChangeRequests.requestedAt": -1 })
    .skip(skip)
    .limit(parseInt(limit));

  // Extract pending requests
  const requests = [];
  accounts.forEach((account) => {
    const pendingRequests = account.roomChangeRequests.filter(
      (req) => req.status === "pending"
    );
    pendingRequests.forEach((req) => {
      requests.push({
        ...req.toObject(),
        account: {
          _id: account._id,
          username: account.username,
          tenant: account.tenant,
          currentRoom: account.currentRoom,
          currentBranch: account.currentBranch,
        },
      });
    });
  });

  const total = await TenantAccount.countDocuments(query);

  return res.status(200).json({
    message: "Pending room change requests retrieved",
    requests,
    pagination: {
      total: requests.length,
      page: parseInt(page),
      limit: parseInt(limit),
    },
  });
});

/**
 * Approve Room Change Request
 * POST /admin/room-change-requests/:accountId/:requestId/approve
 * Body: { reviewNotes: "notes", effectiveFrom: "2025-12-15" }
 * Header: Authorization: Bearer <admin_token>
 */
export const approveRoomChangeRequest = asyncHandler(async (req, res) => {
  const { accountId, requestId } = req.params;
  const { reviewNotes = "", effectiveFrom = null } = req.body;
  const adminId = req.user.userId; // Admin's user ID

  try {
    let result = await tenantCredentialService.approveRoomChange(
      accountId,
      requestId,
      reviewNotes,
      effectiveFrom ? new Date(effectiveFrom) : null
    );

    // Add admin who approved
    const account = await TenantAccount.findById(accountId);
    const request = account.roomChangeRequests.id(requestId);
    request.reviewedBy = adminId;
    await account.save();

    result = await tenantCredentialService.getAccountWithDetails(accountId);

    return res.status(200).json({
      message: "Room change request approved",
      ...result,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Reject Room Change Request
 * POST /admin/room-change-requests/:accountId/:requestId/reject
 * Body: { rejectionReason: "reason" }
 * Header: Authorization: Bearer <admin_token>
 */
export const rejectRoomChangeRequest = asyncHandler(async (req, res) => {
  const { accountId, requestId } = req.params;
  const { rejectionReason = "Not specified" } = req.body;
  const adminId = req.user.userId;

  try {
    let result = await tenantCredentialService.rejectRoomChange(
      accountId,
      requestId,
      rejectionReason
    );

    // Add admin who rejected
    const account = await TenantAccount.findById(accountId);
    const request = account.roomChangeRequests.id(requestId);
    request.reviewedBy = adminId;
    await account.save();

    result = await tenantCredentialService.getAccountWithDetails(accountId);

    return res.status(200).json({
      message: "Room change request rejected",
      ...result,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Enable/Disable Room Change Permission
 * PATCH /admin/tenant-credentials/:accountId/room-change-permission
 * Body: { allowRoomChange: true, allowBranchChange: false }
 * Header: Authorization: Bearer <admin_token>
 */
export const setRoomChangePermission = asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  const { allowRoomChange = null, allowBranchChange = null } = req.body;

  try {
    const result = await tenantCredentialService.setChangePermissions(
      accountId,
      allowRoomChange,
      allowBranchChange
    );
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Lock Tenant Account
 * POST /admin/tenant-credentials/:accountId/lock
 * Body: { reason: "reason for locking" }
 * Header: Authorization: Bearer <admin_token>
 */
export const lockTenantAccount = asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  const { reason = "Security" } = req.body;

  try {
    const result = await tenantCredentialService.lockAccount(
      accountId,
      reason,
      true
    );
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Unlock Tenant Account
 * POST /admin/tenant-credentials/:accountId/unlock
 * Body: { reason: "reason for unlocking" }
 * Header: Authorization: Bearer <admin_token>
 */
export const unlockTenantAccount = asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  const { reason = "Admin request" } = req.body;

  try {
    const result = await tenantCredentialService.unlockAccount(
      accountId,
      reason
    );
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Reset Tenant Password to Mobile Number
 * POST /admin/tenant-credentials/:accountId/reset-password
 * Header: Authorization: Bearer <admin_token>
 */
export const resetTenantPassword = asyncHandler(async (req, res) => {
  const { accountId } = req.params;

  try {
    const result = await tenantCredentialService.resetPasswordToMobile(
      accountId,
      true
    );
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Get Account Activity Log (Admin View)
 * GET /admin/tenant-credentials/:accountId/activity-log?limit=100
 * Header: Authorization: Bearer <admin_token>
 */
export const getTenantActivityLog = asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  const { limit = 100 } = req.query;

  const account = await TenantAccount.findById(accountId);
  if (!account) {
    return res.status(404).json({
      message: "Account not found",
    });
  }

  const activityLog = account.activityLog
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, parseInt(limit));

  return res.status(200).json({
    message: "Activity log retrieved",
    activityLog,
    totalEntries: account.activityLog.length,
  });
});

/**
 * Get Room Change History (Admin View)
 * GET /admin/tenant-credentials/:accountId/room-change-history
 * Header: Authorization: Bearer <admin_token>
 */
export const getTenantRoomChangeHistory = asyncHandler(async (req, res) => {
  const { accountId } = req.params;

  const account = await TenantAccount.findById(accountId)
    .populate("roomChangeHistory.previousRoom")
    .populate("roomChangeHistory.newRoom")
    .populate("roomChangeHistory.changedBy");

  if (!account) {
    return res.status(404).json({
      message: "Account not found",
    });
  }

  return res.status(200).json({
    message: "Room change history retrieved",
    history: account.roomChangeHistory,
    totalChanges: account.roomChangeHistory.length,
  });
});

/**
 * Generate Credentials Report
 * GET /admin/tenant-credentials/report/statistics?branch=branch_id
 * Header: Authorization: Bearer <admin_token>
 */
export const getCredentialsStatistics = asyncHandler(async (req, res) => {
  const { branch } = req.query;

  const query = {};
  if (branch) query.currentBranch = branch;

  const total = await TenantAccount.countDocuments(query);
  const active = await TenantAccount.countDocuments({
    ...query,
    status: "active",
  });
  const inactive = await TenantAccount.countDocuments({
    ...query,
    status: "inactive",
  });
  const suspended = await TenantAccount.countDocuments({
    ...query,
    status: "account_locked",
  });
  const allowedRoomChange = await TenantAccount.countDocuments({
    ...query,
    allowRoomChange: true,
  });
  const pendingRoomChanges = await TenantAccount.countDocuments({
    ...query,
    "roomChangeRequests.status": "pending",
  });

  return res.status(200).json({
    message: "Credentials statistics retrieved",
    statistics: {
      total,
      active,
      inactive,
      suspended,
      allowedRoomChange,
      pendingRoomChanges,
      accountHealth: {
        activePercentage: ((active / total) * 100).toFixed(2),
        suspendedPercentage: ((suspended / total) * 100).toFixed(2),
      },
    },
  });
});

/**
 * Bulk Generate Credentials for Existing Tenants
 * POST /admin/tenant-credentials/bulk-generate
 * Body: { tenantIds: ["id1", "id2"], allowRoomChange: false }
 * Header: Authorization: Bearer <admin_token>
 */
export const bulkGenerateCredentials = asyncHandler(async (req, res) => {
  const { tenantIds = [], allowRoomChange = false, allowBranchChange = false } =
    req.body;

  if (!Array.isArray(tenantIds) || tenantIds.length === 0) {
    return res.status(400).json({
      message: "Tenant IDs array is required",
    });
  }

  const results = {
    success: [],
    failed: [],
  };

  for (const tenantId of tenantIds) {
    try {
      const result = await tenantCredentialService.createTenantAccount(
        tenantId,
        {
          status: "active",
          allowRoomChange,
          allowBranchChange,
        }
      );
      results.success.push({
        tenantId,
        username: result.account.username,
        credentials: result.credentials,
      });
    } catch (error) {
      results.failed.push({
        tenantId,
        error: error.message,
      });
    }
  }

  return res.status(201).json({
    message: "Bulk credential generation completed",
    results,
    summary: {
      total: tenantIds.length,
      successful: results.success.length,
      failed: results.failed.length,
    },
  });
});
