import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./docs/swagger.js";

import authRoutes from "./routes/auth.routes.js";
import tenantRoutes from "./routes/tenant.routes.js";
import rentRoutes from "./routes/rent.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import adminBranchContextRoutes from "./routes/admin.branch-context.routes.js";
import adminUserRoutes from "./routes/adminUser.routes.js";
import {
  tenantAuthRouter,
  adminTenantCredentialsRouter,
  adminRoomChangeRouter,
} from "./routes/tenantAuth.routes.js";

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

app.get("/health", (req, res) => res.json({ status: "ok" }));

// API Routes
app.use("/auth", authRoutes);
app.use("/tenant-auth", tenantAuthRouter);

// Role-based routes
app.use("/admin", adminRoutes);                              // Admin-only endpoints
app.use("/admin/branch", adminBranchContextRoutes);          // Branch-context admin endpoints (payments, complaints, etc.)
app.use("/admin/tenant-credentials", adminTenantCredentialsRouter); // Tenant credentials management
app.use("/admin/room-change-requests", adminRoomChangeRouter);      // Room change request management
app.use("/admin/users", adminUserRoutes);                    // Admin user management (super-admin only)
app.use("/tenant", tenantRoutes);                            // Tenant-only endpoints

// Documentation
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get("/docs.json", (req, res) => res.json(swaggerSpec));

// Global error handler
// Global error handler
app.use((err, req, res, next) => {
  console.error("❌ Error:", err);

  let status = err.status || 500;
  let message = err.message || "Server error";

  // Mongoose Validation Error
  if (err.name === "ValidationError") {
    status = 400;
    const messages = Object.values(err.errors).map((val) => val.message);
    message = messages.join(". ");
  }

  // Mongoose Duplicate Key Error
  if (err.code === 11000) {
    status = 400;
    const field = Object.keys(err.keyPattern)[0];
    message = `Duplicate value for ${field}. Value already exists.`;
  }

  // Mongoose Cast Error (Invalid ID)
  if (err.name === "CastError") {
    status = 400;
    message = `Invalid format for ${err.path}`;
  }

  res.status(status).json({ message });
});

export default app;
