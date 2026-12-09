/**
 * Mobile Dukan Hisab Kitab - Advanced Full-Stack Ledger Client
 * Built with ES6+, Offline-first local calculations & TrumpleDroid API
 */

// Application State
const state = {
  appId: "mobileshopkhata",
  apiBaseUrl: "https://trumpledroid-api.cloudbeta28624.workers.dev",
  token: localStorage.getItem("mobileshop_token") || null,
  userEmail: localStorage.getItem("mobileshop_user") || null,
  transactions: [],
  repairs: [],
  customers: [],
  activeTab: "transactions",
  searchQuery: "",
  authMode: "login" // 'login' or 'register'
};

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener("DOMContentLoaded", async () => {
  await loadAppMeta();
  setupEventListeners();
  loadLocalStoredData();
  
  if (state.token) {
    updateAuthUI();
    fetchBackendData();
  } else {
    updateAuthUI();
    renderAllViews();
  }
});

async function loadAppMeta() {
  try {
    const res = await fetch("app-meta.json");
    if (res.ok) {
      const meta = await res.json();
      state.appId = meta.app_id || meta.app_name || "mobileshopkhata";
    }
  } catch (err) {
    console.warn("Could not read app-meta.json, using default app_id:", state.appId);
  }
}

// Local Storage Fallback Cache
function loadLocalStoredData() {
  const cachedTxns = localStorage.getItem("dukan_txns");
  const cachedRepairs = localStorage.getItem("dukan_repairs");
  const cachedCust = localStorage.getItem("dukan_customers");

  if (cachedTxns) state.transactions = JSON.parse(cachedTxns);
  if (cachedRepairs) state.repairs = JSON.parse(cachedRepairs);
  if (cachedCust) state.customers = JSON.parse(cachedCust);

  // If initial load is empty, seed 2 sample records so the shopkeeper sees helpful UI
  if (state.transactions.length === 0 && !state.token) {
    seedInitialDemoData();
  }
}

function persistLocalData() {
  localStorage.setItem("dukan_txns", JSON.stringify(state.transactions));
  localStorage.setItem("dukan_repairs", JSON.stringify(state.repairs));
  localStorage.setItem("dukan_customers", JSON.stringify(state.customers));
}

function seedInitialDemoData() {
  const today = new Date().toISOString().split("T")[0];
  state.transactions = [
    {
      id: "demo_1",
      type: "sale",
      category: "Accessories",
      description: "Fast Charger 33W Type-C",
      amount: 450,
      payment_mode: "upi",
      customer_name: "अमित कुमार",
      date: `${today} 11:30`
    },
    {
      id: "demo_2",
      type: "sale",
      category: "Mobile Sale",
      description: "Realme C53 (6GB/128GB)",
      amount: 9999,
      payment_mode: "cash",
      customer_name: "सुनील वर्मा",
      date: `${today} 14:15`
    }
  ];

  state.repairs = [
    {
      id: "rep_1",
      customer_name: "दिनेश सैनी",
      phone: "9876543210",
      model: "Vivo Y20",
      problem: "OG कॉम्बो डिस्प्ले बदलना है",
      estimated_cost: 1600,
      advance: 500,
      balance: 1100, // 1600 - 500
      status: "In-Progress",
      received_date: today
    }
  ];

  state.customers = [
    {
      id: "cust_1",
      name: "राजेश टेलर",
      phone: "9829012345",
      total_credit: 2400,
      total_paid: 1000,
      balance: 1400, // 2400 - 1000
      notes: "कवर व ग्लास लगवाया"
    }
  ];
  persistLocalData();
}

// ==========================================
// MANDATORY OFFLINE CALCULATIONS
// All mathematical & deterministic logic executes locally
// ==========================================
const Calculations = {
  // Balance calculation for Repair: estimated_cost - advance
  calcRepairBalance(estimatedCost, advance) {
    const cost = Number(estimatedCost) || 0;
    const adv = Number(advance) || 0;
    return Math.max(0, cost - adv);
  },

  // Balance calculation for Customer Udhar: total_credit - total_paid
  calcCustomerBalance(credit, paid) {
    const c = Number(credit) || 0;
    const p = Number(paid) || 0;
    return Math.max(0, c - p);
  },

  // Net Cash Flow: Cash in hand = Total In (Cash + UPI) - Total Expense
  calcTodaySummary(transactions) {
    const todayPrefix = new Date().toISOString().split("T")[0];
    let todaySales = 0;
    let salesCount = 0;
    let cashIn = 0;
    let cashOut = 0;

    transactions.forEach(t => {
      const amt = Number(t.amount) || 0;
      const isToday = (t.date || "").startsWith(todayPrefix);

      if (t.type === "sale") {
        if (isToday) {
          todaySales += amt;
          salesCount++;
        }
        if (t.payment_mode === "cash" || t.payment_mode === "upi") {
          cashIn += amt;
        }
      } else if (t.type === "expense") {
        cashOut += amt;
      }
    });

    const cashInHand = Math.max(0, cashIn - cashOut);

    return {
      todaySales,
      salesCount,
      cashInHand,
      totalCashIn: cashIn,
      totalCashOut: cashOut
    };
  },

  // Total Outstanding Market Udhar
  calcTotalUdhar(customers) {
    let total = 0;
    let count = 0;
    customers.forEach(c => {
      const bal = Number(c.balance) || 0;
      if (bal > 0) {
        total += bal;
        count++;
      }
    });
    return { total, count };
  },

  // Pending Repairs and revenue estimate
  calcPendingRepairs(repairs) {
    let pendingCount = 0;
    let expectedAmount = 0;
    repairs.forEach(r => {
      if (r.status !== "Delivered") {
        pendingCount++;
        expectedAmount += (Number(r.balance) || 0);
      }
    });
    return { pendingCount, expectedAmount };
  }
};

// ==========================================
// UI RE-RENDERING & RECALCULATION
// ==========================================
function renderAllViews() {
  updateDashboardMetrics();
  renderTransactions();
  renderRepairs();
  renderCustomers();
}

function updateDashboardMetrics() {
  // Local Deterministic Calculations
  const todaySummary = Calculations.calcTodaySummary(state.transactions);
  const udharSummary = Calculations.calcTotalUdhar(state.customers);
  const repairSummary = Calculations.calcPendingRepairs(state.repairs);

  // Update UI Elements
  document.getElementById("statTodaySales").textContent = `₹${todaySummary.todaySales.toLocaleString("en-IN")}`;
  document.getElementById("statTodaySalesCount").textContent = `${todaySummary.salesCount} बिक्री आज`;

  document.getElementById("statCashInHand").textContent = `₹${todaySummary.cashInHand.toLocaleString("en-IN")}`;

  document.getElementById("statPendingRepairs").textContent = repairSummary.pendingCount;
  document.getElementById("statRepairExpectedAmount").textContent = `बाकी रकम: ₹${repairSummary.expectedAmount.toLocaleString("en-IN")}`;

  document.getElementById("statTotalUdhar").textContent = `₹${udharSummary.total.toLocaleString("en-IN")}`;
  document.getElementById("statUdharCustomersCount").textContent = `${udharSummary.count} ग्राहकों का बाकी`;
}

// 1. Transactions List
function renderTransactions() {
  const tbody = document.getElementById("transactionTableBody");
  const emptyState = document.getElementById("txnsEmptyState");
  const filterType = document.getElementById("txnFilterType").value;
  const filterMode = document.getElementById("txnFilterMode").value;
  const search = state.searchQuery.toLowerCase();

  const filtered = state.transactions.filter(t => {
    if (filterType !== "all" && t.type !== filterType) return false;
    if (filterMode !== "all" && t.payment_mode !== filterMode) return false;
    if (search) {
      const text = `${t.description || ""} ${t.customer_name || ""} ${t.category || ""}`.toLowerCase();
      if (!text.includes(search)) return false;
    }
    return true;
  });

  document.getElementById("txnCountBadge").textContent = filtered.length;

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  tbody.innerHTML = filtered.map(t => {
    const isSale = t.type === "sale";
    const modeBadge = t.payment_mode === "cash" 
      ? '<span class="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px]">CASH</span>'
      : t.payment_mode === "upi"
      ? '<span class="px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[10px]">UPI</span>'
      : '<span class="px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[10px]">उधार</span>';

    return `
      <tr class="hover:bg-slate-800/40 border-b border-slate-800/50">
        <td class="p-3.5 text-slate-400 text-xs whitespace-nowrap">${t.date || "आज"}</td>
        <td class="p-3.5">
          <span class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-semibold ${isSale ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}">
            <i class="fa-solid ${isSale ? 'fa-arrow-down-left' : 'fa-arrow-up-right'}"></i>
            ${t.category || (isSale ? 'बिक्री' : 'खर्च')}
          </span>
        </td>
        <td class="p-3.5">
          <div class="font-bold text-white text-xs sm:text-sm">${t.description || "विवरण नहीं"}</div>
          <div class="text-[11px] text-slate-400">${t.customer_name ? `ग्राहक: ${t.customer_name}` : ''}</div>
        </td>
        <td class="p-3.5 whitespace-nowrap">${modeBadge}</td>
        <td class="p-3.5 text-right font-black ${isSale ? 'text-emerald-400' : 'text-rose-400'} text-sm">
          ${isSale ? '+' : '-'}₹${Number(t.amount).toLocaleString('en-IN')}
        </td>
        <td class="p-3.5 text-center whitespace-nowrap">
          <div class="flex items-center justify-center gap-1.5">
            <button onclick="openReceiptModalForTxn('${t.id}')" title="रसीद प्रिंट करें" class="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800">
              <i class="fa-solid fa-receipt"></i>
            </button>
            <button onclick="deleteRecord('transactions', '${t.id}')" title="हटाएं" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

// 2. Mobile Repairs Grid
function renderRepairs() {
  const container = document.getElementById("repairsGrid");
  const emptyState = document.getElementById("repairsEmptyState");
  const filterStatus = document.getElementById("repairFilterStatus").value;
  const search = state.searchQuery.toLowerCase();

  const filtered = state.repairs.filter(r => {
    if (filterStatus !== "all" && r.status !== filterStatus) return false;
    if (search) {
      const text = `${r.customer_name || ""} ${r.phone || ""} ${r.model || ""} ${r.problem || ""}`.toLowerCase();
      if (!text.includes(search)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  container.innerHTML = filtered.map(r => {
    const statusClasses = {
      "Pending": "bg-amber-500/10 text-amber-400 border-amber-500/20",
      "In-Progress": "bg-blue-500/10 text-blue-400 border-blue-500/20",
      "Ready": "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      "Delivered": "bg-slate-700/20 text-slate-400 border-slate-700"
    };

    return `
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition shadow-lg">
        <div>
          <div class="flex items-start justify-between gap-2 mb-2">
            <div>
              <span class="text-xs font-bold text-amber-400 uppercase tracking-wide">${r.model}</span>
              <h4 class="text-sm font-black text-white">${r.customer_name}</h4>
              <p class="text-xs text-slate-400 font-mono">${r.phone || 'नंबर नहीं'}</p>
            </div>
            <span class="text-[10px] font-bold px-2 py-1 rounded-full border ${statusClasses[r.status] || statusClasses['Pending']}">
              ${r.status}
            </span>
          </div>

          <div class="bg-slate-950 p-2.5 rounded-xl border border-slate-800/80 my-3 text-xs">
            <span class="text-slate-500 text-[10px] uppercase font-bold block">समस्या (Fault):</span>
            <span class="text-slate-200 font-medium">${r.problem || 'जांच बाकी'}</span>
          </div>

          <div class="grid grid-cols-3 gap-2 text-center text-xs py-2 border-y border-slate-800/60 mb-3">
            <div>
              <span class="text-[10px] text-slate-500 block">कुल खर्च</span>
              <span class="font-bold text-white">₹${Number(r.estimated_cost).toLocaleString('en-IN')}</span>
            </div>
            <div>
              <span class="text-[10px] text-slate-500 block">एडवांस</span>
              <span class="font-bold text-emerald-400">₹${Number(r.advance).toLocaleString('en-IN')}</span>
            </div>
            <div>
              <span class="text-[10px] text-slate-500 block">बाकी</span>
              <span class="font-black text-rose-400">₹${Number(r.balance).toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2">
          <!-- WhatsApp Update -->
          <button onclick="shareRepairWhatsApp('${r.id}')" class="text-xs bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 px-3 py-1.5 rounded-lg flex items-center gap-1 font-semibold">
            <i class="fa-brands fa-whatsapp"></i> मैसेज
          </button>
          
          <div class="flex items-center gap-1.5">
            <!-- Quick Status changer -->
            <button onclick="toggleRepairStatus('${r.id}')" title="अगला स्टेटस" class="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1.5 rounded-lg border border-slate-700">
              <i class="fa-solid fa-arrows-rotate mr-1 text-amber-400"></i>स्थिति बदलें
            </button>
            <button onclick="deleteRecord('repairs', '${r.id}')" title="डिलीट करें" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-400">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// 3. Customer Udhar Khata
function renderCustomers() {
  const tbody = document.getElementById("customersTableBody");
  const emptyState = document.getElementById("udharEmptyState");
  const search = state.searchQuery.toLowerCase();

  const filtered = state.customers.filter(c => {
    if (search) {
      const text = `${c.name || ""} ${c.phone || ""} ${c.notes || ""}`.toLowerCase();
      if (!text.includes(search)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  tbody.innerHTML = filtered.map(c => {
    const bal = Number(c.balance) || 0;
    return `
      <tr class="hover:bg-slate-800/40 border-b border-slate-800/50">
        <td class="p-3.5">
          <div class="font-bold text-white text-xs sm:text-sm">${c.name}</div>
          <div class="text-[11px] text-slate-400">${c.notes || ''}</div>
        </td>
        <td class="p-3.5 text-xs text-slate-300 font-mono">${c.phone || '-'}</td>
        <td class="p-3.5 text-right font-bold text-rose-400 text-xs sm:text-sm">₹${Number(c.total_credit).toLocaleString('en-IN')}</td>
        <td class="p-3.5 text-right font-bold text-emerald-400 text-xs sm:text-sm">₹${Number(c.total_paid).toLocaleString('en-IN')}</td>
        <td class="p-3.5 text-right font-black ${bal > 0 ? 'text-amber-400' : 'text-slate-400'} text-sm">
          ₹${bal.toLocaleString('en-IN')}
        </td>
        <td class="p-3.5 text-center whitespace-nowrap">
          <div class="flex items-center justify-center gap-2">
            <button onclick="shareUdharWhatsApp('${c.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 border border-emerald-500/20 text-xs flex items-center gap-1 font-semibold">
              <i class="fa-brands fa-whatsapp"></i> तगादा (Reminder)
            </button>
            <button onclick="openEditCustomer('${c.id}')" title="अपडेट / जमा करें" class="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button onclick="deleteRecord('customers', '${c.id}')" title="हटाएं" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

// ==========================================
// EVENT LISTENERS & UI INTERACTIONS
// ==========================================
function setupEventListeners() {
  // Tab switching
  document.getElementById("tabTransactionsBtn").addEventListener("click", () => switchMainTab("transactions"));
  document.getElementById("tabRepairsBtn").addEventListener("click", () => switchMainTab("repairs"));
  document.getElementById("tabUdharBtn").addEventListener("click", () => switchMainTab("udhar"));

  // Search input
  document.getElementById("globalSearchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderAllViews();
  });

  // Filters
  document.getElementById("txnFilterType").addEventListener("change", renderTransactions);
  document.getElementById("txnFilterMode").addEventListener("change", renderTransactions);
  document.getElementById("repairFilterStatus").addEventListener("change", renderRepairs);

  // Manual refresh / sync
  document.getElementById("refreshDataBtn").addEventListener("click", () => {
    if (state.token) {
      showToast("क्लाउड से डेटा लोड हो रहा है...", "info");
      fetchBackendData();
    } else {
      showToast("लोकल डेटा ताज़ा किया गया", "success");
      renderAllViews();
    }
  });

  // Modals Open
  document.getElementById("openNewEntryModalBtn").addEventListener("click", () => {
    document.getElementById("txnForm").reset();
    document.getElementById("txnId").value = "";
    document.getElementById("txnModalTitle").textContent = "नई दुकान एंट्री (बिक्री / खर्च)";
    openModal("txnModal");
  });

  document.getElementById("openNewRepairBtn")?.addEventListener("click", () => {
    document.getElementById("repairForm").reset();
    document.getElementById("repairId").value = "";
    document.getElementById("repairModalTitle").textContent = "नया मोबाइल रिपेयरिंग जॉब कार्ड";
    document.getElementById("repairBalanceDisplay").textContent = "₹0";
    openModal("repairModal");
  });

  document.getElementById("openNewCustomerUdharBtn")?.addEventListener("click", () => {
    document.getElementById("customerForm").reset();
    document.getElementById("customerId").value = "";
    document.getElementById("customerModalTitle").textContent = "नया ग्राहक उधार खाता";
    document.getElementById("custBalancePreview").textContent = "₹0";
    openModal("customerModal");
  });

  // Modal Closers
  document.querySelectorAll(".closeModalBtn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".modal").forEach(m => m.classList.add("hidden"));
    });
  });

  // Interactive Live Calculation in Repair Modal
  const costInput = document.getElementById("repairCost");
  const advInput = document.getElementById("repairAdvance");
  const updateRepairCalc = () => {
    const bal = Calculations.calcRepairBalance(costInput.value, advInput.value);
    document.getElementById("repairBalanceDisplay").textContent = `₹${bal}`;
  };
  costInput.addEventListener("input", updateRepairCalc);
  advInput.addEventListener("input", updateRepairCalc);

  // Interactive Live Calculation in Customer Modal
  const credInput = document.getElementById("custCredit");
  const paidInput = document.getElementById("custPaid");
  const updateCustCalc = () => {
    const bal = Calculations.calcCustomerBalance(credInput.value, paidInput.value);
    document.getElementById("custBalancePreview").textContent = `₹${bal}`;
  };
  credInput.addEventListener("input", updateCustCalc);
  paidInput.addEventListener("input", updateCustCalc);

  // Form Submissions
  document.getElementById("txnForm").addEventListener("submit", handleTransactionSubmit);
  document.getElementById("repairForm").addEventListener("submit", handleRepairSubmit);
  document.getElementById("customerForm").addEventListener("submit", handleCustomerSubmit);

  // Auth Modal & Handlers
  document.getElementById("authBtn").addEventListener("click", () => {
    if (state.token) {
      if (confirm(`लॉगआउट करना चाहते हैं? (${state.userEmail})`)) {
        handleLogout();
      }
    } else {
      openModal("authModal");
    }
  });

  document.getElementById("switchLoginTab").addEventListener("click", () => setAuthMode("login"));
  document.getElementById("switchRegisterTab").addEventListener("click", () => setAuthMode("register"));
  document.getElementById("authForm").addEventListener("submit", handleAuthSubmit);

  // Forgot Password / OTP
  document.getElementById("openForgotPassBtn").addEventListener("click", () => {
    document.getElementById("forgotPasswordSection").classList.toggle("hidden");
  });
  document.getElementById("requestOtpBtn").addEventListener("click", handleRequestOtp);
  document.getElementById("submitResetPassBtn").addEventListener("click", handleResetPassword);

  // Print Slip
  document.getElementById("printSlipBtn").addEventListener("click", () => window.print());
}

function switchMainTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".tab-btn").forEach(btn => btn.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.add("hidden"));

  if (tab === "transactions") {
    document.getElementById("tabTransactionsBtn").classList.add("active");
    document.getElementById("tabTransactions").classList.remove("hidden");
  } else if (tab === "repairs") {
    document.getElementById("tabRepairsBtn").classList.add("active");
    document.getElementById("tabRepairs").classList.remove("hidden");
  } else if (tab === "udhar") {
    document.getElementById("tabUdharBtn").classList.add("active");
    document.getElementById("tabUdhar").classList.remove("hidden");
  }
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

// ==========================================
// FORM SUBMISSION & BACKEND CRUD
// ==========================================

// 1. Transaction Form
async function handleTransactionSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const id = document.getElementById("txnId").value;
  const type = form.querySelector('input[name="txnType"]:checked').value;
  const category = document.getElementById("txnCategory").value;
  const payment_mode = document.getElementById("txnPaymentMode").value;
  const amount = parseFloat(document.getElementById("txnAmount").value) || 0;
  const customer_name = document.getElementById("txnCustomerName").value.trim();
  const description = document.getElementById("txnDescription").value.trim();

  const now = new Date();
  const dateStr = `${now.toISOString().split("T")[0]} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  const txnData = {
    type,
    category,
    payment_mode,
    amount,
    customer_name,
    description: description || category,
    date: dateStr
  };

  if (state.token) {
    if (id) {
      await updateBackendRecord("transactions", id, txnData);
    } else {
      await createBackendRecord("transactions", txnData);
    }
  } else {
    // Local storage mode
    if (id) {
      const idx = state.transactions.findIndex(t => t.id === id);
      if (idx !== -1) state.transactions[idx] = { ...state.transactions[idx], ...txnData };
    } else {
      state.transactions.unshift({ id: "local_" + Date.now(), ...txnData });
    }
    persistLocalData();
    renderAllViews();
    showToast("एंट्री सुरक्षित हो गई!", "success");
  }

  closeModal("txnModal");
}

// 2. Repair Form
async function handleRepairSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("repairId").value;
  const customer_name = document.getElementById("repairCustomerName").value.trim();
  const phone = document.getElementById("repairPhone").value.trim();
  const model = document.getElementById("repairModel").value.trim();
  const problem = document.getElementById("repairProblem").value.trim();
  const status = document.getElementById("repairStatus").value;
  const estimated_cost = parseFloat(document.getElementById("repairCost").value) || 0;
  const advance = parseFloat(document.getElementById("repairAdvance").value) || 0;
  
  // Mandatory local calculation rule
  const balance = Calculations.calcRepairBalance(estimated_cost, advance);

  const repairData = {
    customer_name,
    phone,
    model,
    problem,
    estimated_cost,
    advance,
    balance,
    status,
    received_date: new Date().toISOString().split("T")[0]
  };

  if (state.token) {
    if (id) {
      await updateBackendRecord("repairs", id, repairData);
    } else {
      await createBackendRecord("repairs", repairData);
    }
  } else {
    if (id) {
      const idx = state.repairs.findIndex(r => r.id === id);
      if (idx !== -1) state.repairs[idx] = { ...state.repairs[idx], ...repairData };
    } else {
      state.repairs.unshift({ id: "rep_" + Date.now(), ...repairData });
    }
    persistLocalData();
    renderAllViews();
    showToast("रिपेयरिंग जॉब कार्ड बन गया!", "success");
  }

  closeModal("repairModal");
}

// 3. Customer Udhar Form
async function handleCustomerSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("customerId").value;
  const name = document.getElementById("custName").value.trim();
  const phone = document.getElementById("custPhone").value.trim();
  const total_credit = parseFloat(document.getElementById("custCredit").value) || 0;
  const total_paid = parseFloat(document.getElementById("custPaid").value) || 0;
  const notes = document.getElementById("custNotes").value.trim();

  // Mandatory local calculation rule
  const balance = Calculations.calcCustomerBalance(total_credit, total_paid);

  const custData = {
    name,
    phone,
    total_credit,
    total_paid,
    balance,
    notes
  };

  if (state.token) {
    if (id) {
      await updateBackendRecord("customers", id, custData);
    } else {
      await createBackendRecord("customers", custData);
    }
  } else {
    if (id) {
      const idx = state.customers.findIndex(c => c.id === id);
      if (idx !== -1) state.customers[idx] = { ...state.customers[idx], ...custData };
    } else {
      state.customers.unshift({ id: "cust_" + Date.now(), ...custData });
    }
    persistLocalData();
    renderAllViews();
    showToast("उधार खाता अपडेट हो गया!", "success");
  }

  closeModal("customerModal");
}

function openEditCustomer(id) {
  const cust = state.customers.find(c => c.id === id);
  if (!cust) return;

  document.getElementById("customerId").value = cust.id;
  document.getElementById("custName").value = cust.name;
  document.getElementById("custPhone").value = cust.phone;
  document.getElementById("custCredit").value = cust.total_credit || 0;
  document.getElementById("custPaid").value = cust.total_paid || 0;
  document.getElementById("custNotes").value = cust.notes || "";
  document.getElementById("custBalancePreview").textContent = `₹${cust.balance || 0}`;
  document.getElementById("customerModalTitle").textContent = "खाता अपडेट करें / रकम जमा लें";

  openModal("customerModal");
}

async function toggleRepairStatus(id) {
  const repair = state.repairs.find(r => r.id === id);
  if (!repair) return;

  const cycle = {
    "Pending": "In-Progress",
    "In-Progress": "Ready",
    "Ready": "Delivered",
    "Delivered": "Pending"
  };

  const nextStatus = cycle[repair.status] || "Pending";
  const updated = { ...repair, status: nextStatus };

  if (state.token) {
    await updateBackendRecord("repairs", id, { status: nextStatus });
  } else {
    repair.status = nextStatus;
    persistLocalData();
    renderAllViews();
    showToast(`स्टेटस बदला: ${nextStatus}`, "info");
  }
}

// Delete Record Generic Handler
async function deleteRecord(collection, id) {
  if (!confirm("क्या आप इस रिकॉर्ड को हटाना चाहते हैं?")) return;

  if (state.token) {
    await deleteBackendRecord(collection, id);
  } else {
    if (collection === "transactions") state.transactions = state.transactions.filter(x => x.id !== id);
    if (collection === "repairs") state.repairs = state.repairs.filter(x => x.id !== id);
    if (collection === "customers") state.customers = state.customers.filter(x => x.id !== id);
    persistLocalData();
    renderAllViews();
    showToast("रिकॉर्ड हटा दिया गया", "info");
  }
}

// ==========================================
// BACKEND API CLIENT (Exact Schema & Endpoints)
// ==========================================

async function fetchBackendData() {
  if (!state.token) return;

  try {
    const headers = { "Authorization": `Bearer ${state.token}` };

    // 1. Fetch Transactions
    const txnRes = await fetch(`${state.apiBaseUrl}/data?collection=transactions`, { headers });
    if (txnRes.ok) {
      const json = await txnRes.json();
      if (json.success && Array.isArray(json.records)) {
        state.transactions = json.records.map(r => ({ id: r.id, ...(r.data || {}) }));
      }
    }

    // 2. Fetch Repairs
    const repRes = await fetch(`${state.apiBaseUrl}/data?collection=repairs`, { headers });
    if (repRes.ok) {
      const json = await repRes.json();
      if (json.success && Array.isArray(json.records)) {
        state.repairs = json.records.map(r => ({ id: r.id, ...(r.data || {}) }));
      }
    }

    // 3. Fetch Customers
    const custRes = await fetch(`${state.apiBaseUrl}/data?collection=customers`, { headers });
    if (custRes.ok) {
      const json = await custRes.json();
      if (json.success && Array.isArray(json.records)) {
        state.customers = json.records.map(r => ({ id: r.id, ...(r.data || {}) }));
      }
    }

    persistLocalData();
    renderAllViews();
  } catch (err) {
    console.error("Fetch data error:", err);
    showToast("क्लाउड डेटा सिंक में समस्या, लोकल डेटा दिखा रहे हैं", "warning");
    renderAllViews();
  }
}

async function createBackendRecord(collection, data) {
  try {
    const res = await fetch(`${state.apiBaseUrl}/data`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${state.token}`
      },
      body: JSON.stringify({ collection, data })
    });

    const json = await res.json();
    if (json.success && json.record) {
      const newRecord = { id: json.record.id, ...(json.record.data || {}) };
      if (collection === "transactions") state.transactions.unshift(newRecord);
      if (collection === "repairs") state.repairs.unshift(newRecord);
      if (collection === "customers") state.customers.unshift(newRecord);

      persistLocalData();
      renderAllViews();
      showToast("सफलतापूर्वक क्लाउड पर सेव हुआ!", "success");
    } else {
      showToast(json.message || json.error || "सेव नहीं हो पाया", "error");
    }
  } catch (err) {
    console.error("Create record failed:", err);
    showToast("इंटरनेट त्रुटि, कृपया पुनः प्रयास करें", "error");
  }
}

async function updateBackendRecord(collection, id, data) {
  try {
    const res = await fetch(`${state.apiBaseUrl}/data`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${state.token}`
      },
      body: JSON.stringify({ id, data })
    });

    const json = await res.json();
    if (json.success) {
      if (collection === "transactions") {
        const idx = state.transactions.findIndex(t => t.id === id);
        if (idx !== -1) state.transactions[idx] = { ...state.transactions[idx], ...data };
      }
      if (collection === "repairs") {
        const idx = state.repairs.findIndex(r => r.id === id);
        if (idx !== -1) state.repairs[idx] = { ...state.repairs[idx], ...data };
      }
      if (collection === "customers") {
        const idx = state.customers.findIndex(c => c.id === id);
        if (idx !== -1) state.customers[idx] = { ...state.customers[idx], ...data };
      }

      persistLocalData();
      renderAllViews();
      showToast("रिकॉर्ड अपडेट हो गया!", "success");
    } else {
      showToast(json.message || "अपडेट नहीं हुआ", "error");
    }
  } catch (err) {
    console.error("Update error:", err);
    showToast("अपडेट में त्रुटि", "error");
  }
}

async function deleteBackendRecord(collection, id) {
  try {
    const res = await fetch(`${state.apiBaseUrl}/data?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "Authorization": `Bearer ${state.token}` }
    });

    const json = await res.json();
    if (json.success) {
      if (collection === "transactions") state.transactions = state.transactions.filter(x => x.id !== id);
      if (collection === "repairs") state.repairs = state.repairs.filter(x => x.id !== id);
      if (collection === "customers") state.customers = state.customers.filter(x => x.id !== id);

      persistLocalData();
      renderAllViews();
      showToast("रिकॉर्ड हटा दिया गया", "info");
    }
  } catch (err) {
    console.error("Delete error:", err);
    showToast("हटाने में त्रुटि", "error");
  }
}

// ==========================================
// AUTHENTICATION & OTP PASSWORD RESET
// ==========================================

function setAuthMode(mode) {
  state.authMode = mode;
  const loginBtn = document.getElementById("switchLoginTab");
  const regBtn = document.getElementById("switchRegisterTab");
  const submitBtn = document.getElementById("authSubmitBtn");
  const title = document.getElementById("authModalTitle");
  const forgotArea = document.getElementById("forgotPassArea");

  if (mode === "login") {
    loginBtn.className = "flex-1 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold";
    regBtn.className = "flex-1 py-1.5 rounded-lg text-slate-400 hover:text-white";
    submitBtn.textContent = "लॉगिन करें";
    title.textContent = "दुकानदार लॉगिन (Cloud Sync)";
    forgotArea.classList.remove("hidden");
  } else {
    regBtn.className = "flex-1 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold";
    loginBtn.className = "flex-1 py-1.5 rounded-lg text-slate-400 hover:text-white";
    submitBtn.textContent = "नया खाता बनाएं";
    title.textContent = "नया खाता बनाएं (Register)";
    forgotArea.classList.add("hidden");
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;

  if (!email || !password) {
    showToast("ईमेल और पासवर्ड भरें", "error");
    return;
  }

  const submitBtn = document.getElementById("authSubmitBtn");
  submitBtn.disabled = true;
  submitBtn.textContent = "प्रतीक्षा करें...";

  try {
    if (state.authMode === "register") {
      // Step 1: POST /register
      const regRes = await fetch(`${state.apiBaseUrl}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          app_id: state.appId,
          email,
          password
        })
      });

      const regJson = await regRes.json();
      if (!regRes.ok || regJson.success === false) {
        throw new Error(regJson.message || regJson.error || "पंजीकरण विफल रहा");
      }

      showToast("खाता बन गया! लॉगिन हो रहा है...", "success");

      // Auto login rule: Step 2: POST /login to obtain token
      const loginRes = await fetch(`${state.apiBaseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          app_id: state.appId,
          email,
          password
        })
      });

      const loginJson = await loginRes.json();
      if (loginRes.ok && (loginJson.token || (loginJson.record && loginJson.record.token))) {
        const token = loginJson.token || loginJson.record.token;
        saveAuthSession(token, email);
        closeModal("authModal");
        await fetchBackendData();
      } else {
        showToast("लॉगिन स्क्रीन से दोबारा पासवर्ड डालें", "info");
        setAuthMode("login");
      }
    } else {
      // POST /login
      const res = await fetch(`${state.apiBaseUrl}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          app_id: state.appId,
          email,
          password
        })
      });

      const json = await res.json();
      if (res.ok && (json.token || (json.record && json.record.token))) {
        const token = json.token || json.record.token;
        saveAuthSession(token, email);
        closeModal("authModal");
        showToast("सफलतापूर्वक लॉगिन हो गए!", "success");
        await fetchBackendData();
      } else {
        throw new Error(json.message || json.error || "लॉगिन असफल रहा");
      }
    }
  } catch (err) {
    showToast(err.message || "नेटवर्क त्रुटि", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = state.authMode === "login" ? "लॉगिन करें" : "नया खाता बनाएं";
  }
}

function saveAuthSession(token, email) {
  state.token = token;
  state.userEmail = email;
  localStorage.setItem("mobileshop_token", token);
  localStorage.setItem("mobileshop_user", email);
  updateAuthUI();
}

function handleLogout() {
  if (state.token) {
    // Optional POST /logout
    fetch(`${state.apiBaseUrl}/logout`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${state.token}` }
    }).catch(() => {});
  }
  state.token = null;
  state.userEmail = null;
  localStorage.removeItem("mobileshop_token");
  localStorage.removeItem("mobileshop_user");
  updateAuthUI();
  showToast("लॉगआउट हो गए", "info");
}

function updateAuthUI() {
  const btnText = document.getElementById("authBtnText");
  if (state.token && state.userEmail) {
    btnText.textContent = state.userEmail.split("@")[0] + " (Online)";
  } else {
    btnText.textContent = "Login / Sync";
  }
}

// Password Reset OTP via Gmail
async function handleRequestOtp() {
  const email = document.getElementById("authEmail").value.trim();
  if (!email) {
    showToast("कृपया पहले ऊपर ईमेल दर्ज करें", "error");
    return;
  }

  const btn = document.getElementById("requestOtpBtn");
  btn.disabled = true;
  btn.textContent = "OTP भेजा जा रहा है...";

  try {
    const res = await fetch(`${state.apiBaseUrl}/request-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: state.appId,
        email: email
      })
    });

    const json = await res.json();
    if (res.ok && json.success !== false) {
      showToast("OTP आपके Gmail पर भेजा गया!", "success");
      document.getElementById("otpInputArea").classList.remove("hidden");
    } else {
      showToast(json.message || json.error || "OTP नहीं भेजा जा सका", "error");
    }
  } catch (err) {
    showToast("OTP भेजने में त्रुटि", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "ईमेल पर OTP भेजें";
  }
}

async function handleResetPassword() {
  const email = document.getElementById("authEmail").value.trim();
  const otp = document.getElementById("resetOtpValue").value.trim();
  const new_password = document.getElementById("resetNewPassValue").value;

  if (!email || !otp || !new_password) {
    showToast("सभी फ़ील्ड्स (Email, OTP, New Password) भरें", "error");
    return;
  }

  const btn = document.getElementById("submitResetPassBtn");
  btn.disabled = true;
  btn.textContent = "पासवर्ड बदला जा रहा है...";

  try {
    const res = await fetch(`${state.apiBaseUrl}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: state.appId,
        email,
        otp,
        new_password
      })
    });

    const json = await res.json();
    if (res.ok && json.success !== false) {
      showToast("पासवर्ड सफलतापूर्वक बदल गया! अब लॉगिन करें", "success");
      document.getElementById("forgotPasswordSection").classList.add("hidden");
      setAuthMode("login");
    } else {
      showToast(json.message || json.error || "पासवर्ड रीसेट नहीं हुआ", "error");
    }
  } catch (err) {
    showToast("रीसेट में त्रुटि", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "पासवर्ड बदलें";
  }
}

// ==========================================
// RECEIPT GENERATOR & WHATSAPP SHARING
// ==========================================

function openReceiptModalForTxn(id) {
  const txn = state.transactions.find(t => t.id === id);
  if (!txn) return;

  document.getElementById("receiptId").textContent = `#${txn.id.slice(-6).toUpperCase()}`;
  document.getElementById("receiptDate").textContent = `तारीख: ${txn.date || new Date().toLocaleDateString()}`;
  document.getElementById("receiptCustomer").textContent = txn.customer_name || "नकद ग्राहक (Cash Sale)";
  document.getElementById("receiptItem").textContent = `${txn.category}: ${txn.description}`;
  document.getElementById("receiptMode").textContent = txn.payment_mode;
  document.getElementById("receiptAmount").textContent = `₹${Number(txn.amount).toLocaleString('en-IN')}`;

  // WhatsApp Button
  document.getElementById("shareReceiptWhatsAppBtn").onclick = () => {
    const text = encodeURIComponent(
      `*मोबाइल दुकान बिल/रसीद*\nरसीद संख्या: #${txn.id.slice(-6)}\nसामान: ${txn.description}\nरकम: ₹${txn.amount}\nपेमेंट मोड: ${txn.payment_mode.toUpperCase()}\nधन्यवाद!`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank");
  };

  openModal("receiptModal");
}

function shareRepairWhatsApp(id) {
  const r = state.repairs.find(x => x.id === id);
  if (!r) return;

  const phone = (r.phone || "").replace(/\D/g, "");
  const msg = encodeURIComponent(
    `नमस्ते ${r.customer_name} जी,\nआपके मोबाइल (${r.model}) का रिपेयरिंग स्टेटस: *${r.status}* है।\nकुल चार्ज: ₹${r.estimated_cost}\nएडवांस: ₹${r.advance}\nबाकी बैलेंस: ₹${r.balance}\n- मोबाइल केयर टेलीकॉम`
  );

  const url = phone ? `https://api.whatsapp.com/send?phone=91${phone}&text=${msg}` : `https://api.whatsapp.com/send?text=${msg}`;
  window.open(url, "_blank");
}

function shareUdharWhatsApp(id) {
  const c = state.customers.find(x => x.id === id);
  if (!c) return;

  const phone = (c.phone || "").replace(/\D/g, "");
  const msg = encodeURIComponent(
    `आदरणीय ${c.name} जी,\nआपकी मोबाइल दुकान पर कुल बाकी उधार राशि: *₹${c.balance}* है।\nकृपया समय पर भुगतान करने की कृपा करें।\nधन्यवाद - मोबाइल शॉप`
  );

  const url = phone ? `https://api.whatsapp.com/send?phone=91${phone}&text=${msg}` : `https://api.whatsapp.com/send?text=${msg}`;
  window.open(url, "_blank");
}

// Toast notification helper
function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  const toast = document.createElement("div");
  const bg = type === "success" ? "bg-emerald-600" : type === "error" ? "bg-rose-600" : type === "warning" ? "bg-amber-600" : "bg-slate-800 border border-slate-700";
  
  toast.className = `${bg} text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 transform transition-all duration-300 pointer-events-auto`;
  toast.innerHTML = `<i class="fa-solid fa-circle-info"></i><span>${message}</span>`;
  
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}