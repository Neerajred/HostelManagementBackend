import User from "../models/User.js";
import Branch from "../models/Branch.js";
import { z } from "zod";

// Validation schemas
const CreateAdminSchema = z.object({
    email: z.string().email("Invalid email format"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    name: z.string().min(2, "Name must be at least 2 characters"),
    phone: z.string().optional(),
    branch: z.string().optional(), // Branch ObjectId
});

const UpdateAdminSchema = z.object({
    name: z.string().min(2).optional(),
    phone: z.string().optional(),
    branch: z.string().nullable().optional(), // Can be null to unassign
    password: z.string().min(6).optional(), // Optional password update
});

/**
 * List all admin users (super-admin only)
 */
export const listAdmins = async (req, res) => {
    try {
        const admins = await User.find({ role: "admin" })
            .select("-password")
            .populate("branch", "name code")
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            data: admins,
        });
    } catch (err) {
        console.error("listAdmins error:", err);
        res.status(500).json({ message: "Failed to fetch admins" });
    }
};

/**
 * Get single admin by ID
 */
export const getAdmin = async (req, res) => {
    try {
        const admin = await User.findOne({ _id: req.params.id, role: "admin" })
            .select("-password")
            .populate("branch", "name code");

        if (!admin) {
            return res.status(404).json({ message: "Admin not found" });
        }

        res.json({
            success: true,
            data: admin,
        });
    } catch (err) {
        console.error("getAdmin error:", err);
        res.status(500).json({ message: "Failed to fetch admin" });
    }
};

/**
 * Create a new admin user (super-admin only)
 */
export const createAdmin = async (req, res) => {
    try {
        const parse = CreateAdminSchema.safeParse(req.body);
        if (!parse.success) {
            return res.status(400).json({
                message: "Validation failed",
                errors: parse.error.flatten().fieldErrors,
            });
        }

        const { email, password, name, phone, branch } = parse.data;

        // Check if email already exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ message: "Email already exists" });
        }

        // If branch is provided, verify it exists
        if (branch) {
            const branchExists = await Branch.findById(branch);
            if (!branchExists) {
                return res.status(400).json({ message: "Invalid branch ID" });
            }
        }

        // Create admin user
        const admin = await User.create({
            email,
            password,
            name,
            phone,
            role: "admin",
            branch: branch || null,
        });

        // Fetch the created admin with populated branch
        const populatedAdmin = await User.findById(admin._id)
            .select("-password")
            .populate("branch", "name code");

        res.status(201).json({
            success: true,
            message: "Admin created successfully",
            data: populatedAdmin,
        });
    } catch (err) {
        console.error("createAdmin error:", err);
        res.status(500).json({ message: "Failed to create admin" });
    }
};

/**
 * Update an existing admin (super-admin only)
 */
export const updateAdmin = async (req, res) => {
    try {
        const parse = UpdateAdminSchema.safeParse(req.body);
        if (!parse.success) {
            return res.status(400).json({
                message: "Validation failed",
                errors: parse.error.flatten().fieldErrors,
            });
        }

        const admin = await User.findOne({ _id: req.params.id, role: "admin" });
        if (!admin) {
            return res.status(404).json({ message: "Admin not found" });
        }

        const { name, phone, branch, password } = parse.data;

        // If branch is provided, verify it exists
        if (branch !== undefined && branch !== null) {
            const branchExists = await Branch.findById(branch);
            if (!branchExists) {
                return res.status(400).json({ message: "Invalid branch ID" });
            }
        }

        // Update fields
        if (name !== undefined) admin.name = name;
        if (phone !== undefined) admin.phone = phone;
        if (branch !== undefined) admin.branch = branch;
        if (password !== undefined) admin.password = password; // Will be hashed by pre-save hook

        await admin.save();

        // Return updated admin with populated branch
        const updatedAdmin = await User.findById(admin._id)
            .select("-password")
            .populate("branch", "name code");

        res.json({
            success: true,
            message: "Admin updated successfully",
            data: updatedAdmin,
        });
    } catch (err) {
        console.error("updateAdmin error:", err);
        res.status(500).json({ message: "Failed to update admin" });
    }
};

/**
 * Delete an admin (super-admin only)
 */
export const deleteAdmin = async (req, res) => {
    try {
        const admin = await User.findOne({ _id: req.params.id, role: "admin" });
        if (!admin) {
            return res.status(404).json({ message: "Admin not found" });
        }

        await User.deleteOne({ _id: req.params.id });

        res.json({
            success: true,
            message: "Admin deleted successfully",
        });
    } catch (err) {
        console.error("deleteAdmin error:", err);
        res.status(500).json({ message: "Failed to delete admin" });
    }
};

/**
 * Get dashboard stats for super-admin
 */
export const getAdminStats = async (req, res) => {
    try {
        const [totalAdmins, adminsWithBranch, adminsWithoutBranch] = await Promise.all([
            User.countDocuments({ role: "admin" }),
            User.countDocuments({ role: "admin", branch: { $ne: null } }),
            User.countDocuments({ role: "admin", branch: null }),
        ]);

        res.json({
            success: true,
            data: {
                totalAdmins,
                adminsWithBranch,
                adminsWithoutBranch,
            },
        });
    } catch (err) {
        console.error("getAdminStats error:", err);
        res.status(500).json({ message: "Failed to fetch admin stats" });
    }
};
