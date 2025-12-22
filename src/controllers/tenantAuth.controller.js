import jwt from "jsonwebtoken";
import TenantAccount from "../models/TenantAccount.js";
import Tenant from "../models/Tenant.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import * as tenantCredentialService from "../services/tenantCredentialService.js";

/**
 * Tenant Login
 * POST /tenant-auth/login
 * Body: { username: "101-3-ABC", password: "1234567890" }
 */
export const tenantLogin = asyncHandler(async (req, res) => {
  const { username, password } = req.body;

  // Validate input
  if (!username || !password) {
    return res.status(400).json({
      message: "Username and password are required",
    });
  }

  // Find account by username
  const account = await TenantAccount.findOne({
    username: username.toLowerCase(),
  }).populate("tenant");

  console.log(`Tenant Login Attempt: ${username}`);
  if (!account) {
    console.log('Account not found');
    return res.status(401).json({
      message: "Invalid username or password",
    });
  }
  console.log(`Account found: ${account._id}, Status: ${account.status}`);

  // Check if account is locked
  if (account.isAccountLocked()) {
    return res.status(403).json({
      message:
        "Account is locked. Please contact admin to unlock your account.",
      accountStatus: account.status,
    });
  }

  // Check if account is active
  if (account.status === "inactive") {
    return res.status(403).json({
      message: "Account is inactive. Please contact admin.",
      accountStatus: account.status,
    });
  }

  // Verify password
  const isPasswordValid = await account.comparePassword(password);
  console.log(`Password valid: ${isPasswordValid}`);
  if (!isPasswordValid) {
    // Increment login attempts
    await account.incrementLoginAttempts();

    // Log failed attempt
    await account.logActivity(
      "login_failed",
      `Failed login attempt (attempt ${account.loginAttempts + 1})`
    );

    // Lock account if too many attempts
    if (account.loginAttempts >= 5) {
      await tenantCredentialService.lockAccount(
        account._id,
        "Too many failed login attempts"
      );
      return res.status(423).json({
        message:
          "Account locked due to too many failed login attempts. Please contact admin.",
      });
    }

    return res.status(401).json({
      message: "Invalid username or password",
      attemptsRemaining: 5 - account.loginAttempts,
    });
  }

  // Reset login attempts on successful login
  await account.resetLoginAttempts();

  // Update last login
  account.lastLoginAt = Date.now();
  await account.save();

  // Log successful login
  await account.logActivity(
    "login_success",
    "Successful login",
    req.ip || req.connection.remoteAddress,
    req.get("user-agent")
  );

  // Generate JWT token
  const token = jwt.sign(
    {
      accountId: account._id,
      tenantId: account.tenant._id,
      username: account.username,
      role: "tenant",
      currentRoom: account.currentRoom,
      currentBranch: account.currentBranch,
    },
    process.env.JWT_SECRET || "your-secret-key",
    { expiresIn: "7d" }
  );

  return res.status(200).json({
    message: "Login successful",
    token,
    account: account.toJSON(),
    tenant: account.tenant,
    roomChangeAllowed: account.allowRoomChange,
  });
});

/**
 * Change Password
 * POST /tenant-auth/change-password
 * Body: { currentPassword: "oldPassword", newPassword: "newPassword" }
 * Header: Authorization: Bearer <token>
 */
export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const accountId = req.user.accountId;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      message: "Current password and new password are required",
    });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({
      message: "New password must be at least 6 characters",
    });
  }

  // Fetch account
  const account = await TenantAccount.findById(accountId);
  if (!account) {
    return res.status(404).json({
      message: "Account not found",
    });
  }

  // Verify current password
  const isPasswordValid = await account.comparePassword(currentPassword);
  if (!isPasswordValid) {
    return res.status(401).json({
      message: "Current password is incorrect",
    });
  }

  // Update password
  account.passwordHash = newPassword; // Will be hashed in pre-save hook
  account.passwordChangeHistory.push({
    changedAt: Date.now(),
    changedBy: "tenant",
  });

  await account.save();

  // Log activity
  await account.logActivity("password_changed", "Tenant changed password");

  return res.status(200).json({
    message: "Password changed successfully",
    account: account.toJSON(),
  });
});

/**
 * Request Room Change
 * POST /tenant-auth/request-room-change
 * Body: { newRoomId: "room_id", reason: "reason" }
 * Header: Authorization: Bearer <token>
 */
export const requestRoomChange = asyncHandler(async (req, res) => {
  const { newRoomId, reason } = req.body;
  const accountId = req.user.accountId;

  if (!newRoomId) {
    return res.status(400).json({
      message: "New room ID is required",
    });
  }

  try {
    const result = await tenantCredentialService.requestRoomChange(
      accountId,
      newRoomId,
      reason || ""
    );
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({
      message: error.message,
    });
  }
});

/**
 * Get Room Change History
 * GET /tenant-auth/room-change-history
 * Header: Authorization: Bearer <token>
 */
export const getRoomChangeHistory = asyncHandler(async (req, res) => {
  const accountId = req.user.accountId;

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
 * Get Room Change Requests (Pending)
 * GET /tenant-auth/room-change-requests
 * Header: Authorization: Bearer <token>
 */
export const getRoomChangeRequests = asyncHandler(async (req, res) => {
  const accountId = req.user.accountId;

  const account = await TenantAccount.findById(accountId)
    .populate("roomChangeRequests.newRoom")
    .populate("roomChangeRequests.newBranch");

  if (!account) {
    return res.status(404).json({
      message: "Account not found",
    });
  }

  const pendingRequests = account.roomChangeRequests.filter(
    (req) => req.status === "pending"
  );

  return res.status(200).json({
    message: "Room change requests retrieved",
    requests: account.roomChangeRequests,
    pendingCount: pendingRequests.length,
  });
});

/**
 * Cancel Room Change Request
 * POST /tenant-auth/cancel-room-change/:requestId
 * Header: Authorization: Bearer <token>
 */
export const cancelRoomChangeRequest = asyncHandler(async (req, res) => {
  const { requestId } = req.params;
  const accountId = req.user.accountId;

  const account = await TenantAccount.findById(accountId);
  if (!account) {
    return res.status(404).json({
      message: "Account not found",
    });
  }

  const request = account.roomChangeRequests.id(requestId);
  if (!request) {
    return res.status(404).json({
      message: "Request not found",
    });
  }

  if (request.status !== "pending") {
    return res.status(400).json({
      message: "Only pending requests can be cancelled",
    });
  }

  request.status = "cancelled";
  request.reviewedAt = Date.now();
  request.reviewNotes = "Cancelled by tenant";
  await account.save();

  // Log activity
  await account.logActivity("room_change_cancelled", "Tenant cancelled room change request");

  return res.status(200).json({
    message: "Room change request cancelled",
    account: account.toJSON(),
  });
});

/**
 * Get Account Details
 * GET /tenant-auth/account
 * Header: Authorization: Bearer <token>
 */
export const getAccountDetails = asyncHandler(async (req, res) => {
  const accountId = req.user.accountId;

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
 * Get Activity Log
 * GET /tenant-auth/activity-log
 * Header: Authorization: Bearer <token>
 */
export const getActivityLog = asyncHandler(async (req, res) => {
  const accountId = req.user.accountId;
  const { limit = 50 } = req.query;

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
 * Logout
 * POST /tenant-auth/logout
 * Header: Authorization: Bearer <token>
 */
export const logout = asyncHandler(async (req, res) => {
  // In a real system, you might blacklist the token here
  // For now, just return success

  const accountId = req.user.accountId;
  const account = await TenantAccount.findById(accountId);

  if (account) {
    await account.logActivity(
      "logout",
      "Tenant logged out",
      req.ip || req.connection.remoteAddress,
      req.get("user-agent")
    );
  }

  return res.status(200).json({
    message: "Logout successful",
  });
});
