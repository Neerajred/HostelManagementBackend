import Room from "../models/Room.js";
import Tenant from "../models/Tenant.js";

export const dashboard = async (req, res) => {
  const { branch } = req.query;
  const match = branch ? { branch } : {};

  const [availableCount, occupiedCount, maintenanceCount] = await Promise.all([
    Room.countDocuments({ ...match, status: "available" }),
    Room.countDocuments({ ...match, status: "occupied" }),
    Room.countDocuments({ ...match, status: "maintenance" })
  ]);

  // Floor summary: total/available/occupied per floor
  const floorAgg = await Room.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$floor",
        total: { $sum: 1 },
        available: { $sum: { $cond: [{ $eq: ["$status", "available"] }, 1, 0] } },
        occupied: { $sum: { $cond: [{ $eq: ["$status", "occupied"] }, 1, 0] } },
        maintenance: { $sum: { $cond: [{ $eq: ["$status", "maintenance"] }, 1, 0] } }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  // Recent vacated (last 30 days)
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const recentVacates = await Tenant.find({
    ...match,
    status: "vacated",
    checkOutDate: { $gte: thirtyDaysAgo }
  })
    .populate("room")
    .sort({ checkOutDate: -1 })
    .limit(20);

  res.json({
    roomSummary: { available: availableCount, occupied: occupiedCount, maintenance: maintenanceCount },
    floorDetails: floorAgg.map(f => ({
      floor: f._id,
      total: f.total,
      available: f.available,
      occupied: f.occupied,
      maintenance: f.maintenance
    })),
    recentVacates
  });
};
