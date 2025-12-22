import { Router } from "express";
import { dashboard } from "../controllers/dashboard.controller.js";
import { auth } from "../middleware/auth.js";

const router = Router();
router.use(auth("admin"));
router.get("/", dashboard);

export default router;
