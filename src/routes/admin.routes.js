import express from "express";
import { auth } from "../middleware/auth.js";
import * as configController from "../controllers/admin.config.controller.js";
import * as branchController from "../controllers/admin.branch.controller.js";
import * as roomController from "../controllers/admin.room.controller.js";
import branchScope from "../middleware/branchScope.js";
import * as tenantController from "../controllers/admin.tenant.controller.js";
import * as rentController from "../controllers/admin.rent.controller.js";

const router = express.Router();

// Protect all admin routes with JWT + admin role check (allow super-admin too)
router.use(auth(["admin","super-admin"]));

// Expose an assign-admin endpoint for branch assignment (super-admin only)
router.patch("/branches/:id/assign-admin", auth("super-admin"), branchController.assignAdminToBranch);

// ==================== CONFIGURATION ROUTES ====================
router.post("/config", configController.createOrUpdateConfig);
router.get("/config", configController.getConfig);
router.get("/config/pricing", configController.getRoomPricing);
router.get("/config/policies", configController.getTermsAndConditions);
router.patch("/config/toggle-status", configController.toggleConfigStatus);
router.patch("/config/branch", configController.updateConfigBranch);

// ==================== BRANCH MANAGEMENT ROUTES ====================
router.post("/branches", branchController.createBranch);
router.get("/branches", branchController.getAllBranches);
router.get("/branches/:id", branchController.getBranchById);
router.patch("/branches/:id", branchController.updateBranch);
router.delete("/branches/:id", branchController.archiveBranch);

// ==================== ROOM MANAGEMENT ROUTES ====================
router.post("/rooms", branchScope(), roomController.createRoom);
router.get("/rooms", branchScope(), roomController.getAllRooms);
router.get("/rooms/stats", branchScope(), roomController.getRoomStats);
router.get("/rooms/:id", branchScope({ resourceModel: 'Room', idParam: 'id' }), roomController.getRoomById);
router.patch("/rooms/:id", branchScope({ resourceModel: 'Room', idParam: 'id' }), roomController.updateRoom);
router.patch("/rooms/:id/status", branchScope({ resourceModel: 'Room', idParam: 'id' }), roomController.updateRoomStatus);
router.delete("/rooms/:id", branchScope({ resourceModel: 'Room', idParam: 'id' }), roomController.archiveRoom);

// ==================== TENANT MANAGEMENT ROUTES ====================
router.post("/tenants", branchScope(), tenantController.createTenant);
router.get("/tenants", branchScope(), tenantController.getAllTenants);
router.get("/tenants/:id", branchScope({ resourceModel: 'Tenant', idParam: 'id' }), tenantController.getTenantById);
router.patch("/tenants/:id", branchScope({ resourceModel: 'Tenant', idParam: 'id' }), tenantController.updateTenant);
router.post("/tenants/:id/vacate", branchScope({ resourceModel: 'Tenant', idParam: 'id' }), tenantController.vacateTenant);
router.delete("/tenants/:id", branchScope({ resourceModel: 'Tenant', idParam: 'id' }), tenantController.archiveTenant);

// ==================== RENT MANAGEMENT ROUTES ====================
router.post("/rents", rentController.createRent);
router.get("/rents", rentController.getAllRents);
router.get("/rents/:id", rentController.getRentById);
router.patch("/rents/:id", rentController.updateRent);
router.post("/rents/:id/mark-paid", rentController.markRentAsPaid);
router.post("/rents/:id/mark-unpaid", rentController.markRentAsUnpaid);
router.delete("/rents/:id", rentController.archiveRent);

export default router;
