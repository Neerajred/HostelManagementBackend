
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../../.env') });

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGO_URI);
        console.log(`MongoDB Connected: ${conn.connection.host}`);
    } catch (error) {
        console.error(`Error: ${error.message}`);
        process.exit(1);
    }
};

const listAccounts = async () => {
    await connectDB();

    try {
        const TenantAccount = (await import('../models/TenantAccount.js')).default;
        const accounts = await TenantAccount.find({});

        console.log(`Found ${accounts.length} accounts:`);
        accounts.forEach(acc => {
            console.log(`- Username: ${acc.username}, Status: ${acc.status}`);
        });

    } catch (error) {
        console.error('Error:', error);
    } finally {
        mongoose.connection.close();
        process.exit();
    }
};

listAccounts();
