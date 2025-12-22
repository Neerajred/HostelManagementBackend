import dotenv from "dotenv";
dotenv.config();

import app from "./app.js";
import { connectDB } from "./config/db.js";
import { scheduleRentJobs } from "./jobs/rentCron.js";

const PORT = process.env.PORT || 4000;

(async () => {
  try {
    await connectDB(process.env.MONGO_URI);
    app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`))
    scheduleRentJobs();
  } catch (e) {
    console.error("DB connection failed", e);
    process.exit(1);
  }
})();
