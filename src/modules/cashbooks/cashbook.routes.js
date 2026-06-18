const express = require('express');
const router = express.Router();
const controller = require('./cashbook.controller');
const { auth, adminOnly, blockSuperAdminFromBooks, validateBookAccess, adminOrSuperAdmin } = require('../../shared/middleware/auth');

// Apply auth middleware to all routes
router.use(auth);

// Block SuperAdmin from all book operations
router.use(blockSuperAdminFromBooks);

// Book CRUD - Admin can create/manage, User can only view assigned
router.post('/', adminOnly, controller.createBook);
router.get('/', controller.getBooks);
router.get('/:id', validateBookAccess, controller.getBookById);
router.put('/:id', validateBookAccess, adminOnly, controller.updateBook);
router.delete('/:id', validateBookAccess, adminOnly, controller.deleteBook);

// Member Management - Admin only
router.post('/:id/members', validateBookAccess, adminOnly, controller.addMember);
router.get('/:id/members', validateBookAccess, controller.getMembers);
router.delete('/:id/members/:userId', validateBookAccess, adminOnly, controller.removeMember);

module.exports = router;
