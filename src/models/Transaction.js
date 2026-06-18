const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');


const Transaction = sequelize.define('Transaction', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        defaultValue: DataTypes.NOW
    },
    type: {
        type: DataTypes.ENUM('Cash In', 'Cash Out'),
        allowNull: false
    },
    paymentMode: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'Cash'
    },
    amount: {
        type: DataTypes.DECIMAL(15, 2),
        allowNull: false
    },
    category: {
        type: DataTypes.STRING,
        allowNull: true
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    referenceNumber: {
        type: DataTypes.STRING,
        allowNull: true
    },
    cashbookId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    imageUrl: {
        type: DataTypes.STRING,
        allowNull: true
    },
    mobileNo: {
        type: DataTypes.STRING,
        allowNull: true,
        defaultValue: ''
    },
    partyId: {
        type: DataTypes.INTEGER,
        allowNull: true
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    remark: {
        type: DataTypes.TEXT,
        allowNull: true
    }
}, {
    paranoid: true // For soft delete
});

module.exports = Transaction;
