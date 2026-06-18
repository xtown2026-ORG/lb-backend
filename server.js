// Server entry point
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');

const sequelize = require('./src/config/database');
const runAutoSeed = require('./src/shared/services/seederService');

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Middleware
app.use(helmet({
    crossOriginResourcePolicy: false,
}));
const allowedOrigins = [
    'https://lb.xtown.in',
    'https://cashapi.xtown.in',   // ✅ ADD THIS
    'https://ledger.xtown.in',    // if you use this
    'http://lb.xtown.in',
    'http://localhost:5173',
    'http://localhost:3000',
    'http://192.168.1.38:5173'
];

app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);

        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        console.warn("Blocked by CORS:", origin);
        return callback(null, false); // ✅ DO NOT THROW ERROR
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'x-access-token']
}));
app.use(morgan('dev'));
app.use(express.json());

// Routes
app.use('/uploads', express.static('uploads'));

// Module Routes
app.use('/api/auth', require('./src/modules/auth/auth.routes'));
app.use('/api/super-admin', require('./src/modules/super-admin/super-admin.routes'));
app.use('/api/admin', require('./src/modules/admin/admin.routes'));
app.use('/api/dashboard', require('./src/modules/dashboard/dashboard.routes'));
app.use('/api/expenses', require('./src/modules/expenses/expense.routes'));
app.use('/api/transactions', require('./src/modules/transactions/transaction.routes'));
app.use('/api/parties', require('./src/modules/parties/party.routes'));
app.use('/api/reports', require('./src/modules/reports/report.routes'));
app.use('/api/settings', require('./src/modules/settings/settings.routes'));
app.use('/api/notifications', require('./src/modules/notifications/notification.routes'));
app.use('/api/cashbooks', require('./src/modules/cashbooks/cashbook.routes'));

// 404
app.use((req, res) => {
    res.status(404).json({ message: "Route not found" });
});

// Error Handler
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ message: 'Something went wrong!', error: err.message });
});

const PORT = process.env.PORT || 5000;

// Sync database and start server
const startServer = async () => {
    try {
        await sequelize.authenticate();
        console.log('Database connection established.');

        // --- ERROR RECOVERY: CLEANUP INDEXES ---
        const tablesToClean = ['Users', 'Companies'];
        for (const tableName of tablesToClean) {
            try {
                const [indexes] = await sequelize.query(`SHOW INDEX FROM ${tableName}`);
                const indexesToDrop = indexes
                    .filter(i => i.Key_name !== 'PRIMARY')
                    .map(i => i.Key_name);

                const uniqueIndexes = [...new Set(indexesToDrop)];

                // If we see more than 3 indexes, it's likely cluttered with duplicates like 'name_2', 'name_3', etc.
                // Or if we specifically see 'email' AND 'users_email' etc.
                if (uniqueIndexes.length > 3) {
                    console.log(`Detected ${uniqueIndexes.length} indexes on ${tableName}. Cleaning up...`);
                    for (const name of uniqueIndexes) {
                        try {
                            await sequelize.query(`DROP INDEX \`${name}\` ON ${tableName}`);
                        } catch (e) {
                            // ignore drop errors
                        }
                    }
                    console.log(`Index cleanup complete for ${tableName}.`);
                }
            } catch (err) {
                // Ignore errors if table doesn't exist yet
            }
        }
        // Robust fix for Cashbooks partyId nullability issue
        try {
            await sequelize.query("ALTER TABLE `Cashbooks` MODIFY `partyId` INTEGER NULL;");
            console.log("Fixed Cashbooks.partyId nullability.");
        } catch (e) {
            // Table might not exist yet, which is fine
        }

        // Robust fix: Add 'remark' column if missing (Manual Migration)
        try {
            await sequelize.query("ALTER TABLE `Expenses` ADD COLUMN `remark` TEXT NULL;");
            console.log("Added 'remark' column to Expenses.");
        } catch (e) {
            // Ignore if column already exists
        }
        try {
            await sequelize.query("ALTER TABLE `Transactions` ADD COLUMN `remark` TEXT NULL;");
            console.log("Added 'remark' column to Transactions.");
        } catch (e) {
            // Ignore if column already exists
        }

        // Fix category nullability for Transactions and Expenses
        try {
            await sequelize.query("ALTER TABLE `Transactions` MODIFY `category` VARCHAR(255) NULL;");
            console.log("Fixed Transactions.category nullability.");
        } catch (e) { }
        try {
            await sequelize.query("ALTER TABLE `Expenses` MODIFY `category` VARCHAR(255) NULL;");
            console.log("Fixed Expenses.category nullability.");
        } catch (e) { }

        // Sync models
        await sequelize.sync();
        console.log('Database models synced.');

        // Run auto-seeding
        await runAutoSeed();

        const host = '0.0.0.0'

        io.on('connection', (socket) => {
            console.log('Client connected to socket');
            socket.on('disconnect', () => console.log('Client disconnected from socket'));
        });

        httpServer.listen(PORT, host, () => {
            console.log(`Server running on ${host}:${PORT}`);
            console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
        });
    } catch (error) {
        console.error('Unable to start server:', error);
        process.exit(1);
    }
};

// Start server
startServer();