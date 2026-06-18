const router = require('express').Router();
const { auth } = require('../../shared/middleware/auth');
const upload = require('../../shared/middleware/upload');
const { validate, expenseSchema } = require('../../shared/middleware/validation');
const {
    addExpense,
    getWallet,
    getExpenses
} = require('./expense.controller');

router.get('/', auth, getExpenses);
router.post('/', auth, upload.single('bill'), validate(expenseSchema), addExpense);

router.get('/wallet', auth, getWallet);

module.exports = router;
