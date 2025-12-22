import { Router } from "express";
import { auth } from "../middleware/auth.js";
import {
    listAdmins,
    getAdmin,
    createAdmin,
    updateAdmin,
    deleteAdmin,
    getAdminStats,
} from "../controllers/adminUser.controller.js";

const router = Router();

// All routes require super-admin role
router.use(auth(["super-admin"]));

// GET /api/admin-users - List all admins
router.get("/", listAdmins);

// GET /api/admin-users/stats - Get admin statistics
router.get("/stats", getAdminStats);

// GET /api/admin-users/:id - Get single admin
router.get("/:id", getAdmin);

// POST /api/admin-users - Create new admin
router.post("/", createAdmin);

// PUT /api/admin-users/:id - Update admin
router.put("/:id", updateAdmin);

// DELETE /api/admin-users/:id - Delete admin
router.delete("/:id", deleteAdmin);

export default router;
