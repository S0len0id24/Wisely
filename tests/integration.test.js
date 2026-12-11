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
const uri = process.env.WISELY_TEST_URI;

test("isolated MongoDB and HTTP integration", { skip: !uri, timeout: 30000 }, async t => {
    // Never use the application database; each run requires a fresh test database.
    const database = new URL(uri).pathname.slice(1);
    assert.match(database, /^wisely_test_[a-zA-Z0-9_]+$/);
    await mongoose.connect(uri, { autoIndex:false, autoCreate:false, serverSelectionTimeoutMS:5000 });
    const existingCollections = await mongoose.connection.db.listCollections().toArray();
    if (existingCollections.length) {
        await mongoose.disconnect();
        throw new Error("Test database must be new");
    }
    const server=app.listen(0,'127.0.0.1');
    await new Promise(resolve=>server.once('listening',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    async function request(path,method='GET',data) {
        return fetch(base+path,{method,redirect:'manual',headers:data?{'Content-Type':'application/x-www-form-urlencoded'}:{},body:data?new URLSearchParams(data):undefined});
    }
    try {
        await ensureIndexes();
        const food={name:'Food',type:'Expense',description:'Food costs'};
        assert.equal((await request('/categories','POST',food)).status,302);
        assert.equal((await request('/categories','POST',food)).status,400);
        assert.equal((await request('/categories','POST',{...food,name:' '})).status,400);
        await Category.create([{name:'Salary',type:'Income'},{name:'Travel',type:'Expense'}]);
        const category=await Category.findOne({name:'Food'});
        const budget={category:'Food',amount:300,month:12,year:2026};
        assert.equal((await request('/budgets','POST',budget)).status,302);
        assert.equal((await request('/budgets','POST',budget)).status,400);
        await assert.rejects(Budget.create(budget),error=>error.code===11000);
        const b=await Budget.findOne();
        const other=await Budget.create({...budget,month:11});
        assert.equal((await request('/budgets/'+other.id,'POST',budget)).status,400);
        assert.equal((await request('/budgets/'+b.id,'POST',budget)).status,302);
        await other.deleteOne();
        app.locals.budgetIndexReady=false;
        assert.equal((await request('/budgets','POST',{...budget,month:10})).status,302);
        assert.equal(app.locals.budgetIndexReady,true);
        await Budget.deleteOne({category:'Food',month:10,year:2026});
        assert.equal((await request('/','GET')).status,200);
        app.locals.budgetIndexReady=true;
        for(const patch of [{amount:0},{amount:'Infinity'},{month:1.5},{year:2101},{category:'Salary'},{category:'Missing'}]) {
            for(const path of ['/budgets','/budgets/'+b.id])assert.equal((await request(path,'POST',{...budget,...patch})).status,400);
        }
        let stats=await (await request('/api/budgets/stats?month=12&year=2026')).json();
        assert.equal(stats.budgets[0].actualExpenses,0);
        const tx={title:'Lunch',category:'Food',amount:80,type:'Expense',date:'2026-12-01',paymentMethod:'Cash'};
        for(const amount of [80,50,20])assert.equal((await request('/transactions','POST',{...tx,amount})).status,302);
        // Direct fixtures intentionally cover income with the same category, disallowed by normal forms.
        await Transaction.create([
            {...tx,type:'Income',amount:900}, {...tx,category:'Travel',amount:900},
            {...tx,date:'2026-11-30T23:59:59.999Z',amount:900},
            {...tx,date:'2027-01-01T00:00:00Z',amount:900},
            {...tx,date:'2025-12-01',amount:900}
        ]);
        stats=await (await request('/api/budgets/stats?month=12&year=2026')).json();
        assert.equal(stats.budgets[0].actualExpenses,150);assert.equal(stats.budgets[0].remainingBudget,150);assert.equal(stats.budgets[0].usagePercentage,50);
        for(const [amount,status] of [[150,'Budget Fully Used'],[100,'Over Budget']]) {
            assert.equal((await request('/budgets/'+b.id,'POST',{...budget,amount})).status,302);
            stats=await (await request('/api/budgets/stats?month=12&year=2026')).json();assert.equal(stats.budgets[0].status,status);
        }
        assert.equal((await request('/categories/'+category.id,'DELETE')).status,409);
        assert.equal((await request('/categories/'+category.id,'POST',{...food,name:'Meals'})).status,409);
        assert.equal((await request('/categories/'+category.id,'POST',{...food,type:'Income'})).status,409);
        assert.equal((await request('/categories/'+category.id,'POST',{...food,description:'Updated'})).status,302);
        for(const patch of [{category:'Missing'},{category:'Salary'},{date:'2026-02-30'}])assert.equal((await request('/transactions','POST',{...tx,...patch})).status,400);
        const transaction=await Transaction.findOne({amount:80});
        assert.equal((await request('/transactions/'+transaction.id,'POST',{...tx,amount:90})).status,302);
        assert.equal((await request('/transactions/'+transaction.id,'POST',{...tx,category:'Salary'})).status,400);
        for(const path of ['/','/transactions','/transactions/create','/transactions/'+transaction.id,'/categories','/categories/create','/categories/'+category.id,'/budgets','/budgets/create','/budgets/'+b.id,'/stats','/api/transactions/stats','/vendor/chart.js/chart.umd.min.js'])assert.equal((await request(path)).status,200,path);
        const totals=await (await request('/api/transactions/stats')).json();assert.ok(totals.totals.length);
        const dashboard=await (await request('/')).text();assert.match(dashboard,/€900.00/);
        assert.deepEqual((await (await request('/api/budgets/stats?month=2&year=2026')).json()).budgets,[]);
        assert.equal((await request('/api/budgets/stats?month=13&year=2026')).status,400);
        for(const resource of ['budgets','categories','transactions'])for(const method of ['GET','DELETE']) {
            assert.equal((await request('/'+resource+'/bad',method)).status,400);
            assert.equal((await request('/'+resource+'/000000000000000000000000',method)).status,404);
        }
        assert.equal((await request('/budgets/'+b.id,'DELETE')).status,200);
        assert.equal(await Budget.countDocuments(),0);
        assert.equal((await request('/transactions/'+transaction.id,'DELETE')).status,200);
        const unused=await Category.create({name:'Unused',type:'Expense'});
        assert.equal((await request('/categories/'+unused.id,'POST',{name:'Renamed',type:'Income'})).status,302);
        assert.equal((await request('/categories/'+unused.id,'DELETE')).status,200);
        // Missing-index diagnostic reports duplicate IDs and preserves all records.
        await Budget.collection.dropIndex('category_1_month_1_year_1');
        await Budget.collection.insertMany([{...budget},{...budget}]);
        await assert.rejects(ensureIndexes(),/Duplicate records/);
        assert.equal(await Budget.countDocuments(),2);
        t.diagnostic('CRUD, validation, index enforcement, UTC filtering, protections, dashboard, both APIs and page rendering passed.');
    } finally {
        server.closeAllConnections();
        await new Promise(resolve=>server.close(resolve));
        // Remove only fixtures created in this fresh, guarded test database; never drop collections.
        await Promise.all([Budget.deleteMany({}),Transaction.deleteMany({}),Category.deleteMany({})]);
        await mongoose.disconnect();
    }
});
