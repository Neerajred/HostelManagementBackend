import swaggerJsdoc from "swagger-jsdoc";

const title = process.env.SWAGGER_TITLE || "Hostel API";
const version = process.env.SWAGGER_VERSION || "1.0.0";
const serverUrl = process.env.SWAGGER_SERVER || "http://localhost:5000";

const options = {
  definition: {
    openapi: "3.0.3",
    info: { title, version, description: "Hostel Management Backend (Node + MongoDB)" },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" }
      },
      schemas: {
        LoginRequest: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: { type: "string", format: "email" },
            password: { type: "string", minLength: 6 }
          }
        },
        Branch: {
          type: "object",
          properties: {
            _id: { type: "string" },
            name: { type: "string" },
            code: { type: "string" },
            address: { type: "string" },
            isArchived: { type: "string", enum: ["true", "false"] }
          }
        },
        Room: {
          type: "object",
          properties: {
            _id: { type: "string" },
            branch: { type: "string" },
            number: { type: "string" },
            floor: { type: "string" },
            capacity: { type: "string" },
            status: { type: "string", enum: ["available", "occupied", "maintenance"] },
            rentAmount: { type: "string" },
            isArchived: { type: "string", enum: ["true", "false"] }
          }
        },
        Tenant: {
          type: "object",
          properties: {
            _id: { type: "string" },
            branch: { type: "string" },
            room: { type: "string" },
            name: { type: "string" },
            phone: { type: "string" },
            email: { type: "string" },
            idNumber: { type: "string" },
            checkInDate: { type: "string", format: "date-time" },
            checkOutDate: { type: "string", format: "date-time" },
            status: { type: "string", enum: ["active", "vacated"] },
            rentAmount: { type: "string" },
            allowRoomChange: { type: "string", enum: ["true", "false"] },
            isArchived: { type: "string", enum: ["true", "false"] }
          }
        },
        Rent: {
          type: "object",
          properties: {
            _id: { type: "string" },
            branch: { type: "string" },
            tenant: { type: "string" },
            room: { type: "string" },
            month: { type: "string", pattern: "^\\d{4}-\\d{2}$" },
            amount: { type: "string" },
            dueDate: { type: "string", format: "date-time" },
            paid: { type: "string", enum: ["true", "false"] },
            paidAt: { type: "string", format: "date-time" },
            notes: { type: "string" },
            isArchived: { type: "string", enum: ["true", "false"] }
          }
        },
        Payment: {
          type: "object",
          properties: {
            _id: { type: "string" },
            branch: { type: "string" },
            tenant: { type: "string" },
            room: { type: "string" },
            forMonth: { type: "string", pattern: "^\\d{4}-\\d{2}$" },
            baseAmount: { type: "string" },
            delayCharges: { type: "string" },
            maintenanceCharges: { type: "string" },
            otherCharges: { type: "string" },
            totalAmount: { type: "string" },
            amountPaid: { type: "string" },
            status: { type: "string", enum: ["pending", "completed", "partial", "failed"] },
            paymentMode: { type: "string", enum: ["cash", "online"] },
            isArchived: { type: "string", enum: ["true", "false"] }
          }
        },
        Complaint: {
          type: "object",
          properties: {
            _id: { type: "string" },
            branch: { type: "string" },
            tenant: { type: "string" },
            room: { type: "string" },
            title: { type: "string" },
            description: { type: "string" },
            category: { type: "string", enum: ["maintenance", "cleanliness", "noise", "utilities", "safety", "other"] },
            priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
            status: { type: "string", enum: ["open", "in-progress", "resolved", "rejected"] },
            isArchived: { type: "string", enum: ["true", "false"] }
          }
        },
        HostelConfig: {
          type: "object",
          properties: {
            _id: { type: "string" },
            hostelName: { type: "string" },
            branchName: { type: "string" },
            numberOfFloors: { type: "string" },
            numberOfRooms: { type: "string" },
            rooms: { type: "array", items: { type: "object" } },
            maintenanceCharges: { type: "string" },
            isActive: { type: "string", enum: ["true", "false"] }
          }
        },
        PaginatedResponse: {
          type: "object",
          properties: {
            data: { type: "array", items: { type: "object" } },
            meta: {
              type: "object",
              properties: {
                page: { type: "integer" },
                limit: { type: "integer" },
                total: { type: "integer" }
              }
            }
          }
        }
      }
    },
    security: [{ bearerAuth: [] }],
    tags: [
      { name: "Admin - Config", description: "Configuration endpoints (hostel config, pricing, policies)" },
      { name: "Admin - Screens", description: "Admin management screens: branches, rooms, tenants, rents, complaints, reports" },
      { name: "Tenant - Screens", description: "Tenant-facing endpoints and tenant auth" }
    ],
    paths: {
      "/health": {
        get: { summary: "Health check", responses: { 200: { description: "OK" } } }
      },
      "/auth/login": {
        post: {
          summary: "Admin login",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/LoginRequest" } } }
          },
          responses: { 200: { description: "JWT token issued" }, 401: { description: "Invalid credentials" } }
        }
      },
      "/admin/config": {
        get: { summary: "Get hostel configuration", responses: { 200: { description: "Config details" } } },
        post: { summary: "Create or update hostel configuration", requestBody: { required: true }, responses: { 201: { description: "Saved" } } }
      },
      "/admin/config/pricing": {
        get: { summary: "Get room pricing", responses: { 200: { description: "Room pricing details" } } }
      },
      "/admin/config/policies": {
        get: { summary: "Get terms and conditions", responses: { 200: { description: "Policy details" } } }
      },
      "/admin/branches": {
        get: {
          summary: "List branches (paginated)",
          parameters: [
            { in: "query", name: "page", schema: { type: "integer" } },
            { in: "query", name: "limit", schema: { type: "integer" } }
          ],
          responses: { 200: { description: "List", content: { "application/json": { schema: { $ref: "#/components/schemas/PaginatedResponse" } } } } }
        },
        post: {
          summary: "Create branch",
          requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/Branch" } } } },
          responses: { 201: { description: "Created" } }
        }
      },
      "/admin/branches/{id}": {
        get: { summary: "Get branch by ID", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Branch details" } } },
        patch: { summary: "Update branch", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Updated" } } },
        delete: { summary: "Archive branch", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Archived" } } }
      },
      "/admin/rooms": {
        get: {
          summary: "List rooms (filters + pagination)",
          parameters: [
            { in: "query", name: "branch", schema: { type: "string" } },
            { in: "query", name: "status", schema: { type: "string" } },
            { in: "query", name: "floor", schema: { type: "string" } },
            { in: "query", name: "archived", schema: { type: "string", enum: ["only", "include"] } },
            { in: "query", name: "page", schema: { type: "integer" } },
            { in: "query", name: "limit", schema: { type: "integer" } }
          ],
          responses: { 200: { description: "List" } }
        },
        post: { summary: "Create room", requestBody: { required: true }, responses: { 201: { description: "Created" } } }
      },
      "/admin/rooms/{id}": {
        get: { summary: "Get room by ID", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Room details" } } },
        patch: { summary: "Update room", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Updated" } } },
        delete: { summary: "Archive room", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Archived" } } }
      },
      "/admin/rooms/{id}/status": {
        patch: { summary: "Update room status", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Updated" } } }
      },
      "/admin/rooms/stats": {
        get: { summary: "Get room statistics", parameters: [{ in: "query", name: "branch", schema: { type: "string" } }], responses: { 200: { description: "Room stats" } } }
      },
      "/admin/tenants": {
        get: {
          summary: "List tenants (filters + pagination)",
          parameters: [
            { in: "query", name: "branch", schema: { type: "string" } },
            { in: "query", name: "status", schema: { type: "string", enum: ["active", "vacated"] } },
            { in: "query", name: "archived", schema: { type: "string", enum: ["only", "include"] } },
            { in: "query", name: "page", schema: { type: "integer" } },
            { in: "query", name: "limit", schema: { type: "integer" } }
          ],
          responses: { 200: { description: "List" } }
        },
        post: { summary: "Create tenant", requestBody: { required: true }, responses: { 201: { description: "Created" } } }
      },
      "/admin/tenants/{id}": {
        get: { summary: "Get tenant by ID", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Tenant details" } } },
        patch: { summary: "Update tenant", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Updated" } } },
        delete: { summary: "Archive tenant", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Archived" } } }
      },
      "/admin/tenants/{id}/vacate": {
        post: { summary: "Vacate tenant", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Vacated" } } }
      },
      "/admin/rents": {
        get: {
          summary: "List rents (filters + pagination)",
          parameters: [
            { in: "query", name: "branch", schema: { type: "string" } },
            { in: "query", name: "tenant", schema: { type: "string" } },
            { in: "query", name: "month", schema: { type: "string", pattern: "^\\d{4}-\\d{2}$" } },
            { in: "query", name: "paid", schema: { type: "string", enum: ["true", "false"] } },
            { in: "query", name: "archived", schema: { type: "string", enum: ["only", "include"] } },
            { in: "query", name: "page", schema: { type: "integer" } },
            { in: "query", name: "limit", schema: { type: "integer" } }
          ],
          responses: { 200: { description: "List" } }
        },
        post: { summary: "Create rent", requestBody: { required: true }, responses: { 201: { description: "Created" } } }
      },
      "/admin/rents/{id}": {
        get: { summary: "Get rent by ID", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Rent details" } } },
        patch: { summary: "Update rent", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Updated" } } },
        delete: { summary: "Archive rent", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Archived" } } }
      },
      "/admin/rents/{id}/mark-paid": {
        post: { summary: "Mark rent as paid", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Marked paid" } } }
      },
      "/admin/rents/{id}/mark-unpaid": {
        post: { summary: "Mark rent as unpaid", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Marked unpaid" } } }
      },
      "/dashboard": {
        get: {
          summary: "Dashboard metrics",
          parameters: [{ in: "query", name: "branch", schema: { type: "string" } }],
          responses: { 200: { description: "Summary" } }
        }
      },
      "/tenant/browse-rooms": {
        get: {
          summary: "Browse available rooms (tenant view)",
          parameters: [{ in: "query", name: "branch", schema: { type: "string" } }],
          responses: { 200: { description: "Available rooms with pricing" } }
        }
      },
      "/tenant-auth/login": {
        post: {
          summary: "Tenant login",
          requestBody: { required: true, content: { "application/json": { schema: { $ref: "#/components/schemas/LoginRequest" } } } },
          responses: { 200: { description: "JWT token issued" }, 401: { description: "Invalid credentials" } }
        }
      },
      "/tenant-auth/change-password": {
        post: {
          summary: "Change tenant password",
          requestBody: { required: true },
          responses: { 200: { description: "Password updated" } }
        }
      },
      "/tenant-auth/account": {
        get: { summary: "Get tenant account details", responses: { 200: { description: "Account info" } } }
      },
      "/tenant-auth/activity-log": {
        get: { summary: "Get tenant activity log", responses: { 200: { description: "Activity log" } } }
      },
      "/tenant-auth/logout": {
        post: { summary: "Logout tenant", responses: { 200: { description: "Logged out" } } }
      },
      "/tenant-auth/request-room-change": {
        post: { summary: "Request room change", requestBody: { required: true }, responses: { 201: { description: "Request created" } } }
      },
      "/tenant-auth/my-room-change-requests": {
        get: { summary: "Get tenant's room change requests", responses: { 200: { description: "List of requests" } } }
      },
      "/tenant-auth/room-change-history": {
        get: { summary: "Get room change history", responses: { 200: { description: "Change history" } } }
      },
      "/admin/tenant-credentials": {
        post: { summary: "Create tenant credentials", requestBody: { required: true }, responses: { 201: { description: "Created" } } },
        get: { summary: "List all tenant accounts", responses: { 200: { description: "List" } } }
      },
      "/admin/tenant-credentials/{id}": {
        get: { summary: "Get tenant credentials", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Credentials" } } },
        patch: { summary: "Update tenant credentials", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Updated" } } }
      },
      "/admin/tenant-credentials/{id}/reset-password": {
        post: { summary: "Reset tenant password", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Password reset" } } }
      },
      "/admin/tenant-credentials/{id}/disable": {
        post: { summary: "Disable tenant account", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Account disabled" } } }
      },
      "/admin/tenant-credentials/{id}/enable": {
        post: { summary: "Enable tenant account", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Account enabled" } } }
      },
      "/admin/tenant-credentials/report/activity-logs": {
        get: {
          summary: "Get tenant activity logs",
          parameters: [
            { in: "query", name: "tenant", schema: { type: "string" } },
            { in: "query", name: "action", schema: { type: "string" } },
            { in: "query", name: "page", schema: { type: "integer" } }
          ],
          responses: { 200: { description: "Activity logs" } }
        }
      },
      "/admin/tenant-credentials/report/statistics": {
        get: { summary: "Get tenant credentials statistics", responses: { 200: { description: "Statistics" } } }
      },
      "/admin/room-change-requests": {
        get: { summary: "List room change requests", responses: { 200: { description: "List" } } }
      },
      "/admin/room-change-requests/{id}": {
        get: { summary: "Get room change request", parameters: [{ in: "path", name: "id", required: true }], responses: { 200: { description: "Request details" } } }
      },
      "/admin/room-change-requests/{id}/approve": {
        post: { summary: "Approve room change request", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Approved" } } }
      },
      "/admin/room-change-requests/{id}/reject": {
        post: { summary: "Reject room change request", parameters: [{ in: "path", name: "id", required: true }], requestBody: { required: true }, responses: { 200: { description: "Rejected" } } }
      },
      "/admin/branch/{branch}/payments": {
        get: {
          summary: "List payments for branch",
          parameters: [
            { in: "path", name: "branch", required: true },
            { in: "query", name: "status", schema: { type: "string" } },
            { in: "query", name: "page", schema: { type: "integer" } }
          ],
          responses: { 200: { description: "Payment list" } }
        },
        post: { summary: "Create payment record", parameters: [{ in: "path", name: "branch", required: true }], requestBody: { required: true }, responses: { 201: { description: "Created" } } }
      },
      "/admin/branch/{branch}/payments/{paymentId}": {
        get: { summary: "Get payment details", parameters: [{ in: "path", name: "branch", required: true }, { in: "path", name: "paymentId", required: true }], responses: { 200: { description: "Payment details" } } }
      },
      "/admin/branch/{branch}/complaints": {
        get: {
          summary: "List complaints for branch",
          parameters: [
            { in: "path", name: "branch", required: true },
            { in: "query", name: "status", schema: { type: "string" } },
            { in: "query", name: "page", schema: { type: "integer" } }
          ],
          responses: { 200: { description: "Complaint list" } }
        },
        post: { summary: "Create complaint", parameters: [{ in: "path", name: "branch", required: true }], requestBody: { required: true }, responses: { 201: { description: "Created" } } }
      },
      "/admin/branch/{branch}/complaints/{complaintId}": {
        get: { summary: "Get complaint details", parameters: [{ in: "path", name: "branch", required: true }, { in: "path", name: "complaintId", required: true }], responses: { 200: { description: "Complaint details" } } },
        patch: { summary: "Update complaint", parameters: [{ in: "path", name: "branch", required: true }, { in: "path", name: "complaintId", required: true }], requestBody: { required: true }, responses: { 200: { description: "Updated" } } }
      }
    }
  },
  apis: [] // we are providing the spec object directly
};

export const swaggerSpec = swaggerJsdoc(options);

// Post-process spec: assign tags based on path prefixes and remove unwanted legacy endpoints
(function postProcess(spec) {
  if (!spec || !spec.paths) return;

  // Helper to choose tag for a path
  const chooseTag = (p) => {
    if (p.startsWith('/admin/config')) return 'Admin - Config';
    if (p.startsWith('/tenant') || p.startsWith('/tenant-auth')) return 'Tenant - Screens';
    // Remove legacy branch-specific paths that duplicate branch-context routes
    if (p.startsWith('/admin/branch/')) return null;
    if (p.startsWith('/admin')) return 'Admin - Screens';
    return undefined;
  }

  for (const path of Object.keys({ ...spec.paths })) {
    const tag = chooseTag(path);
    if (tag === null) {
      // delete unwanted path
      delete spec.paths[path];
      continue;
    }
    if (tag) {
      const methods = spec.paths[path];
      for (const m of Object.keys(methods)) {
        methods[m].tags = methods[m].tags || [tag];
      }
    }
  }

  // ensure top-level tags array exists on spec
  spec.tags = spec.tags || options.definition.tags || [];
})(swaggerSpec);
