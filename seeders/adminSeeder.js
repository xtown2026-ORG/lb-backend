const { User } = require('../src/models');
const sequelize = require('../src/config/database');

async function seedAdmin() {
    try {
        // Test connection
        await sequelize.authenticate();
        console.log('Database connection established successfully.');

        // Check if SuperAdmin already exists
        const adminExists = await User.findOne({ where: { role: 'SuperAdmin' } });

        if (!adminExists) {
            await User.create({
                email: 'admin@cashbook.com',
                username: 'admin',
                password: 'admin123',
                role: 'SuperAdmin',
                isActive: true
            });
            console.log('Super Admin user created successfully!');
            console.log('Username: admin');
            console.log('Password: admin123');
        } else {
            console.log('Super Admin user already exists.');
        }
    } catch (error) {
        console.error('Error seeding admin user:', error);
    } finally {
        await sequelize.close();
        process.exit();
    }
}

seedAdmin();
