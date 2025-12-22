import dotenv from "dotenv";
dotenv.config();

import { connectDB } from "../config/db.js";
import User from "../models/User.js";

const run = async () => {
  await connectDB(process.env.MONGO_URI);
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

  let user = await User.findOne({ email: ADMIN_EMAIL });
  if (!user) {
    user = await User.create({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      role: "admin",
      name: "Super Admin"
    });
    console.log("✅ Admin created:", user.email);
  } else {
    console.log("ℹ️ Admin already exists:", user.email);
  }
  process.exit(0);
};

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
