// @AUTHOR: x24254215
// References for unique indexes and index creation:
// MongoDB: https://www.mongodb.com/docs/manual/core/index-unique/
// Mongoose: https://mongoosejs.com/docs/api/model.html#Model.createIndexes()

const Budget = require("../models/budgets");
const Category = require("../models/categories");

async function ensureIndexes() {
    const budgetDuplicates = await Budget.aggregate([
        { $group: { _id: { category: "$category", month: "$month", year: "$year" }, ids: { $push: "$_id" }, count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } }
    ]);
    const categoryDuplicates = await Category.aggregate([
        { $group: { _id: "$name", ids: { $push: "$_id" }, count: { $sum: 1 } } },
        { $match: { count: { $gt: 1 } } }
    ]);
    if (budgetDuplicates.length || categoryDuplicates.length) {
        console.error("Resolve these duplicate records manually; nothing was deleted:",
            JSON.stringify({ budgetDuplicates, categoryDuplicates }, null, 2));
        throw new Error("Duplicate records prevent unique index creation.");
    }
    // createIndexes adds declared indexes; unlike syncIndexes it does not drop others.
    try {
        await Category.createIndexes();
        await Budget.createIndexes();
        const indexes = await Budget.collection.indexes();
        const unique = indexes.some(index => index.unique &&
            JSON.stringify(index.key) === JSON.stringify({ category: 1, month: 1, year: 1 }) &&
            !index.partialFilterExpression && !index.sparse);
        if (!unique) throw new Error("Budget compound unique index was not verified.");
        console.log("Category and budget unique indexes ready.");
    } catch (error) {
        console.error("Index creation failed:", error.name, error.code || "", "Check existing indexes and database permissions. No indexes were dropped.");
        throw error;
    }
}
module.exports = { ensureIndexes };
