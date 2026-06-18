const router = require('express').Router();
const { auth, superAdminOnly } = require('../../shared/middleware/auth');
const {
    createCompany,
    getCompanies,
    toggleCompanyStatus,
    createAdmin,
    getAllAdmins,
    updateAdmin,
    getSystemLogs
} = require('./super-admin.controller');

// All routes require Super Admin
router.use(auth, superAdminOnly);

router.post('/companies', createCompany);
router.get('/companies', getCompanies);
router.put('/companies/:id/status', toggleCompanyStatus);

router.post('/admins', createAdmin);
router.get('/admins', getAllAdmins);
router.put('/admins/:id', updateAdmin);

router.get('/logs', getSystemLogs);

module.exports = router;
