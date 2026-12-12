// Load environment variables
require("dotenv").config();

// Application Setup - Khant Si Thu Hein - 24323080
// Reference: Week 9 - Node.js Servers and Routing, and Week 11 - MongoDB and Mongoose.
// Express and database setup adapted from the lecturer's Blog application.

// Import Express , transaction model and Mongoose - Khant Si Thu Hein - 24323080
const express = require("express");
const mongoose = require("mongoose");
const Transaction = require("./models/transactions");

// Import the Category model- Ash x 24254215
const Category = require("./models/categories");
const Budget = require("./models/budgets");
const { getBudgetStats, summarizeBudgets } = require("./services/budget-calculations");
const { ensureIndexes } = require("./services/database-indexes");

// Create an express application
const app = express();

// Get the database connection string
const dbURI = process.env.MONGODB_URI;

//Set EJS as the view engine
app.set('view engine', 'ejs');

//Allow access to CSS and other static files in the public folder
app.use(express.static('public'));

// Allow the browser to access Chart.js - Khant Si Thu Hein
// Reference: Week 13 - Data Visualisation, Slide 8.
// Chart.js setup adapted from the lecturer's example.
app.use("/vendor/chart.js", express.static("node_modules/chart.js/dist"));

// Read data submitted from HTML forms
app.use(express.urlencoded({ extended: true }));

// Record ID validation - Khant Si Thu Hein
// Additional validation developed with AI assistance.
// Rejects invalid MongoDB IDs before database operations.
app.param("id", (request, response, next, id) => {
    if (!/^[a-fA-F0-9]{24}$/.test(id)) return response.status(400).json({ error: "Invalid record ID" });
    next();
});

// Check category membership on both transaction create and update.
app.use(["/transactions", "/transactions/:id"], async (request, response, next) => {
    if (request.method !== "POST") return next();
    if (!validateTransaction(request.body)) return response.status(400).send("Invalid transaction data");
    try {
        const category = await Category.exists({ name: request.body.category, type: request.body.type });
        if (!category) return response.status(400).send("Choose an existing category matching the transaction type.");
        next();
    } catch (error) { next(error); }
});

// Transaction Validation - Khant Si Thu Hein - 24323080
// Validate transaction data (check for valid type and positive amount for server side validation cuz html form validation can pass)
function validateTransaction(data) {

    if (data.type !== "Income" && data.type !== "Expense") {
        return false;
    }

    if (!Number.isFinite(Number(data.amount)) ||
        Number(data.amount) <= 0) {
        return false;
    }

    if (typeof data.title !== "string" || !data.title.trim() ||
        typeof data.category !== "string" || !data.category.trim() ||
        typeof data.paymentMethod !== "string" || !data.paymentMethod.trim() ||
        typeof data.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) return false;
    const date = new Date(data.date);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== data.date) return false;
    return true;
}

// EJS generates the HTML and sends it to the browser
// Display the financial dashboard - Khant Si Thu Hein (24323080)
// Reference: Week 12 - CRUD, Slide 36.
// Data retrieval adapted from the lecturer's Blog application.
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

// Display transactions from the database - Khant Si Thu Hein (24323080)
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

// Display the add transaction form - Khant Si Thu Hein (24323080)
app.get("/transactions/create", async (request, response, next) => {
    try {
        const categories = await Category.find().sort({ name: 1 });
        response.render("add-transaction", { title: "Add Transaction", categories });
    } catch (error) { next(error); }
});

// Display a single transaction - Khant Si Thu Hein (24323080)
app.get("/transactions/:id", (request, response) => {

    const id = request.params.id;

    // Find the transaction using its ID
    Transaction.findById(id)
        .then(async (result) => {

            if (!result) {
                return response.status(404).send("Transaction not found");
            }

            response.render("transaction-details", {
                title: "Transaction Details",
                transaction: result,
                categories: await Category.find().sort({ name: 1 })
            });

        })
        .catch((error) => {
            console.log(error);
            response.status(500).send("Could not load transaction");
        });
});


// Save a new transaction from the form - Khant Si Thu Hein (24323080)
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

// Update an existing transaction - Khant Si Thu Hein (24323080)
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

// Delete a transaction from the database (24323080)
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

// Display the financial statistics page - Khant Si Thu Hein (24323080)
app.get("/stats", (request, response) => {
    response.render("stats", {
        title: "Financial Statistics"
    });
});

// Retrieve monthly income and expense statistics - Khant Si Thu Hein (24323080)
// Reference: Week 13 - Data Visualisation, Slides 15-17.
// From the lecturer's Blog statistics example.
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

        // Sort by monthly result in ascending order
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

// Keep only known scalar fields; never reflect query objects into form values.
function formValues(data = {}, fields) {
    const values = {};
    for (const field of fields) values[field] = ["string", "number"].includes(typeof data[field]) ? data[field] : "";
    return values;
}
function categoryErrors(data = {}) {
    const errors = [];
    if (typeof data.name !== "string" || !data.name.trim()) errors.push("Enter a category name.");
    if (!["Income", "Expense"].includes(data.type)) errors.push("Choose Income or Expense as the category type.");
    return errors;
}
function validateCategory(data) { return categoryErrors(data).length === 0; }
function renderCategoryForm(response, values, errors = [], status = 200, id) {
    return response.status(status).render(id ? "category-details" : "add-category", {
        title: id ? "Edit Category" : "Add Category",
        category: { ...formValues(values, ["name", "type", "description"]), _id: id }, errors
    });
}

// Display all categories from the databse -  Ash x 24254215
// Reference: Week 12 - CRUD, Slides 3-36.
// Category CRUD operations adapted from the lecturer's
// Blog application using Mongoose and Express.
// Additional validation and relationship protection

app.get("/categories", (request, response) => {

    Category.find().sort({ createdAt: -1 })
        .then((result) => {

            response.render("categories", {
                title: "Categories",
                categories: result
            });
        })
        .catch((error) => {
            console.log(error);
            response.status(500).send("Could not load categories");
        });

});

// Validation failures return the same form with submitted values.
app.post("/categories", async (request, response, next) => {
    const errors = categoryErrors(request.body);
    if (errors.length) return renderCategoryForm(response, request.body, errors, 400);
    try {
        const values = formValues(request.body, ["name", "type", "description"]);
        values.name = values.name.trim();
        if (await Category.exists({ name: values.name })) {
            return renderCategoryForm(response, values, ["A category with this name already exists."], 400);
        }
        // Restoring an orphaned name must not make its existing records inconsistent.
        if (await incompatibleCategoryReferences(values.name, values.type)) {
            return renderCategoryForm(response, values, ["Existing records use this name with a different type. Choose a compatible type or another name."], 409);
        }

        // Create and save a new category
        const category = new Category(values);

        await category.save();

        response.redirect("/categories");

    } catch (error) {
        if (error.code === 11000) return renderCategoryForm(response, request.body, ["A category with this name already exists."], 400);
        if (error.name === "ValidationError") return renderCategoryForm(response, request.body, ["Check the category name, type and description."], 400);
        next(error);
    }
});
app.get("/categories/create", (request, response) => {
    renderCategoryForm(response, { type: "Expense" });
});

// Also protect a missing category name when it is recreated or renamed into.
async function incompatibleCategoryReferences(name, type) {
    const transaction = await Transaction.exists({ category: name, type: { $ne: type } });
    const budget = type === "Income" && await Budget.exists({ category: name });
    return Boolean(transaction || budget);
}

// Check whether a category is used by transactions or budgets - Ash x 24254215
async function categoryIsUsed(name) {

    const transaction = await Transaction.findOne({
        category: name
    });

    const budget = await Budget.findOne({
        category: name
    });

    if (transaction || budget) {
        return true;
    }

    return false;
}
app.post("/categories/:id", async (request, response, next) => {
    const id = request.params.id;
    try {
        const category = await Category.findById(id);
        if (!category) return response.status(404).send("Category not found");
        const errors = categoryErrors(request.body);
        if (errors.length) return renderCategoryForm(response, request.body, errors, 400, id);
        const values = formValues(request.body, ["name", "type", "description"]);
        values.name = values.name.trim();
        if ((values.name !== category.name || values.type !== category.type) && await categoryIsUsed(category.name)) {
            return renderCategoryForm(response, values, ["This category is used by transactions or budgets. Only its description can be changed."], 409, id);
        }
        if ((values.name !== category.name || values.type !== category.type) && await incompatibleCategoryReferences(values.name, values.type)) {
            return renderCategoryForm(response, values, ["Existing records use this name with an incompatible type. Choose another name or a compatible type."], 409, id);
        }
        // Update category in MongoDB
        await Category.findByIdAndUpdate (id, values,
            { runValidators: true }
        );

        response.redirect("/categories");

    } catch (error) {
        if (error.code === 11000) return renderCategoryForm(response, request.body, ["A category with this name already exists."], 400, id);
        if (error.name === "ValidationError") return renderCategoryForm(response, request.body, ["Check the category name, type and description."], 400, id);
        next(error);
    }
});

// Retrieve a single category by ID - Ash x 24254215
app.get("/categories/:id", (request, response) => {

    const id = request.params.id;

    Category.findById(id)
        .then((result) => {

            if (!result) {
                return response.status(404).send(
                    "Category not found");
                }

            response.render(
                "category-details", {
                    title: "Edit Category",
                    category: result
                });
        })
        .catch((error) => {
            console.log(error);
            response.status(500).send("Could not load category");
        });
});
// No cascading deletion: keep referenced categories available.
app.delete("/categories/:id", async (request, response, next) => {
    try {
        const category = await Category.findById(request.params.id);
        if (!category) return response.status(404).json({ error: "Category not found" });
        
        if (await categoryIsUsed(category.name)) {
            return response.status(409).json({ error: "This category is used by transactions or budgets and cannot be deleted." });
        }

        //Delete the category
        await Category.findByIdAndDelete(request.params.id);

        response.json({ redirect: "/categories" });

    } catch (error) {
         next(error); }
});

// A friendly duplicate check complements the database unique index. Ash x 24254215
// Reference: Week 12 - CRUD, Slides 3-36.
// Budget CRUD operations adapted from the lecturer's
// Blog application.
// Monthly budget validation and duplicate protection

async function duplicateBudgetExists(data, excludedId) {
    const filter = { category: data.category, month: Number(data.month), year: Number(data.year) };
    if (excludedId) filter._id = { $ne: excludedId };
    return Boolean(await Budget.exists(filter));
}

function budgetErrors(data = {}) {
    const errors = [];
    if (typeof data.category !== "string" || !data.category.trim()) errors.push("Choose an expense category.");
    const numberField = value => ["string", "number"].includes(typeof value) && String(value).trim() !== "";
    if (!numberField(data.amount) || !Number.isFinite(Number(data.amount)) || Number(data.amount) < 0.01) errors.push("Enter a finite budget amount of at least €0.01.");
    if (!numberField(data.month) || !Number.isInteger(Number(data.month)) || Number(data.month) < 1 || Number(data.month) > 12) errors.push("Choose a whole month from 1 to 12.");
    if (!numberField(data.year) || !Number.isInteger(Number(data.year)) || Number(data.year) < 2000 || Number(data.year) > 2100) errors.push("Enter a whole year from 2000 to 2100.");
    return errors;
}
function validateBudget(data) { return budgetErrors(data).length === 0; }

async function renderBudgetForm(response, values, errors = [], status = 200, id) {
    const categories = await Category.find({ type: "Expense" }).sort({ name: 1 });
    return response.status(status).render(id ? "budget-details" : "add-budget", {
        title: id ? "Edit Budget" : "Add Budget", categories,
        budget: { ...formValues(values, ["category", "amount", "month", "year", "description"]), _id: id }, errors
    });
}

// Retry index setup after a manual repair, rather than retaining a stale startup flag.
async function budgetIndexAvailable() {
    if (app.locals.budgetIndexReady === true) return true;
    try {
        await ensureIndexes();
        app.locals.budgetIndexReady = true;
        return true;
    } catch (error) {
        app.locals.budgetIndexReady = false;
        return false;
    }
}

// Share dynamic calculations between the budget table and chart API.
app.get("/budgets", async (request, response, next) => {
    const now = new Date();
    const month = request.query.month === undefined ? now.getUTCMonth() + 1 : Number(request.query.month);
    const year = request.query.year === undefined ? now.getUTCFullYear() : Number(request.query.year);
    const errors = budgetErrors({ category: "filter", amount: 1, month: request.query.month ?? month, year: request.query.year ?? year });
    try {
        const budgets = errors.length ? [] : await getBudgetStats({ month, year });
        response.status(errors.length ? 400 : 200).render("budgets", {
            title: "Budget Management", budgets, month, year, errors, summary: summarizeBudgets(budgets)
        });
    } catch (error) { next(error); }
});

// Reference: Week 13 - Data Visualisation, Slides 15-19. Ash x 24254215
// Adapted the lecturer's JSON API and query parameter
// approach for monthly budget statistics.

app.get("/api/budgets/stats", async (request, response, next) => {
    const month = Number(request.query.month);
    const year = Number(request.query.year);
    if (!Number.isInteger(month) || month < 1 || month > 12 ||
        !Number.isInteger(year) || year < 2000 || year > 2100) {
        return response.status(400).json({ error: "Select a month (1–12) and year (2000–2100)." });
    }
    try {
        response.json({ budgets: await getBudgetStats({ month, year }) });
    } catch (error) { next(error); }
});

app.get("/budgets/create", async (request, response, next) => {
    try {
        const now = new Date();
        await renderBudgetForm(response, { month: now.getUTCMonth() + 1, year: now.getUTCFullYear() });
    } catch (error) { next(error); }
});

app.get("/budgets/:id", async (request, response, next) => {
    try {
        const budget = await Budget.findById(request.params.id);
        if (!budget) return response.status(404).send("Budget not found");
        await renderBudgetForm(response, budget, [], 200, budget.id);
    } catch (error) { next(error); }
});

// The two POST routes share form validation while keeping ordinary CRUD operations.
async function saveBudget(request, response, next) {
    const id = request.params.id;
    try {
        if (id && !await Budget.exists({ _id: id })) return response.status(404).send("Budget not found");
        const errors = budgetErrors(request.body);
        if (errors.length) return await renderBudgetForm(response, request.body, errors, 400, id);
        const values = formValues(request.body, ["category", "amount", "month", "year", "description"]);
        if (!await Category.exists({ name: values.category, type: "Expense" })) {
            return await renderBudgetForm(response, values, ["This category is missing or is not an Expense category. Choose an existing expense category."], 400, id);
        }
        if (await duplicateBudgetExists(values, id)) {
            return await renderBudgetForm(response, values, ["A budget already exists for this category, month and year. Edit that budget or choose a different period."], 400, id);
        }
        if (!await budgetIndexAvailable()) {
            return await renderBudgetForm(response, values, ["Budget saving is unavailable while existing duplicate records or database index issues need attention. Your entries are preserved; resolve the startup report and try again."], 503, id);
        }

       // Update an existing budget
        if (id) {

            await Budget.findByIdAndUpdate(
                id,
                values,
                { runValidators: true }
            );

        } else {

            // Create and save a new budget
            const budget = new Budget(values);

            await budget.save();
        }

        response.redirect("/budgets?month=" + Number(values.month) + "&year=" + Number(values.year));
    } catch (error) {
        if (error.code === 11000) return await renderBudgetForm(response, request.body, ["A budget already exists for this category, month and year."], 400, id);
        if (error.name === "ValidationError" || error.name === "CastError") return await renderBudgetForm(response, request.body, ["Check the category, amount, month and year."], 400, id);
        next(error);
    }
}
app.post("/budgets", saveBudget);
app.post("/budgets/:id", saveBudget);

// Delete an existing budget - Ash
app.delete("/budgets/:id", (request, response) => {

    const id = request.params.id;

    Budget.findByIdAndDelete(id)
        .then((result) => {

            if (!result) {
                return response.status(404).json({
                    error: "Budget not found"
                });
            }

            response.json({ redirect: "/budgets" });

        })
        .catch((error) => {

            console.log(error);

            response.status(500).json({
                error: "Could not delete budget"
            });

        });
});

// Return readable API errors without exposing connection details.
app.use((error, request, response, next) => {
    console.error("Request failed:", error.name, error.code || "");
    const status = error.code === 11000 ? 409 :
        (error.name === "ValidationError" || error.name === "CastError" ? 400 : 500);
    const message = error.code === 11000 ? "This category or monthly budget already exists." :
        (status === 400 ? "Invalid submitted data." : "Could not complete the request. Please try again.");
    response.status(status).json({ error: message });
});

async function start() {
    // Await explicit index creation before accepting writes.
    await mongoose.connect(dbURI, { autoIndex: false, serverSelectionTimeoutMS: 5000 });
    console.log("Connected to MongoDB database:", mongoose.connection.name);
    app.locals.budgetIndexReady = false;
    try {
        await ensureIndexes();
        app.locals.budgetIndexReady = true;
    } catch (error) {
        console.error("Budget saving disabled until index issues are resolved. Other pages remain available.");
    }
    // Server configuration for local and cloud deployment
    const PORT = process.env.PORT || 3000;

    return app.listen(PORT, "0.0.0.0", () => {
        console.log(`Wisely server is running on port ${PORT}`);
    });
}

if (require.main === module) {
    start().catch(async (error) => {
        console.error("Startup failed:", error.name, error.code || "", "Check MongoDB availability and index diagnostics above.");
        await mongoose.disconnect();
        process.exitCode = 1;
    });
}
module.exports = { app, start, validateBudget, validateCategory, validateTransaction };
