const { Party, Transaction, Expense } = require('../../models');
const { Op } = require('sequelize');

exports.getParties = async (req, res) => {
    try {
        const parties = await Party.findAll({
            where: { companyId: req.user.companyId },
            include: [
                { model: Transaction, as: 'transactions', required: false },
                { model: Expense, as: 'expenses', required: false }
            ],
            order: [['createdAt', 'DESC']]
        });

        const partiesWithBalance = parties.map(p => {
            const party = p.toJSON();
            let balance = 0;

            // Logic: Positive Balance = They Owe Us (Get). Negative = We Owe Them (Give).
            // Cash Out (Giving money/Asset) -> Increases Receivable (+).
            // Cash In (Receiving money) -> Decreases Receivable (-).

            if (party.transactions) {
                party.transactions.forEach(t => {
                    const amt = parseFloat(t.amount);
                    if (t.type === 'Cash In') {
                        balance -= amt;
                    } else {
                        balance += amt;
                    }
                });
            }

            if (party.expenses) {
                party.expenses.forEach(e => {
                    balance += parseFloat(e.amount);
                });
            }

            // Determine status
            if (balance < 0) {
                party.type = 'give'; // We owe them
                party.balance = Math.abs(balance);
            } else {
                party.type = 'get'; // They owe us
                party.balance = Math.abs(balance);
            }

            // Optional: Sort ledger locally if needed, but not for list view
            delete party.transactions;
            delete party.expenses;

            return party;
        });

        res.json(partiesWithBalance);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.createParty = async (req, res) => {
    try {
        const { name, phone, notes } = req.body;
        const existingParty = await Party.findOne({
            where: { companyId: req.user.companyId, name: name }
        });
        if (existingParty) return res.status(400).json({ message: 'Party with this name already exists' });

        const party = await Party.create({
            companyId: req.user.companyId,
            name, phone, notes
        });
        res.status(201).json(party);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.updateParty = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, phone, notes } = req.body;
        const party = await Party.findOne({ where: { id, companyId: req.user.companyId } });
        if (!party) return res.status(404).json({ message: 'Party not found' });

        party.name = name;
        party.phone = phone;
        party.notes = notes;
        await party.save();
        res.json(party);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getPartyLedger = async (req, res) => {
    try {
        const { id } = req.params;

        // 1. Fetch Transactions (Cash In/Out) associated with party
        // Note: Transaction model needs association setup or raw query? 
        // We added partyId to Transaction table.
        const transactions = await Transaction.findAll({
            where: { partyId: id, userId: req.user.id } // Assuming user scope or company scope? Transactions has userId.
            // Ideally should be companyId scope if possible, but Transaction only has userId? 
            // Transaction model has userId. 
            // Admin can see all? 
            // Let's stick to userId for now or check if we need company checking. 
            // Usually Parties are per Company. Transactions are per User. 
            // If User is part of Company, it's fine.
        });

        // 2. Fetch Expenses associated with party
        const expenses = await Expense.findAll({
            where: { partyId: id, userId: req.user.id }
        });

        // 3. Normalize
        const ledger = [];

        transactions.forEach(t => {
            ledger.push({
                id: `t-${t.id}`,
                date: t.date,
                amount: parseFloat(t.amount),
                type: t.type, // 'Cash In' or 'Cash Out' as stored in DB
                category: t.category,
                description: t.description,
                paymentMode: t.paymentMode || 'Cash',
                imageUrl: t.imageUrl,
                mobileNo: t.mobileNo
            });
        });

        expenses.forEach(e => {
            ledger.push({
                id: `e-${e.id}`,
                date: e.date,
                amount: parseFloat(e.amount),
                type: 'Cash Out', // Expenses are always Cash Out
                category: e.category,
                description: e.description,
                paymentMode: e.paymentMode || 'Cash',
                imageUrl: e.billUrl, // Map billUrl to imageUrl
                mobileNo: e.mobileNo
            });
        });

        // Sort by date desc
        ledger.sort((a, b) => new Date(b.date) - new Date(a.date));

        res.json(ledger);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
