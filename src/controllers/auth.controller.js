import jwt from "jsonwebtoken";
import { z } from "zod";
import User from "../models/User.js";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
});

export const login = async (req, res) => {
  const parse = LoginSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ errors: parse.error.flatten() });

  const { email, password } = parse.data;
  const user = await User.findOne({ email });
  if (!user || !(await user.matchPassword(password))) {
    return res.status(401).json({ message: "Invalid credentials" });
  }
  const payload = { id: user._id, role: user.role, branch: user.branch || null };
  const token = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d"
  });
  res.json({
    token,
    user: { id: user._id, email: user.email, role: user.role, name: user.name, branch: user.branch || null }
  });
};
