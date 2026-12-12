// @AUTHOR: x24254215
// Reference: Week 13 – Data Visualisation, slide 15 (grouping and counting).
// Count budgets with the same category, month and year.
// Keep groups with more than one record and list their IDs for review.
// Read-only audit: no document, collection or index changes.

require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const Category = require("../models/categories");
const Budget = require("../models/budgets");
const Transaction = require("../models/transactions");

async function auditData() {
    const categories = await Category.find().lean();
    const budgets = await Budget.find().lean();
    const transactions = await Transaction.find({}, { category: 1, type: 1 }).lean();
    const duplicateBudgets = await Budget.aggregate([
        { $group: { _id: { category: "$category", month: "$month", year: "$year" }, ids: { $push: "$_id" }, count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } }
    ]);
    function referenceIssue(record, expectedType) {
        const category = categories.find(item => item.name === record.category);
        if (!category) return "Missing category";
        return category.type !== expectedType ? "Incompatible category type" : "";
    }
    return {
        database: mongoose.connection.name,
        counts: { categories: categories.length, budgets: budgets.length, transactions: transactions.length },
        budgetIndexes: await Budget.collection.indexes(), duplicateBudgets,
        budgetReferences: budgets.filter(budget => referenceIssue(budget, "Expense")).map(budget => ({
            id: budget._id, category: budget.category, month: budget.month, year: budget.year,
            issue: referenceIssue(budget, "Expense")
        })),
        transactionReferences: transactions.filter(transaction => referenceIssue(transaction, transaction.type)).map(transaction => ({
            id: transaction._id, category: transaction.category, type: transaction.type,
            issue: referenceIssue(transaction, transaction.type)
        }))
    };
}
if (require.main === module) {
    (async () => {
        try {
            await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5000 });
            console.log(JSON.stringify(await auditData(), null, 2));
        } catch (error) {
            console.error("Audit failed:", error.name, error.code || "");
            process.exitCode = 1;
        } finally { await mongoose.disconnect(); }
    })();
}
module.exports = { auditData };
