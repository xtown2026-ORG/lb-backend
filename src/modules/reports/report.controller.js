const { Allocation, Expense, Transaction, Party } = require('../../models');
const { Op } = require('sequelize');

exports.getReport = async (req, res) => {
    try {
        const { id: userId } = req.user;
        const { startDate, endDate, cashbookId } = req.query;

        let whereClause = { userId };
        if (startDate && endDate) {
            whereClause.date = { [Op.between]: [new Date(startDate), new Date(endDate)] };
        }
        if (cashbookId) {
            whereClause.cashbookId = cashbookId;
        }

        // Fetch Transactions (Cash In) and Expenses (Cash Out)
        const [transactions, expenses] = await Promise.all([
            Transaction.findAll({
                where: { ...whereClause, type: 'Cash In' },
                include: [{ model: Party, as: 'party', attributes: ['name'] }]
            }),
            Expense.findAll({
                where: { ...whereClause, status: { [Op.ne]: 'Rejected' } },
                include: [{ model: Party, as: 'party', attributes: ['name'] }]
            })
        ]);

        // Allocations are usually global/wallet-level, 
        // but if cashbookId is present, we might want to exclude them or handle them.
        // For now, if cashbookId is present, we only show book-specific logs.
        let allocations = [];
        if (!cashbookId) {
            allocations = await Allocation.findAll({
                where: { userId, ...(startDate && { createdAt: { [Op.between]: [new Date(startDate), new Date(endDate)] } }) }
            });
        }

        const totalIn = transactions.reduce((sum, t) => sum + parseFloat(t.amount), 0) +
            allocations.reduce((sum, a) => sum + parseFloat(a.amount), 0);

        const totalOut = expenses.reduce((sum, e) => sum + parseFloat(e.amount), 0);

        const history = [
            ...allocations.map(a => ({ id: `a-${a.id}`, date: a.createdAt, type: 'Cash In', amount: a.amount, category: 'Allocation', party: 'Admin' })),
            ...transactions.map(t => ({ id: `t-${t.id}`, date: t.date, type: 'Cash In', amount: t.amount, category: t.category || 'Income', party: t.party?.name || '-' })),
            ...expenses.map(e => ({ id: `e-${e.id}`, date: e.date, type: 'Cash Out', amount: e.amount, category: e.category || 'Expense', party: e.party?.name || '-' }))
        ].sort((a, b) => new Date(b.date) - new Date(a.date));

        // Group categories for breakdown
        const categoryMap = {};
        history.forEach(item => {
            if (!categoryMap[item.category]) categoryMap[item.category] = 0;
            categoryMap[item.category] += parseFloat(item.amount);
        });

        const categories = Object.keys(categoryMap).map(name => ({
            name,
            amount: categoryMap[name],
            percentage: (totalIn + totalOut) > 0 ? (categoryMap[name] / (totalIn + totalOut)) * 100 : 0,
            color: name === 'Allocation' ? 'bg-indigo-500' : (history.find(h => h.category === name)?.type === 'Cash In' ? 'bg-emerald-500' : 'bg-rose-500')
        }));

        // Group parties for breakdown
        const partyMap = {};
        history.forEach(item => {
            if (item.party && item.party !== '-' && item.party !== 'Admin') {
                const key = `${item.party}_${item.type}`;
                if (!partyMap[key]) partyMap[key] = { name: item.party, amount: 0, type: item.type === 'Cash In' ? 'in' : 'out' };
                partyMap[key].amount += parseFloat(item.amount);
            }
        });

        const partyData = Object.values(partyMap).sort((a, b) => b.amount - a.amount).slice(0, 5);

        res.json({
            transactions: history,
            summary: {
                totalIn,
                totalOut,
                netCash: totalIn - totalOut,
                transactionsCount: history.length
            },
            categories,
            partyData
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
