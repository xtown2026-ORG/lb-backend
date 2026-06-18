const { Cashbook, Party, CashbookMember, User, Transaction, Expense, Allocation } = require('../../models');
const { Op } = require('sequelize');

exports.createBook = async (req, res) => {
    try {
        const { name, partyId, openingBalance } = req.body;
        const { id: userId, companyId } = req.user;

        let party = null;
        if (partyId) {
            party = await Party.findByPk(partyId);
            if (!party) {
                return res.status(404).json({ message: 'Party not found' });
            }
        }

        const book = await Cashbook.create({
            name,
            partyId: partyId || null,
            userId,
            companyId,
            openingBalance: openingBalance || 0,
            currentBalance: openingBalance || 0
        });

        // Automatically add the creator as a member
        await CashbookMember.create({
            cashbookId: book.id,
            userId
        });

        res.status(201).json(book);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getBooks = async (req, res) => {
    try {
        const { partyId } = req.query;
        const { role, companyId, id: userId } = req.user;

        const where = {};
        if (partyId) where.partyId = partyId;

        // Access Control
        if (role === 'Admin' || role === 'User') {
            // See all books in their company
            where.companyId = companyId;
        }
        // SuperAdmin sees all by default (if route access is allowed)

        const books = await Cashbook.findAll({
            where,
            include: [
                { model: Party, as: 'party' }
            ],
            order: [['createdAt', 'DESC']]
        });

        // Calculate actual currentBalance for each book for reliable dashboard display
        const booksWithBalance = await Promise.all(books.map(async (book) => {
            const [txs, exps] = await Promise.all([
                Transaction.findAll({ where: { cashbookId: book.id } }),
                Expense.findAll({ where: { cashbookId: book.id, status: { [Op.ne]: 'Rejected' } } })
            ]);

            let totalIn = 0;
            let totalOut = 0;

            txs.forEach(t => {
                const val = Number(t.amount) || 0;
                if (t.type === 'Cash In') totalIn += val;
                else if (t.type === 'Cash Out') totalOut += val;
            });

            exps.forEach(e => {
                totalOut += (Number(e.amount) || 0);
            });

            const openingBal = Number(book.openingBalance) || 0;
            const currentBalance = openingBal + totalIn - totalOut;

            const bookData = book.get({ plain: true });
            return {
                ...bookData,
                currentBalance: currentBalance
            };
        }));

        res.json(booksWithBalance);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getBookById = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, companyId, id: userId } = req.user;

        const book = await Cashbook.findByPk(id, {
            include: [{ model: Party, as: 'party' }]
        });

        if (!book) return res.status(404).json({ message: 'Cashbook not found' });


        // Calculate correct balance before returning
        const [txs, exps] = await Promise.all([
            Transaction.findAll({ where: { cashbookId: book.id } }),
            Expense.findAll({ where: { cashbookId: book.id, status: { [Op.ne]: 'Rejected' } } })
        ]);

        let totalIn = 0;
        let totalOut = 0;

        txs.forEach(t => {
            const val = Number(t.amount) || 0;
            if (t.type === 'Cash In') totalIn += val;
            else if (t.type === 'Cash Out') totalOut += val;
        });

        exps.forEach(e => {
            totalOut += (Number(e.amount) || 0);
        });

        const openingBal = Number(book.openingBalance) || 0;
        const currentBalance = openingBal + totalIn - totalOut;

        const bookData = book.get({ plain: true });
        res.json({
            ...bookData,
            currentBalance: currentBalance
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.updateBook = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, partyId, openingBalance } = req.body;
        const { role, companyId } = req.user;

        const book = await Cashbook.findByPk(id);
        if (!book) return res.status(404).json({ message: 'Cashbook not found' });


        await book.update({
            name: name || book.name,
            partyId: partyId !== undefined ? partyId : book.partyId,
            openingBalance: openingBalance !== undefined ? openingBalance : book.openingBalance
        });

        res.json(book);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.deleteBook = async (req, res) => {
    try {
        const { id } = req.params;
        const { role, companyId } = req.user;

        const book = await Cashbook.findByPk(id);
        if (!book) return res.status(404).json({ message: 'Cashbook not found' });


        await book.destroy();
        res.json({ message: 'Cashbook deleted successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// Member Management
exports.addMember = async (req, res) => {
    try {
        const { id: cashbookId } = req.params;
        const { userId } = req.body;
        const { role, companyId } = req.user;

        const book = await Cashbook.findByPk(cashbookId);
        if (!book) return res.status(404).json({ message: 'Cashbook not found' });


        const user = await User.findByPk(userId);
        if (!user || user.companyId !== companyId) {
            return res.status(404).json({ message: 'User not found in your company' });
        }

        const [member, created] = await CashbookMember.findOrCreate({
            where: { cashbookId, userId }
        });

        if (!created) {
            return res.status(400).json({ message: 'User is already a member of this book' });
        }

        res.status(201).json(member);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getMembers = async (req, res) => {
    try {
        const { id: cashbookId } = req.params;
        const { role, companyId } = req.user;

        const book = await Cashbook.findByPk(cashbookId);
        if (!book) return res.status(404).json({ message: 'Cashbook not found' });


        const members = await Cashbook.findByPk(cashbookId, {
            include: [{
                model: User,
                as: 'members',
                attributes: ['id', 'username', 'email', 'role']
            }]
        });

        res.json(members.members);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.removeMember = async (req, res) => {
    try {
        const { id: cashbookId, userId } = req.params;
        const { role, companyId } = req.user;

        const book = await Cashbook.findByPk(cashbookId);
        if (!book) return res.status(404).json({ message: 'Cashbook not found' });


        await CashbookMember.destroy({
            where: { cashbookId, userId }
        });

        res.json({ message: 'Member removed successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
