// @AUTHOR: x24254215
// AI-assisted test development using ChatGPT and OpenAI Codex.
// Used to verify application functionality and data integrity.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ejs = require("ejs");
const { calculateBudget, summarizeBudgets } = require("../services/budget-calculations");
const { validateBudget, validateCategory, validateTransaction } = require("../app");
const Budget = require("../models/budgets");
const valid = { category: "Food", amount: "300", month: "12", year: "2026" };

test("budget calculations: zero, multiple expenses, equality, overspending and cents", () => {
    for (const [actual, remaining, usage, status] of [
        [0,300,0,"Within Budget"], [150,150,50,"Within Budget"],
        [300,0,100,"Budget Fully Used"], [450,-150,150,"Over Budget"]
    ]) {
        const result = calculateBudget({amount:300}, actual);
        assert.equal(result.remainingBudget,remaining); assert.equal(result.usagePercentage,usage); assert.equal(result.status,status);
    }
    assert.equal(calculateBudget({amount:0.3},0.1+0.2).status,"Budget Fully Used");
});
test("server and schema budget validation", async () => {
    assert.equal(validateBudget(valid),true);
    for (const patch of [{category:' '},{amount:'Infinity'},{amount:'NaN'},{amount:'0'},{amount:'0.009'}, {month:'1.2'}, {month:0},{month:13},{year:1999},{year:2101},{year:2026.5}]) {
        assert.equal(validateBudget({...valid,...patch}),false,JSON.stringify(patch));
    }
    for(const patch of [{amount:Infinity},{month:1.5},{year:2101}]) await assert.rejects(new Budget({...valid,...patch}).validate());
});
test("category and transaction validation", () => {
    assert.equal(validateCategory({name:'  ',type:'Income'}),false);
    assert.equal(validateCategory({name:'Food',type:'Other'}),false);
    assert.equal(validateCategory({name:'Food',type:'Expense'}),true);
    const transaction={title:'Lunch',category:'Food',amount:10,type:'Expense',paymentMethod:'Cash',date:'2026-12-01'};
    assert.equal(validateTransaction(transaction),true);
    for(const date of ['2026-02-30','invalid','']) assert.equal(validateTransaction({...transaction,date}),false);
});
test("budget delete script: cancellation, confirmation, server and network errors", async () => {
    const html = await ejs.renderFile('views/budget-details.ejs',{title:'Edit Budget',budget:{...valid,_id:'123',month:12,year:2026},categories:[{name:'Food'}]});
    assert.match(html,/id="deleteBtn" data-id="123"/);
    const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
    for(const mode of ['cancel','success','server','network']) {
        let handler, calls=0;
        const errorBox={textContent:"",hidden:true,focus(){}};
        const window={location:{href:''}};
        vm.runInNewContext(script,{
            document:{getElementById:()=>errorBox,querySelector:()=>({dataset:{id:'123'},addEventListener:(event,fn)=>handler=fn})},
            confirm:()=>mode!=='cancel',window,console:{log:()=>{}},
            fetch:async(url,options)=>{calls++;assert.equal(url,'/budgets/123');assert.equal(options.method,'DELETE');if(mode==='network')throw Error('Network failed');return {ok:mode==='success',json:async()=>mode==='success'?{redirect:'/budgets'}:{error:'Not found'}};}
        });
        handler(); await new Promise(resolve=>setImmediate(resolve));
        assert.equal(calls,mode==='cancel'?0:1);
        if(mode==='success')assert.equal(window.location.href,'/budgets');
        if(mode==='server'||mode==='network')assert.equal(errorBox.hidden,false);
    }
});
test("all EJS pages render with representative data", async () => {
    const record={_id:'123',name:'Food',category:'Food',type:'Expense',amount:300,month:12,year:2026,date:new Date('2026-12-01'),title:'Lunch',paymentMethod:'Cash',description:'Example'};
    const locals={title:'Test',categories:[record],category:record,budgets:[calculateBudget(record,450)],budget:record,transactions:[record],transaction:record,income:1000,expenses:450,balance:550,savingsRate:55,totalTransactions:1,month:12,year:2026,errors:[],summary:summarizeBudgets([calculateBudget(record,450)])};
    for(const file of fs.readdirSync('views').filter(file=>file.endsWith('.ejs'))) await ejs.renderFile('views/'+file,locals);
    const html=await ejs.renderFile('views/budgets.ejs',locals);
    assert.match(html,/150.0%/);assert.match(html,/max="100" value="100"/);assert.match(html,/December/);
});

test("budget chart handles data, empty results and API failures", async () => {
    const script=fs.readFileSync('public/js/budget-stats.js','utf8');
    let submit, config, updated = 0;
    const elements={
        'budget-filters':{reportValidity:()=>true,addEventListener:(event,fn)=>submit=fn},
        'budget-chart-message':{textContent:''},'budget-chart-box':{hidden:true},
        'budgetChart':{},'budget-month':{value:'12'},'budget-year':{value:'2026'}
    };
    let response={ok:true,data:{budgets:[{category:'Food',amount:300,actualExpenses:150}]}};
    vm.runInNewContext(script,{
        document:{getElementById:id=>elements[id]},Intl,
        fetch:async()=>({ok:response.ok,json:async()=>response.data}),
       
        Chart: class {
            constructor(canvas, options) {
            config = options;
            this.data = options.data;
        }

        update() {
            updated++;
        }
}
    });
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(config.type,'bar');assert.equal(config.data.datasets[1].data[0],150);
    assert.equal(elements['budget-chart-box'].hidden,false);
    response={ok:true,data:{budgets:[]}};await submit({preventDefault(){}});
    assert.match(elements['budget-chart-message'].textContent,/No budgets/);assert.equal(updated,0);
    response={ok:false,data:{error:'Database unavailable'}};await submit({preventDefault(){}});
    assert.equal(elements['budget-chart-message'].textContent,'Database unavailable');
    assert.equal(elements['budget-chart-box'].hidden,true);
});

test("monthly summary uses cents, empty totals and distinct over-budget categories", () => {
    const budgets=[
        calculateBudget({category:'Food',amount:300,month:12,year:2026},150),
        calculateBudget({category:'Transport',amount:100,month:12,year:2026},100),
        calculateBudget({category:'Entertainment',amount:50,month:12,year:2026},75),
        calculateBudget({category:'Utilities',amount:80,month:12,year:2026},0)
    ];
    assert.deepEqual(summarizeBudgets(budgets),{totalBudget:530,actualSpending:325,remainingBudget:205,overBudgetCategories:1});
    assert.deepEqual(summarizeBudgets([]),{totalBudget:0,actualSpending:0,remainingBudget:0,overBudgetCategories:0});
});
