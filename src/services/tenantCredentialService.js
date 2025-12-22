import TenantAccount from "../models/TenantAccount.js";
import Tenant from "../models/Tenant.js";
import Room from "../models/Room.js";
import Branch from "../models/Branch.js";
import User from "../models/User.js";

/**
 * Generate username in format: roomNumber-roomCount-branchCode
 * Example: 101-3-ABC (Room 101, 3rd tenant in that room, Branch code ABC)
 */
const generateUsername = async (
  roomId,
  branchId,
  tenantCountInRoom = null
) => {
  try {
    // Fetch room details
    const room = await Room.findById(roomId).populate("branch");
    if (!room) {
      throw new Error("Room not found");
    }

    // Fetch branch code
    const branch = await Branch.findById(branchId);
    if (!branch) {
      throw new Error("Branch not found");
    }

    // Get room number
    const roomNumber = room.number;

    // Get branch code (first 3 letters of branch name, uppercase)
    const branchCode = (branch.name || branch.branchCode || "")
      .substring(0, 3)
      .toUpperCase();

    // Get tenant count in room (if not provided)
    let tenantCount = tenantCountInRoom;
    if (!tenantCount) {
      tenantCount = await Tenant.countDocuments({
        room: roomId,
        status: "active",
      });
      tenantCount = Math.max(1, tenantCount); // Minimum 1
    }

    // Generate username
    const username = `${roomNumber}-${tenantCount}-${branchCode}`.toLowerCase();

    // Check if username already exists
    const existingAccount = await TenantAccount.findOne({ username });
    if (existingAccount) {
      // If it exists, it might be for a different tenant in same room
      // Increment the count and try again
      tenantCount++;
      return generateUsername(roomId, branchId, tenantCount);
    }

    return {
      username,
      roomNumber,
      tenantCount,
      branchCode,
    };
  } catch (error) {
    throw new Error(`Username generation failed: ${error.message}`);
  }
};

/**
 * Create tenant account with auto-generated credentials
 * Password is the tenant's mobile number
 */
const createTenantAccount = async (tenantId, options = {}) => {
  try {
    // Fetch tenant
    const tenant = await Tenant.findById(tenantId).populate("room").populate("branch");
    if (!tenant) {
      throw new Error("Tenant not found");
    }

    console.log(`[createTenantAccount] Processing tenant: ${tenant.name} (${tenantId})`);
    console.log(`[createTenantAccount] Raw mobile number: ${tenant.phone}`);

    if (!tenant.room) {
      throw new Error("Tenant must be assigned to a room first");
    }

    if (!tenant.branch) {
      throw new Error("Tenant must be assigned to a branch first");
    }

    // Check if account already exists
    const existingAccount = await TenantAccount.findOne({ tenant: tenantId });
    if (existingAccount) {
      // Check if mobile number has changed
      let currentMobile = tenant.phone || "";
      let storedMobile = existingAccount.phone || "";

      let cleanCurrent = currentMobile.replace(/\D/g, "");
      if (cleanCurrent.length > 10 && cleanCurrent.startsWith("91")) cleanCurrent = cleanCurrent.substring(2);

      let cleanStored = storedMobile.replace(/\D/g, "");
      if (cleanStored.length > 10 && cleanStored.startsWith("91")) cleanStored = cleanStored.substring(2);

      console.log(`[createTenantAccount] Existing account found. Checking for mobile update.`);
      console.log(`[createTenantAccount] Current tenant mobile: ${currentMobile}`);
      console.log(`[createTenantAccount] Stored account mobile: ${storedMobile}`);
      console.log(`[createTenantAccount] Clean current: ${cleanCurrent}, Clean stored: ${cleanStored}`);

      let passwordToReturn = cleanStored;

      // If mobile number changed, update account and reset password
      if (cleanCurrent !== cleanStored) {
        existingAccount.phone = currentMobile;
        existingAccount.passwordHash = cleanCurrent; // Reset password to new mobile
        await existingAccount.save();
        passwordToReturn = cleanCurrent;

        // Also update the User record if it exists
        const user = await User.findOne({ tenantProfile: tenantId });
        if (user) {
          user.phone = currentMobile;
          user.password = await require("bcryptjs").hash(cleanCurrent, 10);
          await user.save();
        }
      }

      return {
        success: true,
        account: existingAccount.toJSON(),
        credentials: {
          username: existingAccount.username,
          password: passwordToReturn,
          passwordIsPhoneNumber: true,
          isExisting: true
        },
        message: cleanCurrent !== cleanStored
          ? "Account updated with new mobile number. Credentials refreshed."
          : "Account already exists. Showing existing credentials."
      };
    }

    // Generate username
    const { username, tenantCount } = await generateUsername(
      tenant.room._id,
      tenant.branch._id
    );

    // Password is mobile number (sanitized)
    // Remove all non-digits first
    if (!tenant.phone) {
      throw new Error("Tenant must have a valid mobile number");
    }
    let cleanMobile = tenant.phone.replace(/\D/g, "");
    // If mobile starts with 91 and is longer than 10 digits, remove 91
    if (cleanMobile.length > 10 && cleanMobile.startsWith("91")) {
      cleanMobile = cleanMobile.substring(2);
    }

    console.log(`[createTenantAccount] Sanitized password (mobile): ${cleanMobile}`);

    const password = cleanMobile;
    if (!password || password.length < 6) {
      throw new Error("Tenant must have a valid mobile number (minimum 6 digits)");
    }

    // Create account
    const account = new TenantAccount({
      tenant: tenantId,
      name: tenant.name, // Store tenant name
      username,
      passwordHash: password, // Will be hashed in pre-save hook
      phone: tenant.phone,
      currentRoom: tenant.room._id,
      currentBranch: tenant.branch._id,
      status: options.status || "active",
      allowRoomChange: options.allowRoomChange || "false",
      allowBranchChange: options.allowBranchChange || "false",
    });

    await account.save();

    await account.save();

    // Create or update User record for this tenant
    // We need an email. If tenant has no email, generate one.
    const userEmail = tenant.email || `${username}@hostel.local`;

    // Check if user exists
    let user = await User.findOne({ email: userEmail });
    if (!user) {
      user = new User({
        email: userEmail,
        password: password, // Same password
        role: "tenant",
        name: tenant.name,
        phone: tenant.phone,
        tenantProfile: tenantId,
        username: username
      });
      await user.save();
    } else {
      // Update existing user if found (e.g. by email)
      user.role = "tenant";
      user.tenantProfile = tenantId;
      user.username = username;
      user.name = tenant.name;
      user.phone = tenant.phone;
      // We don't overwrite password if user exists, as they might have a different one?
      // But for initial setup, maybe we should? 
      // Let's assume if we are creating a tenant account, we sync the user.
      user.password = await require("bcryptjs").hash(password, 10);
      await user.save();
    }

    // Log activity
    await account.logActivity("account_created", "Initial account setup");

    return {
      success: true,
      account: account.toJSON(),
      credentials: {
        username: account.username,
        password: account.phone, // Return plain password for setup
        passwordIsPhoneNumber: true,
      },
    };
  } catch (error) {
    throw new Error(`Account creation failed: ${error.message}`);
  }
};

/**
 * Reset password to mobile number (for password recovery)
 */
const resetPasswordToMobile = async (accountId, resetByAdmin = false) => {
  try {
    const account = await TenantAccount.findById(accountId);
    if (!account) {
      throw new Error("Account not found");
    }

    const newPassword = account.phone;
    account.passwordHash = newPassword; // Will be hashed in pre-save hook
    account.loginAttempts = "0";
    account.loginAttemptsResetAt = null;

    if (account.status === "account_locked") {
      account.status = "active";
    }

    await account.save();

    // Log activity
    await account.logActivity(
      "password_changed",
      resetByAdmin
        ? "Password reset by admin to mobile number"
        : "Password reset to mobile number"
    );

    return {
      success: true,
      message: "Password reset to mobile number",
      account: account.toJSON(),
    };
  } catch (error) {
    throw new Error(`Password reset failed: ${error.message}`);
  }
};

/**
 * Request room change (tenant initiates)
 */
const requestRoomChange = async (accountId, newRoomId, reason = "") => {
  try {
    const account = await TenantAccount.findById(accountId);
    if (!account) {
      throw new Error("Account not found");
    }

    if (!account.allowRoomChange || account.allowRoomChange === "false") {
      throw new Error("Room change is not allowed for this account");
    }

    // Check if room change already pending
    const pendingRequest = account.roomChangeRequests.find(
      (req) => req.status === "pending"
    );
    if (pendingRequest) {
      throw new Error("You already have a pending room change request");
    }

    // Verify new room exists
    const newRoom = await Room.findById(newRoomId).populate("branch");
    if (!newRoom) {
      throw new Error("New room not found");
    }

    // Create room change request
    const changeRequest = {
      _id: new require("mongoose").Types.ObjectId(),
      status: "pending",
      reason,
      newRoom: newRoomId,
      newBranch: newRoom.branch._id,
      requestedAt: Date.now(),
    };

    account.roomChangeRequests.push(changeRequest);
    await account.save();

    // Log activity
    await account.logActivity(
      "room_change_requested",
      `Requested change from room ${account.currentRoom} to ${newRoomId}`
    );

    return {
      success: true,
      message: "Room change request submitted for admin approval",
      request: changeRequest,
    };
  } catch (error) {
    throw new Error(`Room change request failed: ${error.message}`);
  }
};

/**
 * Admin: Approve room change request
 */
const approveRoomChange = async (
  accountId,
  requestId,
  reviewNotes = "",
  effectiveFrom = null
) => {
  try {
    const account = await TenantAccount.findById(accountId);
    if (!account) {
      throw new Error("Account not found");
    }

    const request = account.roomChangeRequests.id(requestId);
    if (!request) {
      throw new Error("Room change request not found");
    }

    if (request.status !== "pending") {
      throw new Error("Only pending requests can be approved");
    }

    // Store previous room info for history
    const previousRoom = account.currentRoom;
    const previousBranch = account.currentBranch;

    // Update request
    request.status = "approved";
    request.reviewedAt = Date.now();
    request.reviewNotes = reviewNotes;
    request.effectiveFrom = effectiveFrom || Date.now();

    // Update current room and branch
    account.currentRoom = request.newRoom;
    account.currentBranch = request.newBranch;

    // Add to history
    account.roomChangeHistory.push({
      previousRoom,
      previousBranch,
      newRoom: request.newRoom,
      newBranch: request.newBranch,
      reason: request.reason,
      changedAt: request.effectiveFrom,
      changedBy: "admin_approval",
    });

    await account.save();

    // Log activity
    await account.logActivity(
      "room_change_approved",
      `Room changed from ${previousRoom} to ${request.newRoom}`
    );

    return {
      success: true,
      message: "Room change approved",
      account: account.toJSON(),
    };
  } catch (error) {
    throw new Error(`Room change approval failed: ${error.message}`);
  }
};

/**
 * Admin: Reject room change request
 */
const rejectRoomChange = async (
  accountId,
  requestId,
  rejectionReason = ""
) => {
  try {
    const account = await TenantAccount.findById(accountId);
    if (!account) {
      throw new Error("Account not found");
    }

    const request = account.roomChangeRequests.id(requestId);
    if (!request) {
      throw new Error("Room change request not found");
    }

    if (request.status !== "pending") {
      throw new Error("Only pending requests can be rejected");
    }

    request.status = "rejected";
    request.reviewedAt = Date.now();
    request.reviewNotes = rejectionReason;

    await account.save();

    // Log activity
    await account.logActivity(
      "room_change_rejected",
      `Room change request rejected: ${rejectionReason}`
    );

    return {
      success: true,
      message: "Room change request rejected",
      account: account.toJSON(),
    };
  } catch (error) {
    throw new Error(`Room change rejection failed: ${error.message}`);
  }
};

/**
 * Admin: Control room/branch change permissions
 */
const setChangePermissions = async (
  accountId,
  allowRoomChange = null,
  allowBranchChange = null
) => {
  try {
    const account = await TenantAccount.findById(accountId);
    if (!account) {
      throw new Error("Account not found");
    }

    const changes = {};
    if (allowRoomChange !== null) {
      account.allowRoomChange = allowRoomChange;
      changes.allowRoomChange = allowRoomChange;
    }
    if (allowBranchChange !== null) {
      account.allowBranchChange = allowBranchChange;
      changes.allowBranchChange = allowBranchChange;
    }

    await account.save();

    return {
      success: true,
      message: "Change permissions updated",
      changes,
      account: account.toJSON(),
    };
  } catch (error) {
    throw new Error(`Permission update failed: ${error.message}`);
  }
};

/**
 * Lock/suspend account
 */
const lockAccount = async (accountId, reason = "Security", byAdmin = false) => {
  try {
    const account = await TenantAccount.findById(accountId);
    if (!account) {
      throw new Error("Account not found");
    }

    account.status = "account_locked";
    account.loginAttempts = 5;
    await account.save();

    // Log activity
    await account.logActivity(
      "account_suspended",
      `Account locked: ${reason}${byAdmin ? " (by admin)" : ""}`
    );

    return {
      success: true,
      message: "Account locked",
      account: account.toJSON(),
    };
  } catch (error) {
    throw new Error(`Account lock failed: ${error.message}`);
  }
};

/**
 * Unlock/reactivate account
 */
const unlockAccount = async (accountId, reason = "Admin request") => {
  try {
    const account = await TenantAccount.findById(accountId);
    if (!account) {
      throw new Error("Account not found");
    }

    account.status = "active";
    account.loginAttempts = 0;
    account.loginAttemptsResetAt = null;
    await account.save();

    // Log activity
    await account.logActivity(
      "account_reactivated",
      `Account reactivated: ${reason}`
    );

    return {
      success: true,
      message: "Account unlocked",
      account: account.toJSON(),
    };
  } catch (error) {
    throw new Error(`Account unlock failed: ${error.message}`);
  }
};

/**
 * Get account with full details
 */
const getAccountWithDetails = async (accountId) => {
  try {
    const account = await TenantAccount.findById(accountId)
      .populate("tenant")
      .populate("currentRoom")
      .populate("currentBranch")
      .populate("roomChangeRequests.newRoom")
      .populate("roomChangeRequests.newBranch")
      .populate("roomChangeRequests.reviewedBy")
      .populate("roomChangeHistory.newRoom")
      .populate("roomChangeHistory.newBranch")
      .populate("roomChangeHistory.changedBy");

    if (!account) {
      throw new Error("Account not found");
    }

    return {
      success: true,
      account: account.toJSON(),
      stats: {
        lastLogin: account.lastLoginAt,
        loginAttempts: account.loginAttempts,
        totalRoomChanges: account.roomChangeHistory.length,
        pendingRequests: account.roomChangeRequests.filter(
          (r) => r.status === "pending"
        ).length,
        accountAge: Math.floor(
          (Date.now() - account.createdAt) / (1000 * 60 * 60 * 24)
        ),
      },
    };
  } catch (error) {
    throw new Error(`Account retrieval failed: ${error.message}`);
  }
};

export {
  generateUsername,
  createTenantAccount,
  resetPasswordToMobile,
  requestRoomChange,
  approveRoomChange,
  rejectRoomChange,
  setChangePermissions,
  lockAccount,
  unlockAccount,
  getAccountWithDetails,
};
