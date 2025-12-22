import dotenv from "dotenv";
dotenv.config();

import { connectDB } from "../config/db.js";
import Branch from "../models/Branch.js";
import Room from "../models/Room.js";
import Tenant from "../models/Tenant.js";
import Rent from "../models/Rent.js";

const NOW = new Date();
const monthKey = `${NOW.getFullYear()}-${String(NOW.getMonth() + 1).padStart(2, "0")}`;
const defaultDueDay = Number(process.env.DEFAULT_RENT_DUE_DAY || 10);
const dueDate = new Date(Date.UTC(NOW.getFullYear(), NOW.getMonth(), defaultDueDay, 0, 0, 0));

const PRICE_BY_SHARE = { 2: 7000, 3: 6000, 4: 5000, 5: 4500 };

const firstNames = [
  "Aarav","Vivaan","Aditya","Vihaan","Ishaan","Krishna","Rohan","Arjun","Ananya","Diya",
  "Aisha","Sara","Ira","Meera","Anika","Kabir","Ritvik","Harsh","Dev","Reyansh",
  "Neha","Sana","Riya","Kriti","Tara","Nikhil","Siddharth","Varun","Kunal","Om"
];
const lastNames = [
  "Sharma","Verma","Gupta","Reddy","Iyer","Kapoor","Mehta","Rao","Patel","Singh",
  "Nair","Das","Bose","Chopra","Mishra","Jain","Trivedi","Menon","Kulkarni","Agarwal"
];
let nameCursor = 0;
const pickName = () => {
  const f = firstNames[nameCursor % firstNames.length];
  const l = lastNames[(Math.floor(nameCursor / firstNames.length)) % lastNames.length];
  nameCursor++;
  return `${f} ${l}`;
};
const phoneBase = 9000000000;
let phoneCursor = 1;
const nextPhone = () => `9${String(phoneBase + phoneCursor++).slice(1)}`;

const roomCapacityPattern = (floorIndex, roomsCount) => {
  const base = [2,3,4,5,3,4,5,2,4,5];
  const arr = [];
  for (let i = 0; i < roomsCount; i++) arr.push(base[(floorIndex + i) % base.length]);
  return arr;
};

const makeRoomNumber = (floor, seq) => `${floor}${String(100 + seq).slice(1)}`;

const seed = async ({ fresh = false } = {}) => {
  await connectDB(process.env.MONGO_URI);

  if (fresh) {
    console.log("⚠️  Clearing existing data...");
    await Promise.all([
      Branch.deleteMany({}),
      Room.deleteMany({}),
      Tenant.deleteMany({}),
      Rent.deleteMany({}),
    ]);
  }

  const branchesInput = [
    { name: "Downtown Hostel", code: "DTH", address: "MG Road, Bengaluru", isArchived: false },
    { name: "Lakeside Hostel", code: "LSH", address: "Necklace Road, Hyderabad", isArchived: false },
  ];
  const branches = await Branch.insertMany(branchesInput);
  console.log(`✅ Created ${branches.length} branches`);

  const allRooms = [];
  for (const branch of branches) {
    for (let floor = 1; floor <= 6; floor++) {
      const roomsOnThisFloor = floor % 2 === 1 ? 4 : 5; // 4,5,4,5,4,5
      const capacities = roomCapacityPattern(floor, roomsOnThisFloor);

      for (let r = 1; r <= roomsOnThisFloor; r++) {
        const capacity = capacities[r - 1];
        const number = makeRoomNumber(floor, r);
        const rentAmount = PRICE_BY_SHARE[capacity] || 5000;
        allRooms.push({
          branch: branch._id,
          number, floor, capacity,
          status: "available",
          rentAmount,
          notes: `Auto-seeded ${capacity}-share room`,
          isArchived: false,
        });
      }
    }
  }
  const rooms = await Room.insertMany(allRooms);
  console.log(`✅ Created ${rooms.length} rooms`);

  const roomsByBranch = new Map();
  for (const room of rooms) {
    const k = String(room.branch);
    if (!roomsByBranch.has(k)) roomsByBranch.set(k, []);
    roomsByBranch.get(k).push(room);
  }
  for (const [k, arr] of roomsByBranch.entries()) {
    arr.sort((a, b) => a.floor - b.floor || a.number.localeCompare(b.number));
    roomsByBranch.set(k, arr);
  }

  const tenantsToCreate = [];
  const targetTenantsPerBranch = 30;

  for (const branch of branches) {
    const list = roomsByBranch.get(String(branch._id)) || [];
    const seatSlots = [];
    for (const room of list) for (let i = 0; i < room.capacity; i++) seatSlots.push(room);

    let filled = 0, slotIndex = 0;
    while (filled < targetTenantsPerBranch && slotIndex < seatSlots.length) {
      const room = seatSlots[slotIndex];
      const fullName = pickName();
      const email = `${fullName.toLowerCase().replace(/[^a-z]/g, ".")}@demo.test`;

      tenantsToCreate.push({
        branch: branch._id,
        name: fullName,
        phone: nextPhone(),
        email,
        idNumber: `ID${String(100000 + filled).padStart(6, "0")}`,
        room: room._id,
        checkInDate: new Date(Date.UTC(NOW.getFullYear(), NOW.getMonth(), Math.max(1, (filled % 27) + 1))),
        status: "active",
        isArchived: false,
      });

      filled++; slotIndex++;
    }
  }

  const tenants = await Tenant.insertMany(tenantsToCreate);
  console.log(`✅ Created ${tenants.length} tenants`);

  const tenantsByRoom = new Map();
  for (const t of tenants) {
    const key = String(t.room);
    tenantsByRoom.set(key, (tenantsByRoom.get(key) || 0) + 1);
  }
  const roomsToOccupy = rooms.filter(r => tenantsByRoom.has(String(r._id))).map(r => r._id);
  if (roomsToOccupy.length) {
    await Room.updateMany({ _id: { $in: roomsToOccupy } }, { $set: { status: "occupied" } });
    console.log(`✅ Updated ${roomsToOccupy.length} rooms to occupied`);
  }

  const rentDocs = tenants.map(t => {
    const room = rooms.find(r => String(r._id) === String(t.room));
    const amount = room?.rentAmount || 5000;
    return {
      branch: t.branch,
      tenant: t._id,
      room: t.room,
      month: monthKey,
      amount,
      dueDate,
      paid: false,
      notes: "Auto-seeded rent",
      isArchived: false,
    };
  });
  await Rent.insertMany(rentDocs, { ordered: false });
  console.log(`✅ Created ${rentDocs.length} rent records for ${monthKey}`);

  console.log("🎉 Demo data seeding complete.");
};

const freshFlag = process.argv.includes("--fresh");
seed({ fresh: freshFlag })
  .then(() => process.exit(0))
  .catch((err) => { console.error("Seeding error:", err); process.exit(1); });
