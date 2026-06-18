const router = require('express').Router();
const { auth, adminOnly, adminOrSuperAdmin } = require('../../shared/middleware/auth');
const { validate, createUserSchema, allocationSchema } = require('../../shared/middleware/validation');
const {
    getCompanyUsers,
    createUser,
    toggleUserStatus,
    updateUser,
    allocateCash,
    approveExpense,
    rejectExpense,
    getCompanyStats
} = require('./admin.controller');

// User Management (Admin Only)
router.get('/users', auth, adminOnly, getCompanyUsers);
router.post('/users', auth, adminOnly, validate(createUserSchema), createUser);
router.put('/users/:id', auth, adminOnly, updateUser);
router.put('/users/:id/status', auth, adminOnly, toggleUserStatus);

// Cash Allocation (Admin Only)
router.post('/allocation', auth, adminOnly, validate(allocationSchema), allocateCash);

// Expense Approvals (Admin Only)
router.put('/expenses/:id/approve', auth, adminOnly, approveExpense);
router.put('/expenses/:id/reject', auth, adminOnly, rejectExpense);

// Stats (Admin Only)
router.get('/stats', auth, adminOnly, getCompanyStats);

module.exports = router;
