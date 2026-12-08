// Import express
const express = require('express');

// Create an express application
const app = express();

//Set EJS as the view engine
app.set('view engine', 'ejs');

//Allow access to CSS and other static files in the public folder
app.use(express.static('public'));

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

// Display transaction records
app.get("/transactions", (request, response) => {

    // Sample transaction records
    const transactions = [
        { title: "Salary", type: "Income", category: "Salary", amount: 2000 },
        { title: "Rent", type: "Expense", category: "Housing", amount: 1000 },
        { title: "Groceries", type: "Expense", category: "Food", amount: 200 },
        { title: "Bus Ticket", type: "Expense", category: "Transport", amount: 100 },
        { title: "Electricity", type: "Expense", category: "Bills", amount: 150 },
        { title: "Cinema", type: "Expense", category: "Entertainment", amount: 50 }
    ];

    // Pass transactions to the EJS page
    response.render("transactions", {
        title: "Transactions",
        transactions: transactions
    });
});

//Start the server on port 3000
app.listen(3000, "localhost", () => {
    console.log("Wisely server is running");
});