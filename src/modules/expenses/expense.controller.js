const { Expense, User, Allocation } = require('../../models');
const { Op } = require('sequelize');
const sequelize = require('../../config/database');

const calculateBalance = async (userId) => {
    const allocations = await Allocation.findAll({ where: { userId } });
    const expenses = await Expense.findAll({ where: { userId, status: { [Op.ne]: 'Rejected' } } });

    const totalAllocated = allocations.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
    const totalSpent = expenses.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);

    return totalAllocated - totalSpent;
};

exports.getWallet = async (req, res) => {
    try {
        const balance = await calculateBalance(req.user.id);
        res.json({
            walletBalance: balance.toFixed(2),
            companyId: req.user.companyId
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.addExpense = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { amount, description, date } = req.body;
        const expenseAmount = parseFloat(amount);
        const billUrl = req.file ? req.file.path : null;

        if (isNaN(expenseAmount) || expenseAmount <= 0) {
            await t.rollback();
            return res.status(400).json({ message: 'Invalid amount' });
        }

        const currentBalance = await calculateBalance(req.user.id);

        if (currentBalance < expenseAmount) {
            await t.rollback();
            return res.status(400).json({ message: 'Insufficient balance' });
        }

        const expense = await Expense.create({
            userId: req.user.id,
            amount: expenseAmount,
            description,
            date: date || new Date(),
            billUrl,
            status: 'Pending'
        }, { transaction: t });

        await t.commit();
        const newBalance = currentBalance - expenseAmount;
        res.status(201).json({ message: 'Expense added', expense, remainingBalance: newBalance.toFixed(2) });
    } catch (err) {
        await t.rollback();
        res.status(500).json({ message: err.message });
    }
};

exports.getExpenses = async (req, res) => {
    try {
        const expenses = await Expense.findAll({
            where: { userId: req.user.id },
            order: [['date', 'DESC']]
        });
        res.json(expenses);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
