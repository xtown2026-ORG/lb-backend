const router = require('express').Router();
const { auth, adminOnly } = require('../../shared/middleware/auth');
const { validate, settingsSchema } = require('../../shared/middleware/validation');
const {
    getSettings,
    updateSettings
} = require('./settings.controller');

router.get('/', auth, adminOnly, getSettings);
router.put('/', auth, adminOnly, validate(settingsSchema), updateSettings);

module.exports = router;
