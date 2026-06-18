const router = require('express').Router();
const { auth } = require('../../shared/middleware/auth');
const { validate, registerSchema, loginSchema } = require('../../shared/middleware/validation');
const {
    register,
    login,
    getProfile,
    updateProfile,
    forgotPassword,
    resetPassword,
    changePassword
} = require('./auth.controller');

// Public
router.post('/login', validate(loginSchema), login);
router.post('/register', validate(registerSchema), register);
router.post('/forgot-password', forgotPassword);
router.put('/resetpassword/:resetToken', resetPassword);

// Protected
router.get('/profile', auth, getProfile);
router.put('/profile', auth, updateProfile);
router.put('/password', auth, changePassword);

module.exports = router;
