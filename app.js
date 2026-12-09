// Load environment variables
require("dotenv").config();

// Import Express , transaction model and Mongoose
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

// Allow the browser to access Chart.js
app.use("/vendor/chart.js",
    express.static("node_modules/chart.js/dist"));

// Read data submitted from HTML forms
app.use(express.urlencoded({ extended: true }));

// Validate transaction data (check for valid type and positive amount for server side validation cuz html form validation can pass)
function validateTransaction(data) {

    if (data.type !== "Income" && data.type !== "Expense") {
        return false;
    }

    if (!Number.isFinite(Number(data.amount)) ||
        Number(data.amount) <= 0) {
        return false;
    }

    return true;
}

// EJS generates the HTML and sends it to the browser
// Display the financial dashboard
app.get("/", (request, response) => {

    // Get all transactions from MongoDB
    Transaction.find()
        .then((result) => {

            let income = 0;
            let expenses = 0;

            // Calculate total income and expenses
            result.forEach((transaction) => {

                if (transaction.type === "Income") {
                    income += transaction.amount;
                } else if (transaction.type === "Expense") {
                    expenses += transaction.amount;
                }

            });

            // Calculate the current balance
            const balance = income - expenses;

            // Calculate the savings rate
            let savingsRate = 0;

            if (income > 0) {
                savingsRate = (balance / income) * 100;
            }

            // Pass the financial data to the homepage
            response.render("index", {
                title: "Home",
                income: income,
                expenses: expenses,
                balance: balance,
                savingsRate: savingsRate,
                totalTransactions: result.length
            });

        })
        .catch((error) => {
            console.log(error);
            response.status(500).send("Could not load dashboard");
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
    // Check the transaction data and stop invalid data is submitted in database
    if (!validateTransaction(request.body)) {
        return response.status(400).send("Invalid transaction data");
    }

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
    // Check the transaction data
    if (!validateTransaction(request.body)) {
        return response.status(400).send("Invalid transaction data");
    }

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

// Display the financial statistics page
app.get("/stats", (request, response) => {
    response.render("stats", {
        title: "Financial Statistics"
    });
});

// Get monthly income and expenses from MongoDB
app.get("/api/transactions/stats", async (req, res) => {

    const totals = await Transaction.aggregate([

        // Select transactions with valid dates
        {
            $match: {
                date: { $type: "date" }
            }
        },

        // Calculate monthly totals by transaction type
        {
            $group: {
                _id: {
                    month: {
                        $dateTrunc: {
                            date: "$date",
                            unit: "month"
                        }
                    },
                    type: "$type"
                },
                total: { $sum: "$amount" }
            }
        },

        // Sort by month
        {
            $sort: { "_id.month": 1 }
        },

        // Format the data for the chart
        {
            $project: {
                _id: 0,
                total: 1,
                type: "$_id.type",
                start: {
                    $dateToString: {
                        date: "$_id.month",
                        format: "%Y-%m-%d"
                    }
                }
            }
        }
    ]);

    res.json({ totals });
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