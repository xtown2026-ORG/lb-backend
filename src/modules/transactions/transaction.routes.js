const router = require('express').Router();
const { auth, blockSuperAdminFromBooks } = require('../../shared/middleware/auth');
const {
    getTransactions,
    createTransaction,
    deleteTransaction,
    updateTransaction
} = require('./transaction.controller');

const upload = require('../../shared/middleware/upload');

// Block SuperAdmin from all transaction operations
router.use(auth, blockSuperAdminFromBooks);

router.get('/', getTransactions);
router.post('/', upload.single('image'), createTransaction);
router.put('/:id', upload.single('image'), updateTransaction);
router.delete('/:id', deleteTransaction);

module.exports = router;
