const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const CashbookMember = sequelize.define('CashbookMember', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    cashbookId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'cashbook_id',
        references: {
            model: 'Cashbooks',
            key: 'id'
        }
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'user_id',
        references: {
            model: 'Users',
            key: 'id'
        }
    }
}, {
    timestamps: true,
    indexes: [
        {
            unique: true,
            fields: ['cashbook_id', 'user_id']
        }
    ]
});

module.exports = CashbookMember;
