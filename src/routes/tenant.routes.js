import { Router } from "express";
import { registerTenant, vacateTenant, listTenants, getTenantProfile, updateTenantProfile, getTenantRents, getRentDetails, getHostelConfiguration, getTermsAndConditions, browseAvailableRooms } from "../controllers/tenant.controller.js";
import { auth } from "../middleware/auth.js";

const router = Router();

// ==================== ADMIN-ONLY ENDPOINTS (BACKWARD COMPATIBILITY) ====================
router.post("/", auth("admin"), registerTenant);
router.post("/vacate", auth("admin"), vacateTenant);
router.get("/list", auth("admin"), listTenants);

// ==================== TENANT-ONLY ENDPOINTS ====================
router.get("/profile", auth("tenant"), getTenantProfile);
router.patch("/profile", auth("tenant"), updateTenantProfile);

// ==================== RENT MANAGEMENT (TENANT) ====================
router.get("/rents", auth("tenant"), getTenantRents);
router.get("/rents/:rentId", auth("tenant"), getRentDetails);

// ==================== HOSTEL CONFIGURATION & POLICIES ====================
router.get("/hostel-config", auth("tenant"), getHostelConfiguration);
router.get("/terms", auth("tenant"), getTermsAndConditions);

// ==================== ROOM BROWSING ====================
router.get("/rooms/available", auth("tenant"), browseAvailableRooms);

// Tenant vacate request (tenant-facing)
import { requestVacate } from "../controllers/tenant.controller.js";
router.post('/request-vacate', auth('tenant'), requestVacate);

// ==================== TENANT COMPLAINTS (TENANT-FACING) ====================
import * as tenantController from "../controllers/tenant.controller.js";
router.post('/complaints', auth('tenant'), tenantController.createTenantComplaint);
router.get('/complaints', auth('tenant'), tenantController.getMyComplaints);
router.get('/complaints/:complaintId', auth('tenant'), tenantController.getMyComplaintDetails);

export default router;
