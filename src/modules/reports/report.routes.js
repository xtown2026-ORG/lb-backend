const router = require('express').Router();
const { auth } = require('../../shared/middleware/auth');
const { getReport } = require('./report.controller');

router.get('/', auth, getReport);

module.exports = router;
