const crypto = require('crypto');
const { Op } = require('sequelize');
const { User, Company } = require('../../models');
const sequelize = require('../../config/database');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { logEvent } = require('../../shared/services/loggerService');

// Configure Email Transporter
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: false, // true for 465, false for other ports
    auth: {
        user: process.env.FROM_EMAIL || process.env.EMAIL_USER,
        pass: process.env.SMTP_PASSWORD || process.env.EMAIL_PASS
    }
});

const sendEmail = async (options) => {
    const mailOptions = {
        from: process.env.FROM_EMAIL,
        to: options.email,
        subject: options.subject,
        html: options.message
    };
    await transporter.sendMail(mailOptions);
};

const register = async (req, res) => {
    // Public registration is disabled. Companies are created by Super Admin.
    return res.status(403).json({ message: 'Public registration is disabled. Please contact Super Admin.' });
};

const login = async (req, res) => {
    try {
        const { username, password } = req.body;
        // Allow login with email or username
        const user = await User.findOne({
            where: {
                [Op.or]: [
                    { username: username },
                    { email: username }
                ]
            }
        });

        if (user) {
            const isMatch = await user.comparePassword(password);
            if (!isMatch) {
                await logEvent('Login Failed', `Invalid password for user: ${username}`, null, req.ip, 'Warning');
                return res.status(401).json({ message: 'Invalid credentials' });
            }

            if (!user.isActive) {
                await logEvent('Login Failed', `Inactive user attempted login: ${username}`, user.id, req.ip, 'Warning');
                return res.status(403).json({ message: 'Account is pending approval or inactive. Please contact your administrator.' });
            }
        } else {
            await logEvent('Login Failed', `User not found: ${username}`, null, req.ip, 'Warning');
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const token = jwt.sign(
            { id: user.id, role: user.role, companyId: user.companyId },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
        );

        await logEvent('Login', `User logged in: ${username}`, user.id, req.ip, 'Success');

        res.json({
            token,
            user: {
                id: user.id,
                name: user.username,
                username: user.username,
                role: user.role
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        const user = await User.findOne({ where: { email } });

        if (!user) {
            return res.status(404).json({ message: 'No user found with this email' });
        }

        // Generate Reset Token
        const resetToken = crypto.randomBytes(20).toString('hex');

        // Hash and set to resetPasswordToken
        user.resetPasswordToken = crypto
            .createHash('sha256')
            .update(resetToken)
            .digest('hex');

        user.resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

        await user.save();

        // Create reset url (Frontend URL)
        // Assuming Frontend runs on localhost:3000 or derived from origin
        const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173'; // Vite default
        const resetUrl = `${clientUrl}/reset-password/${resetToken}`;

        const message = `
            <h1>Password Reset Request</h1>
            <p>You have requested a password reset. Please click the link below to verify your email and set a new password:</p>
            <a href="${resetUrl}" clicktracking=off>${resetUrl}</a>
            <p>If you did not make this request, please ignore this email.</p>
        `;

        try {
            await sendEmail({
                email: user.email,
                subject: 'Ledger Book App - Password Reset',
                message
            });

            res.status(200).json({ success: true, data: 'Email sent' });
        } catch (err) {
            console.error(err);
            user.resetPasswordToken = null;
            user.resetPasswordExpire = null;
            await user.save();
            return res.status(500).json({ message: 'Email could not be sent' });
        }
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

const resetPassword = async (req, res) => {
    try {
        // Get hashed token
        const resetPasswordToken = crypto
            .createHash('sha256')
            .update(req.params.resetToken)
            .digest('hex');

        const user = await User.findOne({
            where: {
                resetPasswordToken,
                resetPasswordExpire: { [Op.gt]: Date.now() }
            }
        });

        if (!user) {
            return res.status(400).json({ message: 'Invalid token or token has expired' });
        }

        // Set new password
        user.password = req.body.password;
        user.resetPasswordToken = null;
        user.resetPasswordExpire = null;

        await user.save();

        res.status(200).json({
            success: true,
            data: 'Password updated successfully'
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

const getProfile = async (req, res) => {
    try {
        const user = await User.findByPk(req.user.id, {
            attributes: { exclude: ['password'] }
        });
        res.json(user);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const updateProfile = async (req, res) => {
    try {
        const { username, email } = req.body;
        const user = await User.findByPk(req.user.id);

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Check availability if changing username/email
        if (username && username !== user.username) {
            const exists = await User.findOne({ where: { username } });
            if (exists) return res.status(400).json({ message: 'Username already taken' });
            user.username = username;
        }

        if (email && email !== user.email) {
            const exists = await User.findOne({ where: { email } });
            if (exists) return res.status(400).json({ message: 'Email already in use' });
            user.email = email;
        }

        await user.save();

        await logEvent('Profile Update', `User updated profile: ${user.username}`, user.id, req.ip, 'Success');

        res.json({
            message: 'Profile updated successfully',
            user: {
                id: user.id,
                name: user.username,
                username: user.username,
                email: user.email,
                role: user.role
            }
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const user = await User.findByPk(req.user.id);

        const isMatch = await user.comparePassword(currentPassword);
        if (!isMatch) {
            await logEvent('Password Change Failed', `Incorrect current password for user: ${user.username}`, user.id, req.ip, 'Warning');
            return res.status(400).json({ message: 'Incorrect current password' });
        }

        user.password = newPassword;
        await user.save();

        await logEvent('Password Change', `User changed password: ${user.username}`, user.id, req.ip, 'Success');

        res.json({ message: 'Password changed successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

module.exports = { register, login, forgotPassword, resetPassword, getProfile, updateProfile, changePassword };
