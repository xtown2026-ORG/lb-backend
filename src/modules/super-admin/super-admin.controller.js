const { Company, User, SystemLog } = require('../../models');
const { logEvent } = require('../../shared/services/loggerService');

exports.createCompany = async (req, res) => {
    try {
        const { name } = req.body;
        const company = await Company.create({ name });
        await logEvent('Create Company', `Company created: ${name}`, req.user.id, req.ip, 'Success');
        res.status(201).json(company);
    } catch (err) {
        await logEvent('Create Company', `Failed to create company: ${req.body.name}`, req.user.id, req.ip, 'Error');
        res.status(500).json({ message: err.message });
    }
};

exports.getCompanies = async (req, res) => {
    try {
        const companies = await Company.findAll({
            attributes: ['id', 'name', 'status'],
            include: [{
                model: User,
                as: 'users',
                where: { role: 'Admin' },
                required: false,
                attributes: ['id', 'username', 'email']
            }]
        });

        res.status(200).json(companies);
    } catch (err) {
        console.error('Get companies error:', err);
        res.status(500).json({ message: 'Failed to fetch companies' });
    }
};


exports.toggleCompanyStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const company = await Company.findByPk(id);
        if (!company) return res.status(404).json({ message: 'Company not found' });

        const oldStatus = company.status;
        company.status = company.status === 'Active' ? 'Inactive' : 'Active';
        await company.save();

        await logEvent('Update Company', `Company ${company.name} status changed from ${oldStatus} to ${company.status}`, req.user.id, req.ip, 'Success');
        res.json({ message: `Company ${company.status}`, company });
    } catch (err) {
        await logEvent('Update Company', `Failed to update company status for ID: ${req.params.id}`, req.user.id, req.ip, 'Error');
        res.status(500).json({ message: err.message });
    }
};

exports.createAdmin = async (req, res) => {
    try {
        let { username, email, password, companyId, status, role } = req.body;

        // --- STRICT ENFORCEMENT ---
        // Super Admin can ONLY create Admins
        const targetRole = 'Admin';

        // Generate username if missing
        if (!username) {
            if (email) username = email.split('@')[0];
            else return res.status(400).json({ message: 'Username is required' });
        }

        let company;
        if (!isNaN(companyId)) {
            company = await Company.findByPk(companyId);
        } else {
            company = await Company.findOne({ where: { name: companyId } });
        }

        if (!company) return res.status(404).json({ message: `Company '${companyId}' not found` });

        const existingUser = await User.findOne({ where: { username } });
        if (existingUser) return res.status(400).json({ message: 'Username taken' });

        const admin = await User.create({
            username,
            email,
            password,
            companyId: company.id,
            role: targetRole,
            isActive: status === 'active' || status === true || status === undefined
        });

        await logEvent('Create User', `User created: ${username} (Role: ${targetRole})`, req.user.id, req.ip, 'Success');
        res.status(201).json({ message: 'Account created successfully', user: admin });
    } catch (err) {
        await logEvent('Create User', `Failed: ${err.message}`, req.user.id, req.ip, 'Error');
        res.status(500).json({ message: err.message });
    }
};

exports.getSuperAdminStats = async (req, res) => {
    try {
        const companies = await Company.findAll({ paranoid: false });
        const totalCompanies = companies.length;
        const activeCompanies = companies.filter(c => c.status === 'Active' && !c.deletedAt).length;
        const inactiveCompanies = companies.filter(c => c.status === 'Inactive' && !c.deletedAt).length;
        const deletedCompanies = companies.filter(c => c.deletedAt).length;

        res.json({
            totalCompanies,
            activeCompanies,
            inactiveCompanies,
            deletedCompanies
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getAllAdmins = async (req, res) => {
    try {
        const admins = await User.findAll({
            where: { role: 'Admin' },
            attributes: { exclude: ['password'] },
            include: [{ model: Company, as: 'company', attributes: ['name', 'id'] }]
        });
        res.json(admins);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.updateAdmin = async (req, res) => {
    try {
        const { id } = req.params;
        const { username, email, password, isActive, companyId } = req.body;

        const admin = await User.findOne({ where: { id, role: 'Admin' } });
        if (!admin) return res.status(404).json({ message: 'Admin not found' });

        if (username) admin.username = username;
        if (email) admin.email = email;
        if (password && password.trim() !== '') admin.password = password; // Hook will hash it
        if (typeof isActive === 'boolean') admin.isActive = isActive;

        if (companyId) {
            let company;
            // Check if companyId is a valid ID (int) or a Name string
            if (!isNaN(companyId)) {
                company = await Company.findByPk(companyId);
            } else {
                company = await Company.findOne({ where: { name: companyId } });
            }

            if (company) {
                admin.companyId = company.id;
            } else {
                return res.status(404).json({ message: `Company '${companyId}' not found` });
            }
        }

        await admin.save();
        await logEvent('Update Admin', `Admin updated: ${admin.username}`, req.user.id, req.ip, 'Success');
        res.json({ message: 'Admin updated successfully', admin });
    } catch (err) {
        await logEvent('Update Admin', `Failed to update admin ID: ${req.params.id}`, req.user.id, req.ip, 'Error');
        res.status(500).json({ message: err.message });
    }
};

exports.getSystemLogs = async (req, res) => {
    try {
        const logs = await SystemLog.findAll({
            limit: 50,
            order: [['timestamp', 'DESC']],
            include: [{ model: User, as: 'user', attributes: ['username', 'role'] }]
        });
        res.json(logs);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
