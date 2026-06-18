const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Company = sequelize.define('Company', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    status: {
        type: DataTypes.ENUM('Active', 'Inactive'),
        defaultValue: 'Active'
    }
}, {
    timestamps: true,
    paranoid: true, // Soft delete
    tableName: 'Companies', // Explicit table name
    indexes: [
        {
            unique: true,
            fields: ['name']
        }
    ]
});

module.exports = Company;
