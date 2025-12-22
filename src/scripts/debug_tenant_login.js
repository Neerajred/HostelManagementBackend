
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcrypt';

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

const debugLogin = async () => {
    await connectDB();

    try {
        const TenantAccount = (await import('../models/TenantAccount.js')).default;

        const username = '101-1-mk01'; // Lowercase as stored
        const password = '8432423478';

        console.log(`Checking account for username: ${username}`);

        const account = await TenantAccount.findOne({ username });

        if (!account) {
            console.log('❌ Account NOT FOUND');
            // Try case insensitive regex just in case
            const regexAccount = await TenantAccount.findOne({ username: new RegExp(`^${username}$`, 'i') });
            if (regexAccount) {
                console.log(`⚠️ Found account with different casing: ${regexAccount.username}`);
            }
        } else {
            console.log('✅ Account FOUND');
            console.log('Status:', account.status);
            console.log('Login Attempts:', account.loginAttempts);
            console.log('Is Locked:', account.isAccountLocked ? account.isAccountLocked() : 'Method not available');

            console.log('Checking password...');
            const isMatch = await bcrypt.compare(password, account.passwordHash);
            if (isMatch) {
                console.log('✅ Password MATCHES');
            } else {
                console.log('❌ Password DOES NOT MATCH');
                console.log('Stored Hash:', account.passwordHash);
            }
        }

    } catch (error) {
        console.error('Error:', error);
    } finally {
        mongoose.connection.close();
        process.exit();
    }
};

debugLogin();
