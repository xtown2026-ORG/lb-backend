const { SystemLog } = require('../../models');

/**
 * Logs a system event.
 * @param {string} action - Short description of action (e.g., 'Login', 'Create User').
 * @param {string} details - Detailed info (e.g., 'User created: john_doe').
 * @param {number|null} userId - ID of the user performing the action (optional).
 * @param {string|null} ipAddress - IP address of the request (optional).
 * @param {string} status - 'Success', 'Warning', 'Error', 'Info'.
 */
exports.logEvent = async (action, details, userId = null, ipAddress = null, status = 'Info') => {
    try {
        await SystemLog.create({
            action,
            details,
            userId,
            ipAddress,
            status
        });
    } catch (err) {
        console.error('Failed to write system log:', err);
        // Do not throw, so main flow isn't interrupted by logging failure
    }
};
