const jwt = require('jsonwebtoken');
const { User } = require('../../models');

const auth = async (req, res, next) => {
    try {
        const authHeader = req.header('Authorization');

        if (!authHeader) {
            return res.status(401).json({ message: 'No authentication token provided' });
        }

        const token = authHeader.replace('Bearer ', '');
        if (!token || token === authHeader) {
            return res.status(401).json({ message: 'Malformed authentication token' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Fetch fresh user data including soft-deleted to check status
        const user = await User.findByPk(decoded.id, { paranoid: false });

        if (!user) {
            return res.status(401).json({ message: 'User account no longer exists' });
        }

        if (user.deletedAt) {
            return res.status(401).json({ message: 'User account has been deleted' });
        }

        if (user.isActive === false) {
            return res.status(403).json({ message: 'Account is inactive or pending approval' });
        }

        req.user = user;
        next();
    } catch (err) {
        console.error('Auth Error:', err.message);
        res.status(401).json({ message: 'Invalid or expired token', detailed: err.message });
    }
};

const superAdminOnly = (req, res, next) => {
    if (req.user.role !== 'SuperAdmin') {
        return res.status(403).json({ message: 'Access denied: Super Admin only' });
    }
    next();
};

const adminOnly = (req, res, next) => {
    if (req.user.role !== 'Admin') {
        return res.status(403).json({ message: 'Access denied: Admin only' });
    }
    next();
};

const adminOrSuperAdmin = (req, res, next) => {
    if (!['Admin', 'SuperAdmin'].includes(req.user.role)) {
        return res.status(403).json({ message: 'Access denied: Resticted to Admins' });
    }
    next();
};

// Middleware to validate book access for users
const validateBookAccess = async (req, res, next) => {
    try {
        const { role, id: userId, companyId } = req.user;
        const cashbookId = req.params.id || req.params.cashbookId || req.body.cashbookId || req.query.cashbookId;

        if (!cashbookId) {
            return res.status(400).json({ message: 'Book ID is required' });
        }

        const { Cashbook, CashbookMember } = require('../../models');

        const book = await Cashbook.findByPk(cashbookId);
        if (!book) {
            return res.status(404).json({ message: 'Book not found' });
        }

        // SuperAdmin: BLOCKED from accessing books
        if (role === 'SuperAdmin') {
            return res.status(403).json({ message: 'Access denied: SuperAdmin cannot access books' });
        }

        // Admin: Can access books in their company only
        if (role === 'Admin') {
            if (book.companyId !== companyId) {
                return res.status(403).json({ message: 'Access denied: Book belongs to another company' });
            }
            return next();
        }

        // User: Can only access assigned books
        if (role === 'User') {
            const member = await CashbookMember.findOne({
                where: { cashbookId, userId }
            });
            if (!member) {
                return res.status(403).json({ message: 'Access denied: You are not assigned to this book' });
            }
            return next();
        }

        return res.status(403).json({ message: 'Access denied' });
    } catch (err) {
        console.error('Book access validation error:', err);
        return res.status(500).json({ message: 'Error validating book access' });
    }
};

// Block SuperAdmin from accessing books/transactions
const blockSuperAdminFromBooks = (req, res, next) => {
    if (req.user.role === 'SuperAdmin') {
        return res.status(403).json({ message: 'Access denied: SuperAdmin cannot access books or transactions' });
    }
    next();
};

module.exports = {
    auth,
    superAdminOnly,
    adminOnly,
    adminOrSuperAdmin,
    validateBookAccess,
    blockSuperAdminFromBooks
};
