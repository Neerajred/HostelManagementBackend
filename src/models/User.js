import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, unique: true, required: true, index: true },
    password: { type: String, required: true },
    role: { type: String, enum: ["super-admin", "admin", "tenant"], default: "tenant" },
    name: { type: String },
    phone: { type: String },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: "Branch" }, // assigned branch for admin users
    tenantProfile: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant" }, // Link to tenant if role is tenant
    username: { type: String, unique: true, sparse: true } // Username for tenants (null for admins)
  },
  { timestamps: true }
);

userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.matchPassword = function (raw) {
  return bcrypt.compare(raw, this.password);
};

export default mongoose.model("User", userSchema);
