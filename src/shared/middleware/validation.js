const { z } = require('zod');
const fs = require('fs');

const validate = (schema) => {
    return (req, res, next) => {
        try {
            schema.parse(req.body);
            next();
        } catch (error) {
            // Cleanup file if validation fails but file was uploaded
            if (req.file) {
                fs.unlink(req.file.path, (err) => {
                    if (err) console.error('Error deleting file after validation error:', err);
                });
            }

            if (error instanceof z.ZodError) {
                const errors = error.errors ? error.errors.map(err => `${err.path.join('.')}: ${err.message}`) : [error.message];
                console.log('Validation Errors:', errors);
                return res.status(400).json({
                    success: false,
                    message: 'Validation failed',
                    errors
                });
            }

            return res.status(500).json({ message: 'Internal Server Error' });
        }
    };
};

// Schemas
const registerSchema = z.object({
    username: z.string().min(1, 'Username is required'),
    password: z.string().min(1, 'Password is required'),
    companyName: z.string().min(1, 'Company Name is required'),
    role: z.enum(['User', 'Admin']).optional(),
    email: z.string().optional().nullable().or(z.literal(''))
});

const createUserSchema = z.object({
    name: z.string().optional(),
    username: z.string().optional().nullable().or(z.literal('')),
    password: z.string().min(1, 'Password is required'),
    companyId: z.union([z.string(), z.number()]).optional(),
    role: z.string().optional(),
    email: z.string().optional().nullable().or(z.literal('')),
    status: z.string().optional(),
    assignedAmount: z.any().optional()
});

const loginSchema = z.object({
    username: z.string().min(1, 'Username is required'),
    password: z.string().min(1, 'Password is required')
});

const expenseSchema = z.object({
    amount: z.coerce.number().positive(),
    description: z.string().min(1),
    date: z.string().or(z.date()).optional()
});

const allocationSchema = z.object({
    userId: z.string().uuid(),
    amount: z.coerce.number().positive()
});

const partySchema = z.object({
    name: z.string().min(1, 'Name is required'),
    phone: z.string().optional().nullable().or(z.literal('')),
    notes: z.string().optional().nullable().or(z.literal(''))
});

const settingsSchema = z.object({
    currency: z.string().max(10).optional(),
    companyLogo: z.string().url().optional().nullable().or(z.literal('')),
    theme: z.string().optional().nullable().or(z.literal(''))
});

module.exports = {
    validate,
    registerSchema,
    createUserSchema,
    loginSchema,
    expenseSchema,
    allocationSchema,
    partySchema,
    settingsSchema
};
