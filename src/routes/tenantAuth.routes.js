import express from "express";
import * as tenantAuthController from "../controllers/tenantAuth.controller.js";
import * as tenantCredentialsController from "../controllers/tenantCredentials.controller.js";
import { auth } from "../middleware/auth.js";

const router = express.Router();

// ==================== TENANT ROUTES (Public/Tenant Auth) ====================

/**
 * POST /tenant-auth/login
 * Login with username and password (mobile number)
 * Body: { username: "101-3-ABC", password: "9876543210" }
 */
router.post("/login", tenantAuthController.tenantLogin);

// All routes below require tenant authentication
router.use(auth("tenant"));

/**
 * POST /tenant-auth/change-password
 * Change password
 * Body: { currentPassword: "oldPass", newPassword: "newPass" }
 */
router.post("/change-password", tenantAuthController.changePassword);

/**
 * GET /tenant-auth/account
 * Get tenant account details and status
 */
router.get("/account", tenantAuthController.getAccountDetails);

/**
 * GET /tenant-auth/activity-log
 * Get tenant's activity log
 * Query: ?limit=50
 */
router.get("/activity-log", tenantAuthController.getActivityLog);

/**
 * POST /tenant-auth/logout
 * Logout (optional - mainly for client-side token management)
 */
router.post("/logout", tenantAuthController.logout);

// ==================== ROOM CHANGE ROUTES (Tenant) ====================

/**
 * POST /tenant-auth/request-room-change
 * Request a room change
 * Body: { newRoomId: "room_id", reason: "reason for change" }
 */
router.post("/request-room-change", tenantAuthController.requestRoomChange);

/**
 * GET /tenant-auth/room-change-requests
 * Get all room change requests (pending, approved, rejected)
 */
router.get(
  "/room-change-requests",
  tenantAuthController.getRoomChangeRequests
);

/**
 * POST /tenant-auth/cancel-room-change/:requestId
 * Cancel a pending room change request
 */
router.post(
  "/cancel-room-change/:requestId",
  tenantAuthController.cancelRoomChangeRequest
);

/**
 * GET /tenant-auth/room-change-history
 * Get completed room changes
 */
router.get(
  "/room-change-history",
  tenantAuthController.getRoomChangeHistory
);

// ==================== ADMIN ROUTES (Protected by auth("admin")) ====================

const adminRouter = express.Router();
adminRouter.use(auth("admin"));

/**
 * POST /admin/tenant-credentials/generate
 * Generate credentials for a tenant
 * Body: { tenantId: "tenant_id", allowRoomChange: false, allowBranchChange: false }
 */
adminRouter.post(
  "/generate",
  tenantCredentialsController.generateTenantCredentials
);

/**
 * POST /admin/tenant-credentials/bulk-generate
 * Bulk generate credentials for multiple tenants
 * Body: { tenantIds: ["id1", "id2"], allowRoomChange: false }
 */
adminRouter.post(
  "/bulk-generate",
  tenantCredentialsController.bulkGenerateCredentials
);

/**
 * GET /admin/tenant-credentials
 * Get all tenant accounts with filters
 * Query: ?branch=branch_id&status=active&page=1&limit=50
 */
adminRouter.get("/", tenantCredentialsController.getAllTenantAccounts);

/**
 * GET /admin/tenant-credentials/:accountId
 * Get specific tenant account details
 */
adminRouter.get(
  "/:accountId",
  tenantCredentialsController.getTenantAccountDetails
);

/**
 * PATCH /admin/tenant-credentials/:accountId/room-change-permission
 * Enable/disable room change permission for tenant
 * Body: { allowRoomChange: true, allowBranchChange: false }
 */
adminRouter.patch(
  "/:accountId/room-change-permission",
  tenantCredentialsController.setRoomChangePermission
);

/**
 * POST /admin/tenant-credentials/:accountId/reset-password
 * Reset tenant password to mobile number
 */
adminRouter.post(
  "/:accountId/reset-password",
  tenantCredentialsController.resetTenantPassword
);

/**
 * POST /admin/tenant-credentials/:accountId/lock
 * Lock tenant account
 * Body: { reason: "reason for locking" }
 */
adminRouter.post(
  "/:accountId/lock",
  tenantCredentialsController.lockTenantAccount
);

/**
 * POST /admin/tenant-credentials/:accountId/unlock
 * Unlock tenant account
 * Body: { reason: "reason for unlocking" }
 */
adminRouter.post(
  "/:accountId/unlock",
  tenantCredentialsController.unlockTenantAccount
);

/**
 * GET /admin/tenant-credentials/:accountId/activity-log
 * Get tenant activity log (admin view)
 * Query: ?limit=100
 */
adminRouter.get(
  "/:accountId/activity-log",
  tenantCredentialsController.getTenantActivityLog
);

/**
 * GET /admin/tenant-credentials/:accountId/room-change-history
 * Get tenant room change history (admin view)
 */
adminRouter.get(
  "/:accountId/room-change-history",
  tenantCredentialsController.getTenantRoomChangeHistory
);

/**
 * GET /admin/tenant-credentials/report/statistics
 * Get credentials statistics
 * Query: ?branch=branch_id
 */
adminRouter.get("/report/statistics", tenantCredentialsController.getCredentialsStatistics);

// ==================== ROOM CHANGE CONTROL ROUTES (Admin) ====================

const roomChangeRouter = express.Router();
roomChangeRouter.use(auth("admin"));

/**
 * GET /admin/room-change-requests/pending
 * Get all pending room change requests
 * Query: ?branch=branch_id&page=1&limit=50
 */
roomChangeRouter.get(
  "/pending",
  tenantCredentialsController.getPendingRoomChangeRequests
);

/**
 * POST /admin/room-change-requests/:accountId/:requestId/approve
 * Approve a room change request
 * Body: { reviewNotes: "notes", effectiveFrom: "2025-12-15" }
 */
roomChangeRouter.post(
  "/:accountId/:requestId/approve",
  tenantCredentialsController.approveRoomChangeRequest
);

/**
 * POST /admin/room-change-requests/:accountId/:requestId/reject
 * Reject a room change request
 * Body: { rejectionReason: "reason" }
 */
roomChangeRouter.post(
  "/:accountId/:requestId/reject",
  tenantCredentialsController.rejectRoomChangeRequest
);

// ==================== ROUTE EXPORTS ====================

export { router as tenantAuthRouter };
export { adminRouter as adminTenantCredentialsRouter };
export { roomChangeRouter as adminRoomChangeRouter };
