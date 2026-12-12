// @AUTHOR: x24254215
// Reference: Week 13 - Data Visualisation, Slide 15.
// Adapted the lecturer's MongoDB aggregation approach
// using $match, $group and $sum.
// Budget calculations, monthly filtering, monetary rounding

const Category = require("../models/categories");
const Budget = require("../models/budgets");
const Transaction = require("../models/transactions");

// Round calculated money to cents to avoid 0.1 + 0.2 floating-point artefacts.
// Round the planned amount and total spending to cents before calculating the balance.
// Consulted MDN to check how Math.round() works:
// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math/round
function calculateBudget(budget, total = 0) {
    const plannedCents = Math.round(budget.amount * 100);
    const actualCents = Math.round(total * 100);
    return {
        ...budget,
        actualExpenses: actualCents / 100,
        remainingBudget: (plannedCents - actualCents) / 100,
        usagePercentage: plannedCents > 0 ? actualCents / plannedCents * 100 : 0,
        status: actualCents > plannedCents ? "Over Budget" :
            (actualCents === plannedCents ? "Budget Fully Used" : "Within Budget")
    };
}

async function getBudgetStats(filter = {}) {
    const budgets = await Budget.find(filter).sort({ year: -1, month: -1, category: 1 }).lean();
    if (!budgets.length) return [];

    // One aggregation for all displayed budgets, not one query per row.
    // HTML date inputs are stored at UTC midnight; months use [start, next start).
    // Consulted MDN to check how Date.UTC() constructs these boundaries:
    // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/UTC

    const periods = budgets.map(budget => ({
        category: budget.category,
        date: {
            $gte: new Date(Date.UTC(budget.year, budget.month - 1, 1)),
            $lt: new Date(Date.UTC(budget.year, budget.month, 1))
        }
    }));

    // Reference: Week 13 – Data Visualisation, slide 15.
    // Adapted the lecturer's aggregation example to group expenses by category,
    // month and year. Here, $sum adds transaction amounts instead of counting posts.
    // MongoDB reference: https://www.mongodb.com/docs/manual/reference/operator/aggregation/sum/

    const totals = await Transaction.aggregate([
        { $match: { type: "Expense", $or: periods } },
        { $group: {
            _id: { category: "$category", month: { $month: "$date" }, year: { $year: "$date" } },
            total: { $sum: "$amount" }
        } }
    ]);
 
    const categories = await Category.find({ name: { $in: budgets.map(budget => budget.category) } }).lean();
    
    return budgets.map(budget => {

        const category = categories.find(item => item.name === budget.category);
        
        // Find the matching expense total
    const matchingTotal = totals.find(item =>
        item._id.category === budget.category &&
        item._id.month === budget.month &&
        item._id.year === budget.year
    );

    let actualExpenses = 0;

    if (matchingTotal) {
        actualExpenses = matchingTotal.total;
    }


    // Calculate the budget information
    const result = calculateBudget(budget, actualExpenses);

            result.categoryIssue = !category ? "Category no longer exists" : (category.type !== "Expense" ? "Category is not Expense" : "");
            return result;
        });
    }

// Summary spending covers budgeted categories only, once per category/month/year.
// Calculate the monthly budget summary - Ash
function summarizeBudgets(budgets) {

    let plannedCents = 0;
    let actualCents = 0;

    const countedPeriods = [];
    const overCategories = [];

    budgets.forEach(budget => {

        plannedCents += Math.round(budget.amount * 100);

        // Prevent counting the same expenses twice
        const existingPeriod = countedPeriods.find(item =>
            item.category === budget.category &&
            item.month === budget.month &&
            item.year === budget.year
        );

        if (!existingPeriod) {

            actualCents += Math.round(budget.actualExpenses * 100);

            countedPeriods.push({
                category: budget.category,
                month: budget.month,
                year: budget.year
            });
        }

        // Count each over-budget category once
        if (budget.status === "Over Budget") {

            if (!overCategories.includes(budget.category)) {
                overCategories.push(budget.category);
            }
        }
    });

    return {
        totalBudget: plannedCents / 100,
        actualSpending: actualCents / 100,
        remainingBudget: (plannedCents - actualCents) / 100,
        overBudgetCategories: overCategories.length
    };
}

module.exports = { calculateBudget, getBudgetStats, summarizeBudgets };
