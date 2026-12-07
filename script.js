
const $ = id => document.getElementById(id);

let transactions = JSON.parse(
  localStorage.getItem("finora_transactions") || "[]"
);

let editingId = null;

const money = amount =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(amount);

const today = new Date().toISOString().slice(0, 10);

$("today").textContent = new Date().toLocaleDateString("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric"
});

$("date").value = today;

function save() {
  localStorage.setItem(
    "finora_transactions",
    JSON.stringify(transactions)
  );
}

function selectedTransactions() {
  const period = $("periodSelect").value;

  if (period === "all") return transactions;

  const now = new Date();

  return transactions.filter(t => {
    const d = new Date(t.date + "T00:00:00");

    return (
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear()
    );
  });
}

function render() {
  const list = selectedTransactions();

  const income = list
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  const expense = list
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  $("balance").textContent = money(income - expense);
  $("income").textContent = money(income);
  $("expense").textContent = money(expense);

  const savingRate = income
    ? Math.max(0, ((income - expense) / income) * 100)
    : 0;

  $("savingRate").textContent = savingRate.toFixed(1) + "%";

  renderRows();
  renderBreakdown();
  renderChart();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function renderRows() {
  const query = $("search").value.toLowerCase();
  const filter = $("filter").value;

  const list = selectedTransactions()
    .filter(t =>
      (filter === "all" || t.type === filter) &&
      `${t.description} ${t.category}`.toLowerCase().includes(query)
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  $("transactionRows").innerHTML = list.length
    ? list.map(t => `
      <tr>
        <td>${escapeHtml(t.description)}</td>
        <td>${escapeHtml(t.category)}</td>
        <td>${new Date(t.date + "T00:00:00").toLocaleDateString("en-IN")}</td>
        <td>
          <span class="type-pill ${t.type}">${t.type}</span>
        </td>
        <td class="right ${
          t.type === "income" ? "amount-income" : "amount-expense"
        }">
          ${t.type === "income" ? "+" : "−"}${money(t.amount)}
        </td>
        <td class="row-actions">
          <button onclick="editTransaction('${t.id}')" title="Edit">✎</button>
          <button onclick="deleteTransaction('${t.id}')" title="Delete">×</button>
        </td>
      </tr>
    `).join("")
    : '<tr><td colspan="6" class="empty-table">No matching transactions found.</td></tr>';
}

function renderBreakdown() {
  const expenses = selectedTransactions().filter(
    t => t.type === "expense"
  );

  const total = expenses.reduce((sum, t) => sum + t.amount, 0);
  const categories = {};

  expenses.forEach(t => {
    categories[t.category] =
      (categories[t.category] || 0) + t.amount;
  });

  const entries = Object.entries(categories)
    .sort((a, b) => b[1] - a[1]);

  $("breakdown").innerHTML = entries.length
    ? entries.map(([name, value]) => `
      <div class="break-row">
        <span class="break-name">${escapeHtml(name)}</span>
        <span class="break-amount">${money(value)}</span>
        <div class="progress">
          <span style="width:${total ? value / total * 100 : 0}%"></span>
        </div>
      </div>
    `).join("")
    : '<p class="empty-state">Your categories will appear here.</p>';
}

function renderChart() {
  const months = [];
  const now = new Date();

  for (let i = 5; i >= 0; i--) {
    const d = new Date(
      now.getFullYear(),
      now.getMonth() - i,
      1
    );

    months.push({
      key: `${d.getFullYear()}-${String(
        d.getMonth() + 1
      ).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-IN", {
        month: "short"
      })
    });
  }

  const data = months.map(month => {
    const items = transactions.filter(
      t => t.date.startsWith(month.key)
    );

    return {
      ...month,
      income: items
        .filter(t => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0),
      expense: items
        .filter(t => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0)
    };
  });

  const max = Math.max(
    1,
    ...data.flatMap(d => [d.income, d.expense])
  );

  $("chart").innerHTML = data.some(
    d => d.income || d.expense
  )
    ? data.map(d => `
      <div class="bar-group">
        <div class="bar"
          title="Income: ${money(d.income)}"
          style="height:${Math.max(2, d.income / max * 100)}%">
        </div>
        <div class="bar expense"
          title="Expenses: ${money(d.expense)}"
          style="height:${Math.max(2, d.expense / max * 100)}%">
        </div>
        <span class="bar-label">${d.label}</span>
      </div>
    `).join("")
    : '<div class="empty-chart">Add transactions to see your cash flow.</div>';
}

// Add or update a transaction
$("transactionForm").addEventListener("submit", event => {
  event.preventDefault();

  const item = {
    id: editingId || crypto.randomUUID(),
    description: $("description").value.trim(),
    amount: Number($("amount").value),
    type: $("type").value,
    category: $("category").value,
    date: $("date").value
  };

  if (
    !item.description ||
    !item.date ||
    !Number.isFinite(item.amount) ||
    item.amount <= 0
  ) {
    alert("Please enter valid transaction details.");
    return;
  }

  if (editingId) {
    transactions = transactions.map(t =>
      t.id === editingId ? item : t
    );
  } else {
    transactions.push(item);
  }

  save();
  resetForm();
  render();
});

// Edit transaction
window.editTransaction = id => {
  const t = transactions.find(item => item.id === id);
  if (!t) return;

  editingId = id;

  $("description").value = t.description;
  $("amount").value = t.amount;
  $("type").value = t.type;
  $("category").value = t.category;
  $("date").value = t.date;

  $("submitBtn").textContent = "Save changes";
  $("cancelEdit").hidden = false;

  $("add").scrollIntoView({ behavior: "smooth" });
};

// Delete transaction
window.deleteTransaction = id => {
  if (confirm("Delete this transaction?")) {
    transactions = transactions.filter(t => t.id !== id);
    save();
    render();
  }
};

// Reset form
function resetForm() {
  $("transactionForm").reset();
  $("date").value = today;

  editingId = null;

  $("submitBtn").textContent = "＋ Save transaction";
  $("cancelEdit").hidden = true;
}

$("cancelEdit").addEventListener("click", resetForm);

// Search, filters and monthly view
$("search").addEventListener("input", renderRows);
$("filter").addEventListener("change", renderRows);
$("periodSelect").addEventListener("change", render);

// Dark mode
$("themeBtn").addEventListener("click", () => {
  document.body.classList.toggle("dark");

  localStorage.setItem(
    "finora_dark",
    document.body.classList.contains("dark")
  );
});

if (localStorage.getItem("finora_dark") === "true") {
  document.body.classList.add("dark");
}

// Mobile navigation
$("menuBtn").addEventListener("click", () => {
  $("sidebar").classList.toggle("open");
});

document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", () => {
    $("sidebar").classList.remove("open");
  });
});

// Initial dashboard display
render();
