const { Company, User, Expense, Allocation, Transaction } = require('../../models');
const { Op } = require('sequelize');

// Native implementations
const startOfDay = (d) => {
    const newDate = new Date(d);
    newDate.setHours(0, 0, 0, 0);
    return newDate;
};

const startOfWeek = (d) => {
    const newDate = new Date(d);
    newDate.setHours(0, 0, 0, 0);
    const day = newDate.getDay();
    const diff = newDate.getDate() - day; // Adjust for Sunday week start
    newDate.setDate(diff);
    return newDate;
};

const startOfMonth = (d) => {
    const newDate = new Date(d);
    newDate.setHours(0, 0, 0, 0);
    newDate.setDate(1);
    return newDate;
};

// Helper to calculate user balance
const calculateUserBalance = async (userId) => {
    // If data is already loaded in controller, use it. But for robust shared use, a service is better.
    // For now, I will calculate it within the flow where data is available or fetch it.
    const allocations = await Allocation.findAll({ where: { userId } });
    const expenses = await Expense.findAll({ where: { userId, status: { [Op.ne]: 'Rejected' } } });

    const totalAllocated = allocations.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
    const totalSpent = expenses.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);

    return totalAllocated - totalSpent;
}

exports.getDashboard = async (req, res) => {
    try {
        const { role, companyId, id: userId } = req.user;
        const { range = 'Today', startDate: queryStartDate, endDate: queryEndDate } = req.query;

        // Helper to get date filter
        let dateFilter = {};
        const now = new Date();
        let startDate;
        let endDate;

        if (queryStartDate && queryEndDate) {
            startDate = new Date(queryStartDate);
            endDate = new Date(queryEndDate);
            endDate.setHours(23, 59, 59, 999);
        } else {
            if (range === 'Today') startDate = startOfDay(now);
            else if (range === 'Week') startDate = startOfWeek(now);
            else if (range === 'Month') startDate = startOfMonth(now);
        }

        if (startDate) {
            dateFilter = { [Op.gte]: startDate };
            if (endDate) {
                dateFilter = { [Op.between]: [startDate, endDate] };
            }
        }

        // --- PROCEED BASED ON ROLE ---

        if (role === 'SuperAdmin') {
            // SUPER ADMIN: Management-level ONLY - NO books, NO transactions, NO financial data
            const companies = await Company.findAll({ paranoid: false });
            const totalAdmins = await User.count({ where: { role: 'Admin' } });
            const activeAdmins = await User.count({ where: { role: 'Admin', isActive: true } });
            const inactiveAdmins = await User.count({ where: { role: 'Admin', isActive: false } });
            const totalStaff = await User.count({ where: { role: 'User' } });
            const activeStaff = await User.count({ where: { role: 'User', isActive: true } });

            return res.json({
                role,
                message: 'SuperAdmin Dashboard - Management Only',
                stats: {
                    totalCompanies: companies.length,
                    activeCompanies: companies.filter(c => c.status === 'Active' && !c.deletedAt).length,
                    inactiveCompanies: companies.filter(c => c.status === 'Inactive' && !c.deletedAt).length,
                    deletedCompanies: companies.filter(c => c.deletedAt).length,
                    totalAdmins,
                    activeAdmins,
                    inactiveAdmins,
                    totalStaff,
                    activeStaff,
                    inactiveStaff: totalStaff - activeStaff
                },
                // NO financial data, NO books, NO transactions
                currentBalance: null,
                openingBalance: null,
                todayIn: null,
                todayOut: null,
                recentTransactions: []
            });
        }

        if (role === 'Admin') {
            // Fetch Company Users and calculate their stats
            const users = await User.findAll({
                where: { companyId, role: 'User' },
                include: [
                    { model: Allocation, as: 'allocationsReceived' },
                    { model: Expense, as: 'expenses' }
                ]
            });

            const companyStats = users.map(u => {
                const totalAllocated = u.allocationsReceived.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
                const totalSpent = u.expenses.filter(e => e.status !== 'Rejected').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
                return {
                    name: u.name,
                    walletBalance: (totalAllocated - totalSpent).toFixed(2),
                    totalAllocated,
                    totalSpent,
                    pendingExpenses: u.expenses.filter(e => e.status === 'Pending').length,
                    status: u.isActive ? 'Active' : 'Inactive'
                };
            });

            const summary = {
                totalUsers: users.length,
                activeUsers: users.filter(u => u.isActive).length,
                inactiveUsers: users.filter(u => !u.isActive).length,
                totalAllocated: companyStats.reduce((acc, curr) => acc + curr.totalAllocated, 0),
                totalSpent: companyStats.reduce((acc, curr) => acc + curr.totalSpent, 0),
                pendingApprovals: companyStats.reduce((acc, curr) => acc + curr.pendingExpenses, 0)
            };

            // --- FETCH PERSONAL ADMIN DATA START ---
            // Admins can also have personal expenses/allocations? Assuming yes based on current code structure.
            const expenses = await Expense.findAll({ where: { userId }, order: [['date', 'DESC']] });
            const allocations = await Allocation.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });
            const transactions = await Transaction.findAll({ where: { userId }, order: [['date', 'DESC']] });

            // Calculate Period Specific Totals
            const periodTxIn = transactions
                .filter(t => t.type === 'Cash In' && (!startDate || new Date(t.date) >= startDate) && (!endDate || new Date(t.date) <= endDate))
                .reduce((acc, curr) => acc + parseFloat(curr.amount), 0);

            const periodAllocIn = allocations
                .filter(a => (!startDate || new Date(a.createdAt) >= startDate) && (!endDate || new Date(a.createdAt) <= endDate))
                .reduce((acc, curr) => acc + parseFloat(curr.amount), 0);

            const periodExpOut = expenses
                .filter(e => e.status !== 'Rejected' && (!startDate || new Date(e.date) >= startDate) && (!endDate || new Date(e.date) <= endDate))
                .reduce((acc, curr) => acc + parseFloat(curr.amount), 0);

            // Calculate Overall Balance (Lifetime)
            const allAllocated = allocations.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
            const allSpent = expenses.filter(e => e.status !== 'Rejected').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
            const allTxIn = transactions.filter(t => t.type === 'Cash In').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
            const allTxOut = transactions.filter(t => t.type === 'Cash Out').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
            const currentBalance = (allAllocated + allTxIn) - (allSpent + allTxOut);

            // Calculate Opening Balance for Period
            // Opening = Current - (Period In - Period Out)
            const periodNetChange = (periodTxIn + periodAllocIn) - periodExpOut;
            const openingBalance = currentBalance - periodNetChange;
            // Wait, logic check: Current = Opening + In - Out => Opening = Current - In + Out.
            // periodTxIn & periodAllocIn are IN. periodExpOut is OUT.
            // Opening = Current - (In - Out) = Current - In + Out.
            const calculatedOpening = currentBalance - (periodTxIn + periodAllocIn) + periodExpOut;

            const mappedAllocations = allocations.map(a => ({
                id: `a-${a.id}`,
                date: a.createdAt,
                type: 'Cash In',
                amount: a.amount,
                category: 'Allocation',
                description: 'Funds received',
                status: 'Approved'
            }));

            const mappedExpenses = expenses.map(e => ({
                id: `e-${e.id}`,
                date: e.date,
                type: 'Cash Out',
                amount: e.amount,
                category: e.category || 'Expense',
                description: e.description,
                status: e.status,
                paymentMode: e.paymentMode || 'Cash',
                imageUrl: e.billUrl,
                mobileNo: e.mobileNo
            }));

            const mappedTransactions = transactions.map(t => ({
                id: `t-${t.id}`,
                date: t.date,
                type: t.type,
                amount: t.amount,
                category: t.category,
                description: t.description,
                status: 'Approved',
                paymentMode: t.paymentMode || 'Cash',
                imageUrl: t.imageUrl,
                mobileNo: t.mobileNo
            }));

            const allRecent = [...mappedTransactions, ...mappedAllocations, ...mappedExpenses]
                .filter(item => {
                    const itemDate = new Date(item.date);
                    return (!startDate || itemDate >= startDate) && (!endDate || itemDate <= endDate);
                })
                .sort((a, b) => new Date(b.date) - new Date(a.date))
                .slice(0, 6);

            return res.json({
                role,
                currentBalance: currentBalance.toFixed(2),
                openingBalance: calculatedOpening.toFixed(2),
                todayIn: periodTxIn + periodAllocIn,
                todayOut: periodExpOut,
                recentTransactions: allRecent,
                summary,
                userStats: companyStats
            });
        }

        if (role === 'User') {
            const expenses = await Expense.findAll({ where: { userId }, order: [['date', 'DESC']] });
            const allocations = await Allocation.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });
            const transactions = await Transaction.findAll({ where: { userId }, order: [['date', 'DESC']] });

            // Calculate Period stats
            const periodTxIn = transactions
                .filter(t => t.type === 'Cash In' && (!startDate || new Date(t.date) >= startDate) && (!endDate || new Date(t.date) <= endDate))
                .reduce((acc, curr) => acc + parseFloat(curr.amount), 0);

            const periodAllocIn = allocations
                .filter(a => (!startDate || new Date(a.createdAt) >= startDate) && (!endDate || new Date(a.createdAt) <= endDate))
                .reduce((acc, curr) => acc + parseFloat(curr.amount), 0);

            const periodExpOut = expenses
                .filter(e => e.status !== 'Rejected' && (!startDate || new Date(e.date) >= startDate) && (!endDate || new Date(e.date) <= endDate))
                .reduce((acc, curr) => acc + parseFloat(curr.amount), 0);

            // Calculate Lifetime Balance
            const allAllocated = allocations.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
            const allSpent = expenses.filter(e => e.status !== 'Rejected').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
            const allTxIn = transactions.filter(t => t.type === 'Cash In').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
            const allTxOut = transactions.filter(t => t.type === 'Cash Out').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
            const currentBalance = (allAllocated + allTxIn) - (allSpent + allTxOut);

            // Calculate Opening
            const calculatedOpening = currentBalance - (periodTxIn + periodAllocIn) + periodExpOut;

            const mappedAllocations = allocations.map(a => ({
                id: `a-${a.id}`,
                date: a.createdAt,
                type: 'Cash In',
                amount: a.amount,
                category: 'Allocation',
                description: 'Funds received',
                status: 'Approved'
            }));

            const mappedExpenses = expenses.map(e => ({
                id: `e-${e.id}`,
                date: e.date,
                type: 'Cash Out',
                amount: e.amount,
                category: e.category || 'Expense',
                description: e.description,
                status: e.status,
                paymentMode: e.paymentMode || 'Cash',
                imageUrl: e.billUrl,
                mobileNo: e.mobileNo
            }));

            const mappedTransactions = transactions.map(t => ({
                id: `t-${t.id}`,
                date: t.date,
                type: t.type,
                amount: t.amount,
                category: t.category,
                description: t.description,
                status: 'Approved',
                paymentMode: t.paymentMode || 'Cash',
                imageUrl: t.imageUrl,
                mobileNo: t.mobileNo
            }));

            const allRecent = [...mappedTransactions, ...mappedAllocations, ...mappedExpenses]
                .filter(item => {
                    const itemDate = new Date(item.date);
                    return (!startDate || itemDate >= startDate) && (!endDate || itemDate <= endDate);
                })
                .sort((a, b) => new Date(b.date) - new Date(a.date))
                .slice(0, 6);

            return res.json({
                role,
                currentBalance: currentBalance.toFixed(2),
                openingBalance: calculatedOpening.toFixed(2),
                todayIn: periodTxIn + periodAllocIn,
                todayOut: periodExpOut,
                recentTransactions: allRecent,
                stats: {
                    totalSpent: expenses.filter(e => e.status !== 'Rejected').reduce((acc, curr) => acc + parseFloat(curr.amount), 0),
                    pendingApprovals: expenses.filter(e => e.status === 'Pending').length,
                    totalExpenses: expenses.length
                }
            });
        }

        return res.status(403).json({ message: 'Invalid role' });

    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
