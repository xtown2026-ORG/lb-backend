const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');


const Settings = sequelize.define('Settings', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    currency: {
        type: DataTypes.STRING,
        defaultValue: 'INR'
    },
    companyLogo: {
        type: DataTypes.STRING,
        allowNull: true
    },
    theme: {
        type: DataTypes.STRING,
        defaultValue: 'light'
    },
    companyId: {
        type: DataTypes.INTEGER,
        allowNull: false
    }
}, {
    timestamps: true
});

module.exports = Settings;
