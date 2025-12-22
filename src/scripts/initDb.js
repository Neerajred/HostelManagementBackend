import dotenv from 'dotenv';
dotenv.config();

import { connectDB } from '../config/db.js';

// Import models so Mongoose knows about schemas and indexes
import '../models/Branch.js';
import '../models/Room.js';
import '../models/Tenant.js';
import '../models/TenantAccount.js';
import '../models/User.js';

const run = async () => {
  try {
    await connectDB(process.env.MONGO_URI);
    console.log('Connected. Creating collections and indexes...');

    // For each model, ensure collection exists and indexes are created
    const mongoose = (await import('mongoose')).default;
    const models = mongoose.modelNames();

    for (const name of models) {
      const m = mongoose.model(name);
      try {
        // createCollection will create empty collection if not exists
        await m.createCollection();
      } catch (e) {
        // ignore if already exists or not supported
      }
      try {
        await m.syncIndexes();
        console.log(`- Ensured indexes for ${name}`);
      } catch (err) {
        console.warn(`- Warning: could not sync indexes for ${name}:`, err.message);
      }
    }

    console.log('Init complete. Empty collections created with indexes.');
    process.exit(0);
  } catch (err) {
    console.error('Init DB failed', err);
    process.exit(1);
  }
};

run();
