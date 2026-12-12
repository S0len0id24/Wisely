// Khant Si Thu Hein - 24323080

// Import Mongoose
const mongoose = require("mongoose");
const Schema = mongoose.Schema;

// Define the structure of a transaction
const transactionSchema = new Schema({

    title: {
        type: String,
        required: true
    },

    type: {
        type: String,
        required: true
    },

    category: {
        type: String,
        required: true
    },

    amount: {
        type: Number,
        required: true,
        min: 0.01
    },

    date: {
        type: Date,
        required: true
    },

    paymentMethod: {
        type: String,
        required: true
    },

    description: {
        type: String
    }

}, { timestamps: true });

// Create the transaction model
const Transaction = mongoose.model("Transaction", transactionSchema);

// Export the model to use in app.js
module.exports = Transaction;

