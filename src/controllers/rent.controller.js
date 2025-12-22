import { z } from "zod";
import Rent from "../models/Rent.js";
import Tenant from "../models/Tenant.js";

const RentCreateSchema = z.object({
  tenant: z.string().min(1),
  branch: z.string().min(1),
  room: z.string().min(1),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  amount: z.string().or(z.number()).transform(v => String(v)),
  dueDate: z.string().optional(),
  notes: z.string().optional()
});

const RentPatchSchema = z.object({
  paid: z.enum(["true", "false"]).or(z.boolean()).transform(v => typeof v === 'string' ? v : (v ? "true" : "false")).optional(),
  paidAt: z.string().optional(),
  notes: z.string().optional(),
  isArchived: z.enum(["true", "false"]).or(z.boolean()).transform(v => typeof v === 'string' ? v : (v ? "true" : "false")).optional()
});

const pagify = (req) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  return { page, limit, skip: (page - 1) * limit };
};
const applyArchived = (q, a) => (a==="only" ? {...q,isArchived:"true"} : a==="include" ? q : {...q,isArchived:"false"});

export const createManualRent = async (req, res) => {
  const parse = RentCreateSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ errors: parse.error.flatten() });

  const t = await Tenant.findById(parse.data.tenant);
  if (!t || t.status !== "active") return res.status(400).json({ message: "Tenant not active/not found" });

  const rent = await Rent.create({
    ...parse.data,
    dueDate: parse.data.dueDate ? new Date(parse.data.dueDate) : undefined
  });

  res.status(201).json(rent);
};

export const updateRent = async (req, res) => {
  const parse = RentPatchSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ errors: parse.error.flatten() });

  const patch = { ...parse.data };
  if (patch.paidAt) patch.paidAt = new Date(patch.paidAt);
  const updated = await Rent.findByIdAndUpdate(req.params.id, patch, { new: true });
  if (!updated) return res.status(404).json({ message: "Not found" });
  res.json(updated);
};

export const listRents = async (req, res) => {
  const { branch, tenant, month, paid, archived } = req.query;
  const q = {};
  if (branch) q.branch = branch;
  if (tenant) q.tenant = tenant;
  if (month) q.month = month;
  if (paid !== undefined) q.paid = paid === "true";
  const q2 = applyArchived(q, archived);

  const { page, limit, skip } = pagify(req);
  const [data, total] = await Promise.all([
    Rent.find(q2).populate("tenant room branch").sort({ createdAt: -1 }).skip(skip).limit(limit),
    Rent.countDocuments(q2)
  ]);
  res.json({ data, meta: { page, limit, total } });
};
