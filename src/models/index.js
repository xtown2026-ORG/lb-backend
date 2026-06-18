const User = require('./User');
const Company = require('./Company');
const Allocation = require('./Allocation');
const Expense = require('./Expense');
const Party = require('./Party');
const Settings = require('./Settings');
const Transaction = require('./Transaction');
const Cashbook = require('./Cashbook');
const CashbookMember = require('./CashbookMember');

const SystemLog = require('./SystemLog');
const Notification = require('./Notification');

// Company <-> User (One-to-Many)
Company.hasMany(User, { foreignKey: 'companyId', as: 'users' });
User.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// User <-> System Logs
User.hasMany(SystemLog, { foreignKey: 'userId', as: 'logs' });
SystemLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// User <-> Notifications
User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Company <-> Party (One-to-Many)
Company.hasMany(Party, { foreignKey: 'companyId', as: 'parties' });
Party.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Company <-> Settings (One-to-One)
Company.hasOne(Settings, { foreignKey: 'companyId', as: 'settings' });
Settings.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Company <-> Cashbook (One-to-Many)
Company.hasMany(Cashbook, { foreignKey: 'companyId', as: 'cashbooks' });
Cashbook.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

// Admin Allocation Logic
// Admin creates allocation for a user
User.hasMany(Allocation, { foreignKey: 'adminId', as: 'allocationsCreated' });
Allocation.belongsTo(User, { foreignKey: 'adminId', as: 'admin' });

// User receives allocation
User.hasMany(Allocation, { foreignKey: 'userId', as: 'allocationsReceived' });
Allocation.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// User <-> Expense
User.hasMany(Expense, { foreignKey: 'userId', as: 'expenses' });
Expense.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// User <-> Transaction
User.hasMany(Transaction, { foreignKey: 'userId', as: 'transactions' });
Transaction.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Party <-> Transaction/Expense
Party.hasMany(Transaction, { foreignKey: 'partyId', as: 'transactions' });
Transaction.belongsTo(Party, { foreignKey: 'partyId', as: 'party' });

Party.hasMany(Expense, { foreignKey: 'partyId', as: 'expenses' });
Expense.belongsTo(Party, { foreignKey: 'partyId', as: 'party' });

// Party <-> Cashbook
// Party <-> Cashbook
Party.hasMany(Cashbook, { foreignKey: { name: 'partyId', allowNull: true }, onDelete: 'SET NULL', as: 'cashbooks' });
Cashbook.belongsTo(Party, { foreignKey: { name: 'partyId', allowNull: true }, onDelete: 'SET NULL', as: 'party' });

// Cashbook <-> Transaction
Cashbook.hasMany(Transaction, { foreignKey: 'cashbookId', as: 'transactions' });
Transaction.belongsTo(Cashbook, { foreignKey: 'cashbookId', as: 'cashbook' });

// Cashbook <-> Expense
Cashbook.hasMany(Expense, { foreignKey: 'cashbookId', as: 'expenses' });
Expense.belongsTo(Cashbook, { foreignKey: 'cashbookId', as: 'cashbook' });

// User <-> Cashbook (Many-to-Many via CashbookMember)
User.belongsToMany(Cashbook, { through: CashbookMember, foreignKey: 'userId', as: 'assignedCashbooks' });
Cashbook.belongsToMany(User, { through: CashbookMember, foreignKey: 'cashbookId', as: 'members' });

module.exports = {
    User,
    Company,
    Allocation,
    Expense,
    Party,
    Settings,
    Transaction,
    Cashbook,
    CashbookMember,
    SystemLog,
    Notification
};
