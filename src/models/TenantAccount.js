import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const TenantAccountSchema = new mongoose.Schema(
  {
    // Tenant reference
    tenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
      unique: true,
    },

    // Username in format: roomNumber-roomCount-branchCode (e.g., 101-3-ABC)
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    // Tenant's full name for easy access
    name: {
      type: String,
    },

    // Password hash (original password is mobile number)
    passwordHash: {
      type: String,
      required: true,
      minlength: 6,
    },

    // Original password (mobile number - stored in plain for recovery, use with caution)
    // In production, use email/SMS recovery instead
    // Original password (mobile number - stored in plain for recovery, use with caution)
    // In production, use email/SMS recovery instead
    phone: {
      type: String,
      required: true,
    },

    // Account status
    status: {
      type: String,
      enum: ["active", "inactive", "suspended", "account_locked"],
      default: "active",
    },

    // Login tracking
    lastLoginAt: Date,
    loginAttempts: {
      type: Number,
      default: 0,
    },
    loginAttemptsResetAt: Date, // When login attempts will be reset

    // Room and branch change controls
    allowRoomChange: {
      type: String,
      default: "false", // Admin must enable this
      enum: ["true", "false"]
    },

    allowBranchChange: {
      type: String,
      default: "false", // Admin must enable this
      enum: ["true", "false"]
    },

    // Current room and branch (snapshot at account creation)
    currentRoom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
    },

    currentBranch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
    },

    // Room change requests (pending, approved, rejected)
    roomChangeRequests: [
      {
        _id: mongoose.Schema.Types.ObjectId,
        status: {
          type: String,
          enum: ["pending", "approved", "rejected", "cancelled"],
          default: "pending",
        },
        reason: String,
        newRoom: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Room",
        },
        newBranch: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Branch",
        },
        requestedAt: {
          type: Date,
          default: Date.now,
        },
        reviewedAt: Date,
        reviewedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        reviewNotes: String,
        effectiveFrom: Date, // When the change takes effect
      },
    ],

    // Room change history (completed changes)
    roomChangeHistory: [
      {
        previousRoom: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Room",
        },
        previousBranch: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Branch",
        },
        newRoom: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Room",
        },
        newBranch: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Branch",
        },
        reason: String,
        changedAt: {
          type: Date,
          default: Date.now,
        },
        changedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
      },
    ],

    // Password change history for audit
    passwordChangeHistory: [
      {
        changedAt: {
          type: Date,
          default: Date.now,
        },
        changedBy: {
          type: String,
          enum: ["tenant", "admin_reset"],
          default: "tenant",
        },
        // Don't store actual password, just timestamp
      },
    ],

    // Account activity log
    activityLog: [
      {
        action: {
          type: String,
          enum: [
            "login_success",
            "login_failed",
            "logout",
            "account_created",
            "password_changed",
            "room_change_requested",
            "room_change_approved",
            "room_change_rejected",
            "room_change_cancelled",
            "account_suspended",
            "account_reactivated",
          ],
        },
        details: String,
        timestamp: {
          type: Date,
          default: Date.now,
        },
        ipAddress: String,
        userAgent: String,
      },
    ],

    // Soft delete / deactivation
    deactivatedAt: Date,
    deactivationReason: String,

    // Metadata
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Index for quick lookups
TenantAccountSchema.index({ tenant: 1 });
TenantAccountSchema.index({ username: 1 });
TenantAccountSchema.index({ currentRoom: 1 });
TenantAccountSchema.index({ currentBranch: 1 });
TenantAccountSchema.index({ status: 1 });
TenantAccountSchema.index({ status: 1 });
TenantAccountSchema.index({ phone: 1 });
TenantAccountSchema.index({
  "roomChangeRequests.status": 1,
  "roomChangeRequests.requestedAt": -1,
});

// Hash password before saving
TenantAccountSchema.pre("save", async function (next) {
  if (!this.isModified("passwordHash")) {
    return next();
  }

  try {
    const salt = await bcrypt.genSalt(10);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method: Compare password with hash
TenantAccountSchema.methods.comparePassword = async function (candidatePassword) {
  try {
    const isMatch = await bcrypt.compare(candidatePassword, this.passwordHash);
    return isMatch;
  } catch (error) {
    throw new Error("Password comparison failed");
  }
};

// Method: Increment login attempts
TenantAccountSchema.methods.incrementLoginAttempts = function () {
  // If we have a previous lock time and it has expired, restart at 1
  if (
    this.loginAttemptsResetAt &&
    Date.now() - this.loginAttemptsResetAt > 15 * 60 * 1000
  ) {
    // 15 minutes
    return this.updateOne({
      $set: { loginAttempts: 1, loginAttemptsResetAt: Date.now() },
    });
  }

  // Otherwise we're incrementing
  return this.updateOne({
    $inc: { loginAttempts: 1 },
    $set: { loginAttemptsResetAt: Date.now() },
  });
};

// Method: Reset login attempts
TenantAccountSchema.methods.resetLoginAttempts = function () {
  return this.updateOne({
    $set: { loginAttempts: 0, loginAttemptsResetAt: null },
  });
};

// Method: Check if account is locked
TenantAccountSchema.methods.isAccountLocked = function () {
  return (
    this.status === "account_locked" ||
    (this.loginAttempts >= 5 && this.status !== "active")
  );
};

// Method: Get pending room change requests
TenantAccountSchema.methods.getPendingRoomChangeRequests = function () {
  return this.roomChangeRequests.filter((req) => req.status === "pending");
};

// Method: Add activity log entry
TenantAccountSchema.methods.logActivity = function (
  action,
  details = "",
  ipAddress = "",
  userAgent = ""
) {
  this.activityLog.push({
    action,
    details,
    timestamp: Date.now(),
    ipAddress,
    userAgent,
  });

  // Keep only last 100 entries
  if (this.activityLog.length > 100) {
    this.activityLog = this.activityLog.slice(-100);
  }

  return this.save();
};

// Sanitize output - don't return passwordHash
TenantAccountSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.phone; // Don't expose mobile number in API responses
  return obj;
};

export default mongoose.model("TenantAccount", TenantAccountSchema);
