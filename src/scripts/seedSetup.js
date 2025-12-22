import dotenv from 'dotenv'
dotenv.config()

import { connectDB } from '../config/db.js'
import User from '../models/User.js'
import Branch from '../models/Branch.js'
import Room from '../models/Room.js'
import Tenant from '../models/Tenant.js'
import Rent from '../models/Rent.js'
import Payment from '../models/Payment.js'
import Complaint from '../models/Complaint.js'
import TenantAccount from '../models/TenantAccount.js'
import HostelConfig from '../models/HostelConfig.js'

const collectionsToClear = [
  Tenant,
  Room,
  Branch,
  Rent,
  Payment,
  Complaint,
  TenantAccount,
  HostelConfig,
  User,
]

const run = async () => {
  const mongoUri = process.env.MONGO_URI
  if (!mongoUri) {
    console.error('MONGO_URI not set in .env')
    process.exit(1)
  }

  await connectDB(mongoUri)

  const fresh = process.argv.includes('--fresh')
  if (fresh) {
    console.log('⚠️  --fresh provided: clearing selected collections...')
    for (const Model of collectionsToClear) {
      try {
        await Model.deleteMany({})
        console.log(`Cleared ${Model.modelName} collection`)
      } catch (err) {
        console.warn(`Failed to clear ${Model.modelName}:`, err.message || err)
      }
    }
  }

  const {
    SUPERADMIN_EMAIL = 'superadmin@example.com',
    SUPERADMIN_PASSWORD = 'superpassword',
    ADMIN_EMAIL = 'admin@example.com',
    ADMIN_PASSWORD = 'adminpassword'
  } = process.env

  // create super-admin
  try {
    let sa = await User.findOne({ email: SUPERADMIN_EMAIL })
    if (!sa) {
      sa = await User.create({
        email: SUPERADMIN_EMAIL,
        password: SUPERADMIN_PASSWORD,
        role: 'super-admin',
        name: 'Super Admin'
      })
      console.log('✅ Super-admin created:', sa.email)
    } else {
      console.log('ℹ️ Super-admin already exists:', sa.email)
    }
  } catch (err) {
    console.error('Failed to create super-admin:', err)
  }

  // create admin
  try {
    let admin = await User.findOne({ email: ADMIN_EMAIL })
    if (!admin) {
      admin = await User.create({
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        role: 'admin',
        name: 'Branch Admin'
      })
      console.log('✅ Admin created:', admin.email)
    } else {
      console.log('ℹ️ Admin already exists:', admin.email)
    }
  } catch (err) {
    console.error('Failed to create admin:', err)
  }

  console.log('Done.')
  process.exit(0)
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
