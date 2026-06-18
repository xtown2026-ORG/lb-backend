const uuid = require('uuid');
const { DataTypes } = require('sequelize');

const uuidToBuffer = (uuidStr) => {
    if (!uuidStr) return null;
    // Remove dashes and convert to buffer
    const hex = uuidStr.replace(/-/g, '');
    return Buffer.from(hex, 'hex');
};

const bufferToUuid = (buffer) => {
    if (!buffer) return null;
    // Buffer to hex string
    const hex = buffer.toString('hex');
    // Format as UUID
    return [
        hex.substr(0, 8),
        hex.substr(8, 4),
        hex.substr(12, 4),
        hex.substr(16, 4),
        hex.substr(20, 12),
    ].join('-');
};

// Helper for Sequelize model column definition
const binaryUUIDDef = (fieldName) => ({
    type: 'BINARY(16)',
    defaultValue: () => uuidToBuffer(uuid.v4()),
    primaryKey: true,
    get() {
        const val = this.getDataValue(fieldName);
        return val ? bufferToUuid(val) : null;
    },
    set(val) {
        if (typeof val === 'string') {
            this.setDataValue(fieldName, uuidToBuffer(val));
        } else {
            this.setDataValue(fieldName, val);
        }
    }
});

// Helper specifically for Foreign Keys (no default value usually)
const binaryUUIDKey = (fieldName) => ({
    type: 'BINARY(16)',
    allowNull: false, // Default to false, can be overridden
    get() {
        const val = this.getDataValue(fieldName);
        return val ? bufferToUuid(val) : null;
    },
    set(val) {
        if (typeof val === 'string') {
            this.setDataValue(fieldName, uuidToBuffer(val));
        } else {
            this.setDataValue(fieldName, val);
        }
    }
});

const isValidUUID = (str) => uuid.validate(str);

module.exports = { uuidToBuffer, bufferToUuid, binaryUUIDDef, binaryUUIDKey, isValidUUID };
