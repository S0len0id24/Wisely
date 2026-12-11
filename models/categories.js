// Reference: Week 11 - Static Files, MongoDB and Mongoose,
// Slides 37-41, Schema and Model creation.
// Adapted from the lecturer's Blog model for Category Management.

//Import Mongoose
const mongoose = require("mongoose");

const Schema = mongoose.Schema;

//Create a Schema for the categories
const categorySchema = new Schema({

    name: {
        type: String,
        required: true,
        trim: true,
        unique: true
    },

    type: {
        type: String,
        required: true,
        enum: ["Income", "Expense"]
    },

    description: {
        type: String,
        trim: true
    }

}, { timestamps: true });

// Create a model for the categories
const Category = mongoose.model("Category", categorySchema);

// Export the model
module.exports = Category;