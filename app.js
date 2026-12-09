// Load environment variables
require("dotenv").config();

// Import Express , transaction model andMongoose
const express = require("express");
const mongoose = require("mongoose");
const Transaction = require("./models/transactions");


// Create an express application
const app = express();

// Get the database connection string
const dbURI = process.env.MONGODB_URI;

//Set EJS as the view engine
app.set('view engine', 'ejs');

//Allow access to CSS and other static files in the public folder
app.use(express.static('public'));

// Read data submitted from HTML forms
app.use(express.urlencoded({ extended: true }));

// Display the home page with data from the server
// EJS generates the HTML and sends it to the browser
app.get("/", (request, response) => {

    const income = 2000;
    const expenses = 1500;
    const balance = income - expenses;

    //Pass data to the EJS page
    response.render("index", { 
        title: "Home",
        income : income,
        expenses : expenses,
        balance : balance
    });
});

// Display transactions from the database
app.get("/transactions", (request, response) => {

    // Get all transactions, newest first
    Transaction.find().sort({ createdAt: -1 })
        .then((result) => {

            // Pass transactions to the EJS page
            response.render("transactions", {
                title: "Transactions",
                transactions: result
            });

        })
        .catch((error) => {
            console.log(error);
            response.status(500).send("Could not load transactions");
        });
});

// Display the add transaction form
app.get("/transactions/create", (request, response) => {
    response.render("add-transaction", {
        title: "Add Transaction"
    });
});

// Display a single transaction
app.get("/transactions/:id", (request, response) => {

    const id = request.params.id;

    // Find the transaction using its ID
    Transaction.findById(id)
        .then((result) => {

            if (!result) {
                return response.status(404).send("Transaction not found");
            }

            response.render("transaction-details", {
                title: "Transaction Details",
                transaction: result
            });

        })
        .catch((error) => {
            console.log(error);
            response.status(500).send("Could not load transaction");
        });
});


// Save a new transaction from the form
app.post("/transactions", (request, response) => {

    const transaction = new Transaction(request.body);

    // Save the transaction to MongoDB
    transaction.save()
        .then((result) => {
            response.redirect("/transactions");
        })
        .catch((error) => {
            console.log(error);
            response.status(500).send("Could not save transaction");
        });
});

// Update an existing transaction
app.post("/transactions/:id", (request, response) => {

    const id = request.params.id;

    // Get the updated data from the form
    const {
        title,
        type,
        category,
        amount,
        date,
        paymentMethod,
        description
    } = request.body;

    // Update the transaction in MongoDB
    Transaction.findByIdAndUpdate(id, {
        title,
        type,
        category,
        amount,
        date,
        paymentMethod,
        description
    }, { runValidators: true })

        .then((result) => {

            if (!result) {
                return response.status(404).send("Transaction not found");
            }

            response.redirect(`/transactions/${id}`);
        })
        .catch((error) => {
            console.log(error);
            response.status(500).send("Could not update transaction");
        });
});

// Delete a transaction from the database
app.delete("/transactions/:id", (request, response) => {

    const id = request.params.id;

    // Find and delete the transaction
    Transaction.findByIdAndDelete(id)
        .then((result) => {

            if (!result) {
                return response.status(404).json({
                    error: "Transaction not found"
                });
            }

            response.json({ redirect: "/transactions" });

        })
        .catch((error) => {
            console.log(error);
            response.status(500).json({
                error: "Could not delete transaction"
            });
        });
});

// Connect to MongoDB
mongoose.connect(dbURI)
    .then((result) => {
        console.log("Connected to MongoDB");

        // Start the server after connecting
        app.listen(3000, "localhost", () => {
            console.log("Wisely server is running");
        });
    })
    .catch((error) => {
        console.log(error);
    });