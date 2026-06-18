const { User, Company } = require('../../models');
const sequelize = require('../../config/database');

const runAutoSeed = async () => {
    try {
        // 1. Check if SuperAdmin exists
        const adminCount = await User.count({ where: { role: 'SuperAdmin' } });

        if (adminCount === 0) {
            console.log('--- AUTO-SEED: No SuperAdmin found. Creating default admin... ---');
            await User.create({
                email: 'admin@cashbook.com',
                username: 'admin',
                name: 'Super Admin',
                password: 'admin123',
                role: 'SuperAdmin',
                isActive: true
            });
            console.log('--- AUTO-SEED: SuperAdmin created (admin / admin123) ---');
        } else {
            // Ensure existing admin has a name (fix for the crash)
            const admin = await User.findOne({ where: { role: 'SuperAdmin' } });
            if (admin && !admin.name) {
                admin.name = 'Super Admin';
                await admin.save();
                console.log('--- AUTO-SEED: Updated missing name for SuperAdmin ---');
            }
        }

        // 2. Check if a default company exists for development
        const companyCount = await Company.count();
        if (companyCount === 0) {
            console.log('--- AUTO-SEED: No companies found. Creating default company & Admin... ---');
            const company = await Company.create({
                name: 'Default Company',
                status: 'Active'
            });

            // Create an Admin for this company to ensure ID 2 exists in a fresh env
            await User.create({
                email: 'testadmin@cashbook.com',
                username: 'testadmin',
                name: 'Test Admin',
                password: 'admin123',
                role: 'Admin',
                companyId: company.id,
                isActive: true
            });
            console.log(`--- AUTO-SEED: Default Company & Admin created (ID: ${company.id}) ---`);
        }
    } catch (error) {
        console.error('--- AUTO-SEED ERROR: ---', error.message);
    }
};

module.exports = runAutoSeed;
