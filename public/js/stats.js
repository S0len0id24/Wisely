// Khant Si Thu Hein (24323080) 
// Get the chart canvas
const canvas = document.getElementById("expensesChart");

// Draw the income and expenses chart
function drawFinancialChart(labels, income, expenses) {

    new Chart(canvas, {

        type: "bar",

        data: {
            labels: labels,
            datasets: [
                {
                    label: "Income (€)",
                    data: income,
                    backgroundColor: "#166534"
                },
                {
                    label: "Expenses (€)",
                    data: expenses,
                    backgroundColor: "#dc2626"
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true
                }
            },
            plugins: {
                title: {
                    display: true,
                    text: "Monthly Income vs Expenses"
                }
            }
        }
    });
}

// Load financial statistics from the server
async function loadStats() {

    const res = await fetch("/api/transactions/stats");
    const { totals } = await res.json();

    // Get unique months
    const months = [];

    totals.forEach(t => {
        if (!months.includes(t.start)) {
            months.push(t.start);
        }
    });

    // Format month names
    const labels = months.map(month =>
        new Date(month).toLocaleDateString("en-IE", {
            month: "long",
            year: "numeric",
            timeZone: "UTC"
        })
    );

    const income = [];
    const expenses = [];

    // Calculate income and expenses for each month
    months.forEach(month => {

        const incomeRecord = totals.find(t =>
            t.start === month && t.type === "Income"
        );

        const expenseRecord = totals.find(t =>
            t.start === month && t.type === "Expense"
        );

        //using ternary operator
        income.push(incomeRecord ? incomeRecord.total : 0);
        expenses.push(expenseRecord ? expenseRecord.total : 0);
    });

    drawFinancialChart(labels, income, expenses);
}

// Load statistics when the page opens
loadStats();