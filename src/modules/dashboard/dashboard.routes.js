const router = require('express').Router();
const { auth } = require('../../shared/middleware/auth');
const { getDashboard } = require('./dashboard.controller');

router.get('/', auth, getDashboard);

module.exports = router;
