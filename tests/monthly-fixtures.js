// @AUTHOR: x24254215
// AI-assisted test development using ChatGPT and OpenAI Codex.
// Used to verify application functionality and data integrity.

const Category = require("../models/categories");
const Budget = require("../models/budgets");
const Transaction = require("../models/transactions");
async function createMonthlyFixtures() {
    await Category.create([
        ...["Food", "Transport", "Entertainment", "Utilities", "Other"].map(name => ({ name, type: "Expense" })),
        { name: "Salary", type: "Income" }
    ]);
    await Budget.create([
        { category: "Food", amount: 300, month: 12, year: 2026 },
        { category: "Transport", amount: 100, month: 12, year: 2026 },
        { category: "Entertainment", amount: 50, month: 12, year: 2026 },
        { category: "Utilities", amount: 80, month: 12, year: 2026 },
        { category: "Food", amount: 90, month: 11, year: 2026 },
        { category: "Food", amount: 70, month: 12, year: 2025 }
    ]);
    const expense = { type: "Expense", paymentMethod: "Debit Card", date: "2026-12-10" };
    await Transaction.create([
        { ...expense, title: "Groceries", category: "Food", amount: 80, date: "2026-12-01T00:00:00Z" },
        { ...expense, title: "Weekly groceries", category: "Food", amount: 50 },
        { ...expense, title: "Lunch", category: "Food", amount: 20, date: "2026-12-31T23:59:59.999Z" },
        { ...expense, title: "Monthly travel pass", category: "Transport", amount: 100 },
        { ...expense, title: "Cinema and concert", category: "Entertainment", amount: 75 },
        { ...expense, title: "Unbudgeted purchase", category: "Other", amount: 99 },
        { ...expense, title: "November groceries", category: "Food", amount: 40, date: "2026-11-30T23:59:59.999Z" },
        { ...expense, title: "January groceries", category: "Food", amount: 55, date: "2027-01-01T00:00:00Z" },
        { ...expense, title: "Last year groceries", category: "Food", amount: 60, date: "2025-12-10" },
        { ...expense, title: "Part-time salary", category: "Salary", type: "Income", amount: 1200 },
        // Legacy fixture verifies that income cannot inflate budget expense totals.
        { ...expense, title: "Legacy income category", category: "Food", type: "Income", amount: 25 }
    ]);
}
module.exports = { createMonthlyFixtures };
