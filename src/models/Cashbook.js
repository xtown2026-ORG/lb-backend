const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');


const Cashbook = sequelize.define('Cashbook', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'Main Cashbook'
    },
    openingBalance: {
        type: DataTypes.DECIMAL(15, 2),
        defaultValue: 0.00
    },
    currentBalance: {
        type: DataTypes.DECIMAL(15, 2),
        defaultValue: 0.00
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    companyId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'company_id'
    },
    partyId: {
        type: DataTypes.INTEGER,
        allowNull: true
    }
});

module.exports = Cashbook;
