const { User, Allocation, Expense, Company } = require('../../models');
const { Op } = require('sequelize');
const sequelize = require('../../config/database');
const { logEvent } = require('../../shared/services/loggerService');

// --- SUPER ADMIN ONLY: Create Company & Admin ---
exports.createCompany = async (req, res) => {
    // This should function similarly to the old 'register' but protected
    const t = await sequelize.transaction();
    try {
        const { companyName, username, email, password } = req.body;

        // 1. Validate Company Name
        const existingCompany = await Company.findOne({ where: { name: companyName } });
        if (existingCompany) {
            await t.rollback();
            return res.status(400).json({ message: 'Company name already registered' });
        }

        // 2. Validate Username/Email
        const existingUser = await User.findOne({
            where: {
                [Op.or]: [{ username }, { email }]
            }
        });
        if (existingUser) {
            await t.rollback();
            return res.status(400).json({ message: 'Username or Email already taken' });
        }

        // 3. Create Company
        const company = await Company.create({
            name: companyName,
            status: 'Active'
        }, { transaction: t });

        // 4. Create Admin User
        const admin = await User.create({
            username,
            email,
            password,
            role: 'Admin',
            companyId: company.id,
            isActive: true,
            createdBy: req.user.id
        }, { transaction: t });

        await t.commit();
        await logEvent('Create Company', `Company ${companyName} created with Admin ${username}`, req.user.id, req.ip, 'Success');
        res.status(201).json({ message: 'Company and Admin created successfully', company, admin });

    } catch (err) {
        await t.rollback();
        await logEvent('Create Company', `Failed to create company: ${req.body.companyName}`, req.user.id, req.ip, 'Error');
        res.status(500).json({ message: err.message });
    }
};

exports.getCompanyUsers = async (req, res) => {
    try {
        const where = { role: 'User' };
        if (req.user.role !== 'SuperAdmin') {
            where.companyId = req.user.companyId;
        }

        const users = await User.findAll({
            where,
            attributes: { exclude: ['password'] }
        });
        res.json(users);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.createUser = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { username: providedUsername, password, role, status, assignedAmount, companyId: providedCompanyId } = req.body;
        let { email } = req.body;
        if (email === '') email = null;

        // Generate username logic
        let username = providedUsername;
        if (!username && email) {
            username = email.split('@')[0];
        } else if (!username) {
            // Fallback if no username and no email. Usually frontend blocks this.
            // Could return error.
            return res.status(400).json({ message: "Username or Email is required" });
        }

        // --- STRICT ENFORCEMENT RULES ---
        let targetCompanyId = req.user.companyId;
        let targetRole = 'User'; // Default role for created accounts

        if (req.user.role === 'SuperAdmin') {
            // Super Admin MUST specify company (by ID or Name)
            if (providedCompanyId) {
                if (isNaN(providedCompanyId)) {
                    const company = await Company.findOne({ where: { name: providedCompanyId } });
                    if (!company) {
                        await t.rollback();
                        return res.status(404).json({ message: `Company name '${providedCompanyId}' not found.` });
                    }
                    targetCompanyId = company.id;
                } else {
                    targetCompanyId = providedCompanyId;
                }
            } else {
                await t.rollback();
                return res.status(400).json({ message: 'company_id is mandatory when Super Admin creates accounts' });
            }
            // Super Admin can specify role (Admin or User)
            targetRole = role || 'Admin';
        } else if (req.user.role === 'Admin') {
            // Admin can ONLY create users for their OWN company
            // IGNORE companyId and role from request body (Strict Enforcement)
            targetCompanyId = req.user.companyId;
            targetRole = 'User';
        } else {
            // Users cannot create accounts
            await t.rollback();
            return res.status(403).json({ message: 'Access denied: Users cannot create accounts' });
        }

        // Create User
        const user = await User.create({
            username,
            email,
            password,
            companyId: targetCompanyId,
            role: targetRole,
            isActive: status !== 'inactive', // Default to active if not explicitly inactive
            createdBy: req.user.id
        }, { transaction: t });

        // Handle Initial Allocation
        if (assignedAmount && !isNaN(parseFloat(assignedAmount)) && parseFloat(assignedAmount) > 0) {
            await Allocation.create({
                adminId: req.user.id,
                userId: user.id,
                amount: parseFloat(assignedAmount),
                formattedDate: new Date()
            }, { transaction: t });
            // Note: Wallet Balance is calculated, no need to update User model
        }

        await t.commit();
        await logEvent('Create User', `User created: ${username}`, req.user.id, req.ip, 'Success');
        res.status(201).json({ message: 'User created successfully', user });
    } catch (err) {
        await t.rollback();
        await logEvent('Create User', `Failed: ${err.message}`, req.user.id, req.ip, 'Error');
        res.status(500).json({ message: err.message });
    }
};

exports.toggleUserStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const where = { id };
        if (req.user.role !== 'SuperAdmin') {
            where.companyId = req.user.companyId;
        }
        const user = await User.findOne({ where });
        if (!user) return res.status(404).json({ message: 'User not found' });

        user.isActive = !user.isActive;
        await user.save();
        res.json({ message: `User ${user.isActive ? 'activated' : 'deactivated'}` });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.allocateCash = async (req, res) => {
    try {
        const { userId, amount } = req.body;
        const user = await User.findOne({ where: { id: userId, companyId: req.user.companyId } });

        if (!user) return res.status(404).json({ message: 'User not found in your company' });

        await Allocation.create({
            adminId: req.user.id,
            userId: user.id,
            amount: parseFloat(amount),
            formattedDate: new Date()
        });

        // No balance update needed
        await logEvent('Allocate Cash', `Allocated ${amount} to ${user.username}`, req.user.id, req.ip, 'Success');
        res.json({ message: 'Cash allocated successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.approveExpense = async (req, res) => {
    try {
        const { id } = req.params;
        const expense = await Expense.findOne({
            where: { id },
            include: [{ model: User, as: 'user', where: { companyId: req.user.companyId } }]
        });

        if (!expense) return res.status(404).json({ message: 'Expense not found' });
        if (expense.status !== 'Pending') return res.status(400).json({ message: 'Already processed' });

        expense.status = 'Approved';
        await expense.save();
        res.json({ message: 'Expense approved' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.rejectExpense = async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const expense = await Expense.findOne({
            where: { id },
            include: [{ model: User, as: 'user', where: { companyId: req.user.companyId } }]
        });

        if (!expense) return res.status(404).json({ message: 'Expense not found' });
        if (expense.status !== 'Pending') return res.status(400).json({ message: 'Already processed' });

        expense.status = 'Rejected';
        expense.rejectionReason = reason || 'Admin Rejected';
        await expense.save();

        // No refund logic needed as balance is calculated from (Allocations - Approved/Pending Expenses) or (Allocations - (Total - Rejected))
        // Actually, if balance = Allocated - Spent. Spent usually implies Approved? Or Pending too?
        // Usually Pending reduces "Available Balance". Rejected releases it.
        // So strict definition: Available = Allocated - (Pending + Approved).
        // So Rejected naturally excludes it.

        res.json({ message: 'Expense rejected' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getCompanyStats = async (req, res) => {
    try {
        const users = await User.findAll({
            where: { companyId: req.user.companyId, role: 'User' },
            include: [
                { model: Allocation, as: 'allocationsReceived' },
                { model: Expense, as: 'expenses' }
            ]
        });

        const stats = users.map(u => {
            const totalAllocated = u.allocationsReceived.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);

            // "Spent" usually means Approved + Pending (blocked funds)
            // Rejected expenses are ignored
            const activeExpenses = u.expenses.filter(e => e.status !== 'Rejected');
            const totalSpent = activeExpenses.reduce((acc, curr) => acc + parseFloat(curr.amount || 0), 0);

            const currentBalance = totalAllocated - totalSpent;

            return {
                name: u.username,
                walletBalance: currentBalance.toFixed(2), // Calculated field
                totalAllocated,
                totalSpent,
                pendingExpenses: u.expenses.filter(e => e.status === 'Pending').length
            };
        });

        res.json(stats);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.updateUser = async (req, res) => {
    try {
        const { id } = req.params;
        const { username, email, password, status } = req.body;

        const where = { id };
        if (req.user.role !== 'SuperAdmin') {
            where.companyId = req.user.companyId;
        }
        const user = await User.findOne({ where });
        if (!user) return res.status(404).json({ message: 'User not found' });

        if (email) user.email = email;
        if (password && password.trim() !== '') user.password = password;
        if (username) {
            const existing = await User.findOne({ where: { username, id: { [Op.ne]: id } } });
            if (existing) return res.status(400).json({ message: 'Username already in use' });
            user.username = username;
        }

        if (status) {
            user.isActive = status === 'active';
        }

        await user.save();
        res.json({ message: 'User updated successfully', user });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
