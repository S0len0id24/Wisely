// @AUTHOR: x24254215
// Reference: Week 13 - Data Visualisation, Slides 17 and 32.
// Adapted the lecturer's fetch(), map() and Chart.js approach.
// Budget comparison chart and error handling developed
// with AI assistance and adapted to the lecture structure.

// Budget chart elements - x24254215
const budgetCanvas = document.getElementById("budgetChart");
const budgetForm = document.getElementById("budget-filters");
const budgetMessage = document.getElementById("budget-chart-message");
const budgetBox = document.getElementById("budget-chart-box");

let budgetChart = null;
let latestBudgetRequest = 0;

// Draw or update the budget chart
function drawBudgetChart(labels, planned, actual) {

    if (budgetChart) {

        budgetChart.data.labels = labels;
        budgetChart.data.datasets[0].data = planned;
        budgetChart.data.datasets[1].data = actual;

        budgetChart.update();
        return;
    }

    budgetChart = new Chart(budgetCanvas, {

        type: "bar",

        data: {
            labels: labels,

            datasets: [
                {
                    label: "Planned Budget",
                    data: planned,
                    backgroundColor: "#166534"
                },
                {
                    label: "Actual Expenses",
                    data: actual,
                    backgroundColor: "#dc2626"
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: value => "€" + value
                    }
                }
            },

            plugins: {
                title: {
                    display: true,
                    text: "Planned Budget vs Actual Expenses"
                },
                tooltip: {
                    callbacks: {
                        label: context =>
                            context.dataset.label + ": €" +
                            context.parsed.y.toFixed(2)
                    }
                }
            }
        }
    });
}

// Retrieve budget information from the server
async function loadBudgets(event) {

    if (event) {
        event.preventDefault();
    }

    if (!budgetForm.reportValidity()) {
        return;
    }

    const requestNumber = ++latestBudgetRequest;

    const month = document.getElementById("budget-month").value;
    const year = document.getElementById("budget-year").value;

    budgetMessage.textContent = "Loading budgets...";
    budgetBox.hidden = true;

    try {

        const response = await fetch(
            `/api/budgets/stats?month=${month}&year=${year}`
        );

        const data = await response.json();

        if (requestNumber !== latestBudgetRequest) {
            return;
        }

        if (!response.ok) {
            throw new Error(data.error || "Could not load budgets.");
        }

        if (data.budgets.length === 0) {
            budgetMessage.textContent =
                "No budgets for this month and year.";
            return;
        }

        const labels = data.budgets.map(budget => budget.category);

        const planned = data.budgets.map(budget => budget.amount);

        const actual = data.budgets.map(budget => budget.actualExpenses);

        budgetBox.hidden = false;

        drawBudgetChart(labels, planned, actual);

        budgetMessage.textContent =
            "Only budgeted categories are shown. Transaction dates use UTC.";

    } catch (error) {

        if (requestNumber !== latestBudgetRequest) {
            return;
        }

        console.log(error);

        budgetMessage.textContent = error.message ||
            "Could not load budget statistics.";

        budgetBox.hidden = true;
    }
}

// Reload chart when the user changes the period
budgetForm.addEventListener("submit", loadBudgets);

// Load chart when the page opens
loadBudgets();