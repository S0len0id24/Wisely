// @AUTHOR: x24254215
// AI-assisted test development using ChatGPT and OpenAI Codex.
// Used to verify application functionality and data integrity.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { app } = require("../app");
const Category = require("../models/categories");
const Budget = require("../models/budgets");
const Transaction = require("../models/transactions");
const { ensureIndexes } = require("../services/database-indexes");
const { auditData } = require("../scripts/audit-data");
const { createMonthlyFixtures } = require("./monthly-fixtures");
const uri = process.env.WISELY_TEST_URI;

test("monthly filters, summaries, preserved forms, orphan repairs and index recovery", { skip: !uri, timeout: 30000 }, async () => {
    const target = new URL(uri);
    assert.match(target.pathname, /^\/wisely_test_[a-zA-Z0-9_]+$/);
    target.pathname += "_monthly";
    await mongoose.connect(target.toString(), { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5000 });
    if ((await mongoose.connection.db.listCollections().toArray()).length) {
        await mongoose.disconnect(); throw new Error("Test database must be new");
    }
    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const base = "http://127.0.0.1:" + server.address().port;
    const request = (path, method = "GET", data) => fetch(base + path, { method, redirect: "manual",
        headers: data ? { "Content-Type": "application/x-www-form-urlencoded" } : {}, body: data ? new URLSearchParams(data) : undefined });
    try {
        await ensureIndexes();
        app.locals.budgetIndexReady = true;
        await createMonthlyFixtures();
        assert.equal((await request("/categories", "POST")).status, 400);
        assert.equal((await request("/budgets", "POST")).status, 400);
        const stats = await (await request("/api/budgets/stats?month=12&year=2026")).json();
        assert.equal(stats.budgets.length, 4);
        for (const [category, actual, status] of [["Food",150,"Within Budget"],["Transport",100,"Budget Fully Used"],["Entertainment",75,"Over Budget"],["Utilities",0,"Within Budget"]]) {
            const budget = stats.budgets.find(item => item.category === category);
            assert.equal(budget.actualExpenses, actual); assert.equal(budget.status, status);
        }
        let response = await request("/budgets?month=12&year=2026");
        let html = await response.text();
        assert.equal(response.status, 200);
        for (const value of ['€530.00','€325.00','€205.00','Over Budget Categories','150.0%']) assert.ok(html.includes(value),value);
        assert.match(html, /Over Budget Categories<\/h3><p class="expense">1/);
        html = await (await request("/budgets?month=11&year=2026")).text();
        assert.match(html, /€90.00/); assert.match(html, /€40.00/); assert.doesNotMatch(html, /€530.00/);
        const prior = await (await request("/api/budgets/stats?month=12&year=2025")).json();
        assert.equal(prior.budgets[0].actualExpenses, 60);
        html = await (await request("/budgets?month=2&year=2026")).text();
        assert.match(html, /No budgets found for this month/); assert.match(html, /€0.00/);
        assert.equal((await request("/budgets?month=13&year=-2000")).status, 400);
        const food = await Budget.findOne({ category: "Food", month: 12, year: 2026 });
        const values = { category: "Food", amount: 300, month: 12, year: 2026, description: "Keep <my> values" };
        for (const path of ["/budgets", "/budgets/" + food.id]) {
            response = await request(path, "POST", { ...values, amount: -5 });
            html = await response.text();
            assert.equal(response.status, 400); assert.match(html, /class="form-errors"/);
            assert.match(html, /Keep &lt;my&gt; values/); assert.match(html, /value="-5"/); assert.match(html, /at least €0.01/);
        }
        response = await request("/budgets", "POST", values);
        assert.equal(response.status, 400); assert.match(await response.text(), /already exists/);
        const cat = await Category.findOne({ name: "Food" });
        response = await request("/categories/" + cat.id, "POST", { name: "Meals", type: "Expense", description: "Preserved description" });
        html = await response.text(); assert.equal(response.status, 409); assert.match(html, /value="Meals"/); assert.match(html, /Preserved description/);
        response = await request("/categories", "POST", { name: "Food", type: "Expense", description: "Duplicate description" });
        assert.equal(response.status, 400); assert.match(await response.text(), /Duplicate description/);
        response = await request("/categories", "POST", { name: "New name", type: "Invalid", description: "Keep this" });
        assert.equal(response.status, 400); assert.match(await response.text(), /value="New name"/);
        // An orphan stays visible and selected; no unrelated option is silently selected.
        const orphan = await Budget.create({ category: "Legacy", amount: 10, month: 12, year: 2026 });
        html = await (await request("/budgets/" + orphan.id)).text();
        assert.match(html, /value="Legacy" selected disabled/); assert.match(html, /Nothing is changed until you save/);
        html = await (await request("/budgets?month=12&year=2026")).text(); assert.match(html, /Category no longer exists/);
        assert.equal((await auditData()).budgetReferences.length, 1);
        assert.equal((await request("/categories", "POST", { name: "Legacy", type: "Income" })).status, 409);
        const salary = await Category.findOne({ name: "Salary" });
        assert.equal((await request("/categories/" + salary.id, "DELETE")).status, 409);
        const utilities = await Category.findOne({ name: "Utilities" });
        assert.equal((await request("/categories/" + utilities.id, "DELETE")).status, 409);
        assert.equal((await request("/categories/" + utilities.id, "POST", { name: "Utilities", type: "Income" })).status, 409);
        assert.equal((await request("/budgets/" + orphan.id, "POST", { ...values, category: "Other", amount: 10 })).status, 302);
        assert.equal((await Budget.findById(orphan.id)).category, "Other");
        assert.equal((await auditData()).budgetReferences.length, 0);
        const invalidType = await Budget.create({ category: "Salary", amount: 10, month: 12, year: 2026 });
        html = await (await request("/budgets?month=12&year=2026")).text(); assert.match(html, /Category is not Expense/);
        // Simulate failed startup; duplicates must be reported, never removed automatically.
        await Budget.collection.dropIndex("category_1_month_1_year_1");
        const duplicate = await Budget.create({ category: "Food", amount: 25, month: 12, year: 2026 });
        app.locals.budgetIndexReady = false;
        const before = await Budget.countDocuments();
        const newValues = { ...values, month: 5 };
        response = await request("/budgets", "POST", newValues);
        assert.equal(response.status, 503); assert.match(await response.text(), /entries are preserved/);
        assert.equal(await Budget.countDocuments(), before);
        assert.equal((await auditData()).duplicateBudgets.length, 1);
        // Repair only our fixture's period, then save again without restarting the server.
        await Budget.updateOne({ _id: duplicate.id }, { year: 2028 });
        response = await request("/budgets", "POST", newValues);
        assert.equal(response.status, 302); assert.equal(app.locals.budgetIndexReady, true);
        await assert.rejects(Budget.create(newValues), error => error.code === 11000);
    } finally {
        server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
        await Promise.all([Budget.deleteMany({}), Transaction.deleteMany({}), Category.deleteMany({})]);
        await mongoose.disconnect();
    }
});
