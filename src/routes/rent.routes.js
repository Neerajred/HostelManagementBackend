import { Router } from "express";
import { createManualRent, listRents, updateRent } from "../controllers/rent.controller.js";
import { auth } from "../middleware/auth.js";
import branchScope from "../middleware/branchScope.js";

const router = Router();
router.use(auth(["admin","super-admin"]));
// Enforce branch context for admin users (super-admin bypasses)
router.use(branchScope());

router.post("/", createManualRent);
router.get("/", listRents);
router.patch("/:id", branchScope({ resourceModel: 'Rent', idParam: 'id' }), updateRent);

export default router;
