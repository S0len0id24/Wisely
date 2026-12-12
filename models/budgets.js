
//@Author: Ash x24254215
// Reference: Week 11 - Static Files, MongoDB and Mongoose,
// Adapted from the lecturer's Blog schema and model for Budget Management.

// Import Mongoose
const mongoose = require("mongoose");

const Schema = mongoose.Schema;

// Define the budget schema
const budgetSchema = new Schema({

    category: {
        type: String,
        required: true
    },

    amount: {
        type: Number,
        required: true,
        min: 0.01,
        validate: Number.isFinite
    },

    month: {
        type: Number,
        required: true,
        min: 1,
        max: 12,
        validate: Number.isInteger
    },

    year: {
        type: Number,
        required: true,
        min: 2000,
        max: 2100,
        validate: Number.isInteger
    },

    description: {
        type: String
    }

}, { timestamps: true });

// Prevent duplicate budgets for the same category, month and year
budgetSchema.index(
    {category: 1, month: 1, year: 1},
    { unique: true}
);

// Create the budget model
const Budget = mongoose.model("Budget", budgetSchema);

// Export the model
module.exports = Budget;