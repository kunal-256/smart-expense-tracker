const form = document.getElementById("transactionForm");
const transactionList = document.getElementById("transactionList");
const monthFilter = document.getElementById("monthFilter");

let transactions = [];
let editingId = null;
let expenseChart = null;

// Today's date
const today = new Date();

const todayString =
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

// Format Indian currency
const money = amount =>
    "₹" + Number(amount).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

// Initialize date and month filter
document.getElementById("expenseDate").value = todayString;
monthFilter.value = todayString.slice(0, 7);

document.getElementById("currentDate").textContent =
    today.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });


// Load transactions from Flask
async function loadTransactions() {
    try {
        const month = monthFilter.value;

        const response = await fetch(
            `/api/transactions?month=${encodeURIComponent(month)}`
        );

        if (!response.ok) {
            throw new Error("Could not load transactions");
        }

        transactions = await response.json();

        updateDashboard();
        displayTransactions();
        updateChart();

    } catch (error) {
        showMessage(error.message, true);
    }
}


// Update dashboard totals
function updateDashboard() {
    const income = transactions
        .filter(item => item.transaction_type === "income")
        .reduce((sum, item) => sum + Number(item.amount), 0);

    const expenses = transactions
        .filter(item => item.transaction_type === "expense")
        .reduce((sum, item) => sum + Number(item.amount), 0);

    const balance = income - expenses;

    document.getElementById("totalIncome").textContent =
        money(income);

    document.getElementById("totalExpenses").textContent =
        money(expenses);

    document.getElementById("totalBalance").textContent =
        money(balance);
}


// Display transaction history
function displayTransactions() {
    transactionList.replaceChildren();

    document.getElementById("emptyMessage").hidden =
        transactions.length !== 0;

    transactions.forEach(item => {
        const row = document.createElement("tr");

        function addCell(value) {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
            return cell;
        }

        addCell(item.title);
        addCell(item.category);
        addCell(item.expense_date);

        const typeCell = addCell("");
        const typeBadge = document.createElement("span");

        typeBadge.className =
            item.transaction_type === "income"
                ? "type-badge type-income"
                : "type-badge type-expense";

        typeBadge.textContent =
            item.transaction_type === "income"
                ? "Income"
                : "Expense";

        typeCell.appendChild(typeBadge);

        const amountCell = addCell(
            (item.transaction_type === "income" ? "+" : "-") +
            money(item.amount)
        );

        amountCell.className =
            item.transaction_type === "income"
                ? "amount-income"
                : "amount-expense";

        const actionCell = addCell("");
        const buttons = document.createElement("div");
        buttons.className = "action-buttons";

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "action-btn edit-btn";
        editButton.addEventListener("click", () => editTransaction(item.id));

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "action-btn delete-btn";
        deleteButton.addEventListener("click", () => deleteTransaction(item.id));

        buttons.append(editButton, deleteButton);
        actionCell.appendChild(buttons);

        transactionList.appendChild(row);
    });
}


// Update expense category chart
function updateChart() {
    const expenses = transactions.filter(
        item => item.transaction_type === "expense"
    );

    const categories = {};

    expenses.forEach(item => {
        categories[item.category] =
            (categories[item.category] || 0) + Number(item.amount);
    });

    const labels = Object.keys(categories);
    const values = Object.values(categories);

    document.getElementById("chartEmpty").hidden =
        expenses.length !== 0;

    if (expenseChart) {
        expenseChart.destroy();
        expenseChart = null;
    }

    if (!expenses.length) return;

    const ctx = document.getElementById("expenseChart");

    expenseChart = new Chart(ctx, {
        type: "doughnut",

        data: {
            labels: labels,
            datasets: [{
                data: values,
                backgroundColor: [
                    "#38bdf8",
                    "#818cf8",
                    "#f472b6",
                    "#facc15",
                    "#4ade80",
                    "#fb923c",
                    "#a78bfa",
                    "#94a3b8",
                    "#2dd4bf",
                    "#e879f9",
                    "#f97316"
                ],
                borderWidth: 0
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: true,

            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        color: "#f1f5f9",
                        padding: 18
                    }
                }
            }
        }
    });
}


// Show success and error messages
function showMessage(message, isError = false) {
    const element = document.getElementById("message");

    element.textContent = message;
    element.classList.toggle("error", isError);
}


// Add or update transaction
form.addEventListener("submit", async event => {
    event.preventDefault();

    const transaction = {
        transaction_type:
            document.getElementById("transactionType").value,

        title:
            document.getElementById("title").value.trim(),

        amount:
            document.getElementById("amount").value,

        category:
            document.getElementById("category").value,

        expense_date:
            document.getElementById("expenseDate").value
    };

    try {
        const url = editingId
            ? `/api/transactions/${editingId}`
            : "/api/transactions";

        const response = await fetch(url, {
            method: editingId ? "PUT" : "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(transaction)
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Something went wrong");
        }

        showMessage(result.message);

        resetForm();
        await loadTransactions();

    } catch (error) {
        showMessage(error.message, true);
    }
});


// Edit transaction
function editTransaction(id) {
    const item = transactions.find(
        transaction => transaction.id === id
    );

    if (!item) return;

    editingId = id;

    document.getElementById("transactionType").value =
        item.transaction_type;

    document.getElementById("title").value = item.title;
    document.getElementById("amount").value = item.amount;
    document.getElementById("category").value = item.category;
    document.getElementById("expenseDate").value = item.expense_date;

    document.getElementById("formHeading").textContent =
        "Edit Transaction";

    document.getElementById("submitButton").textContent =
        "Update Transaction";

    document.getElementById("cancelEdit").hidden = false;

    document.getElementById("add-transaction").scrollIntoView({
        behavior: "smooth"
    });
}


// Delete transaction
async function deleteTransaction(id) {
    if (!confirm("Are you sure you want to delete this transaction?")) {
        return;
    }

    try {
        const response = await fetch(`/api/transactions/${id}`, {
            method: "DELETE"
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Could not delete transaction");
        }

        if (editingId === id) {
            resetForm();
        }

        showMessage(result.message);
        await loadTransactions();

    } catch (error) {
        showMessage(error.message, true);
    }
}


// Reset form
function resetForm() {
    editingId = null;

    form.reset();

    document.getElementById("expenseDate").value = todayString;
    document.getElementById("transactionType").value = "expense";

    document.getElementById("formHeading").textContent =
        "Add New Transaction";

    document.getElementById("submitButton").textContent =
        "Add Transaction";

    document.getElementById("cancelEdit").hidden = true;
}


// Cancel editing
document.getElementById("cancelEdit").addEventListener(
    "click",
    resetForm
);


// Month filter
monthFilter.addEventListener("change", loadTransactions);


// Start application
loadTransactions();