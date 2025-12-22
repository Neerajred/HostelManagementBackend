import cron from "node-cron";
import Tenant from "../models/Tenant.js";
import Room from "../models/Room.js";
import Rent from "../models/Rent.js";
import { notify } from "../config/notifier.js";

const tz = process.env.CRON_TZ || "Asia/Kolkata";

function yyyymm(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

// Runs every day at 02:00 local time
export const scheduleRentJobs = () => {
  cron.schedule("0 2 * * *", async () => {
    const today = new Date();
    const monthKey = yyyymm(today);
    const dueDay = Number(process.env.DEFAULT_RENT_DUE_DAY || 10);

    // 1) Ensure rent exists for all active tenants for current month
    const tenants = await Tenant.find({ status: "active", isArchived: false }).lean();
    for (const t of tenants) {
      const room = await Room.findById(t.room).lean();
      if (!room) continue;
      const amount = Number(room.rentAmount || 0);
      const dueDate = new Date(Date.UTC(today.getFullYear(), today.getMonth(), dueDay, 0, 0, 0));

      const exists = await Rent.findOne({ tenant: t._id, month: monthKey });
      if (!exists) {
        await Rent.create({
          branch: t.branch,
          tenant: t._id,
          room: t.room,
          month: monthKey,
          amount,
          dueDate
        });
      }
    }

    // 2) Notify overdue (yesterday check)
    const overdue = await Rent.find({
      paid: false,
      isArchived: false,
      dueDate: { $lt: today }
    }).populate("tenant room branch");
    if (overdue.length) {
      await notify("rent.overdue", {
        count: overdue.length,
        items: overdue.slice(0, 20).map(r => ({
          rentId: String(r._id),
          tenant: r.tenant?.name,
          month: r.month,
          amount: r.amount,
          dueDate: r.dueDate
        }))
      });
    }
  }, { timezone: tz });
};
