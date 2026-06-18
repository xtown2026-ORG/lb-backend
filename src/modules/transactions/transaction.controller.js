const { Allocation, Expense, User, Transaction, Cashbook } = require('../../models');
const { Op } = require('sequelize');
const sequelize = require('../../config/database');
const path = require('path');
const fs = require('fs');

const calculateBalance = async (userId) => {
    const allocations = await Allocation.findAll({ where: { userId } });
    const expenses = await Expense.findAll({ where: { userId, status: { [Op.ne]: 'Rejected' } } });
    const transactions = await Transaction.findAll({ where: { userId } });

    const totalAllocated = allocations.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
    const txIn = transactions.filter(t => t.type === 'Cash In').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
    const txOut = transactions.filter(t => t.type === 'Cash Out').reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);
    const expOut = expenses.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);

    return (totalAllocated + txIn) - (expOut + txOut);
};

exports.getTransactions = async (req, res) => {
    try {
        const { id: userId, role, companyId } = req.user;
        const { startDate, endDate, cashbookId, type, paymentMode, partyId, searchTerm } = req.query;

        let where = {};
        if (startDate && endDate) {
            where.date = { [Op.between]: [new Date(startDate), new Date(endDate)] };
        }
        if (cashbookId) {
            where.cashbookId = cashbookId;
        }
        if (paymentMode && paymentMode !== 'All') {
            where.paymentMode = paymentMode;
        }
        if (partyId && partyId !== 'All') {
            where.partyId = partyId;
        }
        if (searchTerm && searchTerm !== 'None') {
            where[Op.or] = [
                { description: { [Op.like]: `%${searchTerm}%` } },
                { category: { [Op.like]: `%${searchTerm}%` } }
            ];
        }

        let allocations = [];
        let expenses = [];
        let generalTransactions = [];

        const isFilteringIn = !type || type === 'All' || type === 'Cash In';
        const isFilteringOut = !type || type === 'All' || type === 'Cash Out';

        if (role === 'User') {
            // Users can ONLY see transactions from books they're assigned to
            const { CashbookMember } = require('../../models');
            const assignments = await CashbookMember.findAll({
                where: { userId },
                attributes: ['cashbookId']
            });
            const assignedBookIds = assignments.map(a => a.cashbookId);

            if (assignedBookIds.length === 0) {
                // User has no book assignments, return empty
                return res.json([]);
            }

            // Filter by assigned books
            if (cashbookId) {
                // Verify user has access to this specific book
                if (!assignedBookIds.includes(parseInt(cashbookId))) {
                    return res.status(403).json({ message: 'Access denied: You are not assigned to this book' });
                }
                where.cashbookId = cashbookId;
            } else {
                // Show transactions from all assigned books
                where.cashbookId = { [Op.in]: assignedBookIds };
            }

            // Allocations are only "Cash In" and don't have paymentMode or partyId filters in the same way
            // But if we are filtering for "Cash Out", we skip them.
            if (isFilteringIn && !paymentMode && !partyId && !searchTerm) {
                let allocWhere = { userId };
                if (startDate && endDate) {
                    allocWhere.createdAt = { [Op.between]: [new Date(startDate), new Date(endDate)] };
                }
                allocations = await Allocation.findAll({
                    where: allocWhere,
                    include: [{ model: User, as: 'admin', attributes: ['username'] }]
                });
            }

            if (isFilteringOut) {
                expenses = await Expense.findAll({
                    where: { userId, status: { [Op.ne]: 'Rejected' }, ...where },
                    include: [{ model: User, as: 'user', attributes: ['username'] }]
                });
            }

            let genWhere = { userId, ...where };
            if (type && type !== 'All') genWhere.type = type;
            generalTransactions = await Transaction.findAll({
                where: genWhere,
                include: [{ model: User, as: 'user', attributes: ['username'] }]
            });

        } else if (role === 'Admin') {
            // Admin can see all transactions in their company's books
            const userIds = (await User.findAll({ where: { companyId }, attributes: ['id'] })).map(u => u.id);

            // If cashbookId is specified, verify it belongs to admin's company
            if (cashbookId) {
                const { Cashbook } = require('../../models');
                const book = await Cashbook.findByPk(cashbookId);
                if (!book || book.companyId !== companyId) {
                    return res.status(403).json({ message: 'Access denied: Book does not belong to your company' });
                }
            }

            if (!cashbookId && isFilteringIn && !paymentMode && !partyId && !searchTerm) {
                let allocWhere = { userId: userIds };
                if (startDate && endDate) {
                    allocWhere.createdAt = { [Op.between]: [new Date(startDate), new Date(endDate)] };
                }
                allocations = await Allocation.findAll({
                    where: allocWhere,
                    include: [{ model: User, as: 'admin', attributes: ['username'] }]
                });
            }

            if (isFilteringOut) {
                expenses = await Expense.findAll({
                    where: { userId: userIds, ...where },
                    include: [{ model: User, as: 'user', attributes: ['username'] }]
                });
            }

            let genWhere = { userId: userIds, ...where };
            if (type && type !== 'All') genWhere.type = type;
            generalTransactions = await Transaction.findAll({
                where: genWhere,
                include: [{ model: User, as: 'user', attributes: ['username'] }]
            });
        }

        const mappedAllocations = allocations.map(a => ({
            id: `a-${a.id}`,
            date: a.createdAt,
            type: 'Cash In',
            amount: a.amount,
            category: 'Allocation',
            description: 'Funds received from Admin',
            status: 'Approved',
            paymentMode: 'Online',
            user: a.admin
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
            mobileNo: e.mobileNo,
            remark: e.remark,
            user: e.user
        }));

        const mappedGeneral = generalTransactions.map(t => ({
            id: `t-${t.id}`,
            date: t.date,
            type: t.type,
            amount: t.amount,
            category: t.category || t.type,
            description: t.description,
            status: 'Approved',
            paymentMode: t.paymentMode || 'Cash',
            imageUrl: t.imageUrl,
            mobileNo: t.mobileNo,
            remark: t.remark,
            user: t.user
        }));

        const allTransactions = [...mappedAllocations, ...mappedExpenses, ...mappedGeneral].sort((a, b) => new Date(b.date) - new Date(a.date));

        res.json(allTransactions);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.createTransaction = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { type, amount, description, date, category, paymentMode, mobileNo, partyId, cashbookId, remark } = req.body;
        const numAmount = parseFloat(amount);

        if (isNaN(numAmount)) {
            await t.rollback();
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(400).json({ message: 'Invalid amount provided' });
        }

        if (!cashbookId) {
            await t.rollback();
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(400).json({ message: 'Transaction must be associated with a Book (cashbookId required).' });
        }

        let derivedPartyId = partyId;
        const book = await Cashbook.findByPk(cashbookId);
        if (!book) {
            await t.rollback();
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(404).json({ message: 'Cashbook not found' });
        }

        // Access Control
        const { role, companyId, id: userId } = req.user;
        if (role === 'User') {
            const { CashbookMember } = require('../../models');
            const member = await CashbookMember.findOne({ where: { cashbookId, userId } });
            if (!member) {
                await t.rollback();
                if (req.file) fs.unlinkSync(req.file.path);
                return res.status(403).json({ message: 'You are not assigned to this book' });
            }
        } else if (role === 'Admin') {
            if (book.companyId !== companyId) {
                await t.rollback();
                if (req.file) fs.unlinkSync(req.file.path);
                return res.status(403).json({ message: 'Access denied to this book' });
            }
        }

        if (book.partyId) derivedPartyId = book.partyId;


        let imageUrl = null;
        if (req.file) {
            // Convert absolute path to relative path for URL
            // req.file.path is absolute now.
            // We need 'uploads/bills/filename'.
            const activePath = req.file.path;
            const relativePath = path.relative(process.cwd(), activePath);
            imageUrl = relativePath.replace(/\\/g, '/');
        }

        if (type === 'Cash In') {
            const transaction = await Transaction.create({
                userId: req.user.id,
                type: 'Cash In',
                amount: numAmount,
                category: category || null,
                description,
                date: date || new Date(),
                paymentMode: paymentMode || 'Cash',
                imageUrl,
                mobileNo,
                partyId: derivedPartyId || null,
                cashbookId,
                remark
            }, { transaction: t });

            await t.commit();
            return res.status(201).json(transaction);
        }

        // Cash Out logic
        const currentBalance = await calculateBalance(req.user.id);
        if (currentBalance < numAmount) {
            await t.rollback();
            // Delete uploaded file if transaction fails
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(400).json({ message: 'Insufficient balance' });
        }

        const expense = await Expense.create({
            userId: req.user.id,
            amount: numAmount,
            description: description,
            category: category || null,
            date: date || new Date(),
            status: 'Pending',
            paymentMode: paymentMode || 'Cash',
            billUrl: imageUrl,
            mobileNo,
            partyId: derivedPartyId || null,
            cashbookId,
            remark
        }, { transaction: t });

        await t.commit();
        res.status(201).json({ ...expense.toJSON(), type: 'Cash Out' });
    } catch (err) {
        console.error(err);
        await t.rollback();
        res.status(500).json({ message: err.message });
    }
};

exports.deleteTransaction = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { id } = req.params;
        const { role, companyId } = req.user;

        // NEW POLICY: Only Admin can delete transactions
        if (role === 'User') {
            await t.rollback();
            return res.status(403).json({ message: 'Delete permission denied: Admin only' });
        }

        if (id.startsWith('a-')) {
            await t.rollback();
            return res.status(400).json({ message: 'Allocations cannot be deleted' });
        }

        if (id.startsWith('t-')) {
            const realId = id.replace('t-', '');
            // Admin can delete any transaction in their company
            const transaction = await Transaction.findByPk(realId, {
                include: [{ model: Cashbook, as: 'cashbook' }]
            });

            if (!transaction) {
                await t.rollback();
                return res.status(404).json({ message: 'Transaction not found' });
            }

            // Verify the book belongs to the admin's company
            if (transaction.cashbook && transaction.cashbook.companyId !== companyId) {
                await t.rollback();
                return res.status(403).json({ message: 'Access denied: Transaction belongs to another company' });
            }

            await transaction.destroy({ transaction: t });
            await t.commit();
            return res.json({ message: 'Transaction deleted' });
        }

        // Expense (Cash Out) deletion
        const realId = id.replace('e-', '');
        const expense = await Expense.findByPk(realId, {
            include: [{ model: Cashbook, as: 'cashbook' }]
        });

        if (!expense) {
            await t.rollback();
            return res.status(404).json({ message: 'Expense not found' });
        }

        // Verify company access
        if (expense.cashbook && expense.cashbook.companyId !== companyId) {
            await t.rollback();
            return res.status(403).json({ message: 'Access denied: Expense belongs to another company' });
        }

        if (expense.status === 'Approved') {
            await t.rollback();
            return res.status(400).json({ message: 'Approved expenses cannot be deleted' });
        }

        await expense.destroy({ transaction: t });
        await t.commit();
        return res.json({ message: 'Expense deleted' });
    } catch (err) {
        console.error(err);
        await t.rollback();
        res.status(500).json({ message: err.message });
    }
};

exports.updateTransaction = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { id } = req.params;
        const { amount, description, date, category, paymentMode, mobileNo, partyId, remark } = req.body;
        const { role, companyId } = req.user;
        const numAmount = parseFloat(amount);

        if (isNaN(numAmount)) {
            await t.rollback();
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(400).json({ message: 'Invalid amount provided' });
        }

        const imageUrl = req.file ? req.file.path.replace(/\\/g, '/') : null;

        // NEW POLICY: Only Admin can update transactions
        if (role === 'User') {
            await t.rollback();
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(403).json({ message: 'Edit permission denied: Admin only' });
        }

        if (id.startsWith('a-')) {
            await t.rollback();
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(400).json({ message: 'Allocations cannot be edited' });
        }

        if (id.startsWith('t-')) {
            const realId = id.replace('t-', '');
            const transaction = await Transaction.findByPk(realId, {
                include: [{ model: Cashbook, as: 'cashbook' }]
            });

            if (!transaction) {
                await t.rollback();
                if (req.file) fs.unlinkSync(req.file.path);
                return res.status(404).json({ message: 'Transaction not found' });
            }

            // Verify company access
            if (transaction.cashbook && transaction.cashbook.companyId !== companyId) {
                await t.rollback();
                if (req.file) fs.unlinkSync(req.file.path);
                return res.status(403).json({ message: 'Access denied: Transaction belongs to another company' });
            }

            transaction.amount = numAmount;
            transaction.description = description;
            transaction.date = date;
            transaction.category = category || null;
            transaction.paymentMode = paymentMode;
            transaction.mobileNo = mobileNo;
            transaction.partyId = partyId || null;
            if (remark) transaction.remark = remark;
            if (imageUrl) transaction.imageUrl = imageUrl;

            await transaction.save({ transaction: t });
            await t.commit();
            return res.json({ message: 'Transaction updated successfully' });

        } else {
            const realId = id.replace('e-', '');
            const expense = await Expense.findByPk(realId, {
                include: [{ model: Cashbook, as: 'cashbook' }]
            });

            if (!expense) {
                await t.rollback();
                if (req.file) fs.unlinkSync(req.file.path);
                return res.status(404).json({ message: 'Expense not found' });
            }

            // Verify company access
            if (expense.cashbook && expense.cashbook.companyId !== companyId) {
                await t.rollback();
                if (req.file) fs.unlinkSync(req.file.path);
                return res.status(403).json({ message: 'Access denied: Expense belongs to another company' });
            }

            if (expense.status === 'Approved') {
                await t.rollback();
                if (req.file) fs.unlinkSync(req.file.path);
                return res.status(400).json({ message: 'Approved expenses cannot be edited' });
            }

            // Check if increased amount is affordable for the OWNER of the expense
            const diff = parseFloat(amount) - parseFloat(expense.amount);
            if (diff > 0) {
                const ownerBalance = await calculateBalance(expense.userId);
                if (ownerBalance < diff) {
                    await t.rollback();
                    if (req.file) fs.unlinkSync(req.file.path);
                    return res.status(400).json({ message: 'Insufficient balance for this update' });
                }
            }

            expense.amount = numAmount;
            expense.description = description;
            expense.date = date;
            expense.category = category || null;
            expense.paymentMode = paymentMode;
            expense.mobileNo = mobileNo;
            expense.partyId = partyId || null;
            if (remark) expense.remark = remark;
            if (imageUrl) expense.billUrl = imageUrl;

            await expense.save({ transaction: t });
            await t.commit();
            return res.json({ message: 'Expense updated successfully' });
        }
    } catch (err) {
        await t.rollback();
        if (req.file) fs.unlinkSync(req.file.path);
        res.status(500).json({ message: err.message });
    }
};
