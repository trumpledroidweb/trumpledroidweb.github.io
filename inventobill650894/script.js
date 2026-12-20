/**
 * InventoBill - Cloud Inventory & Billing Platform
 * Pure ES6+ Implementation with secure Bearer authentication,
 * deterministic offline business logic, and real cloud backend persistence.
 */

// Application State
const STATE = {
  app_id: "inventobill",
  api_base_url: "https://trumpledroid-api.cloudbeta28624.workers.dev",
  token: localStorage.getItem("inventobill_token") || null,
  user: JSON.parse(localStorage.getItem("inventobill_user") || "null"),
  activeTab: "dashboard",
  data: {
    products: [],
    customers: [],
    suppliers: [],
    sales: [],
    purchases: []
  },
  saleFormItems: [],
  purchFormItems: []
};

// ================= INITIALIZATION =================
document.addEventListener("DOMContentLoaded", async () => {
  // Load configuration from app-meta.json and api_schema.json
  try {
    const metaRes = await fetch("app-meta.json");
    if (metaRes.ok) {
      const meta = await metaRes.json();
      if (meta.app_id) STATE.app_id = meta.app_id;
    }
  } catch (e) {
    console.warn("Could not read app-meta.json, fallback to default app_id:", STATE.app_id);
  }

  try {
    const schemaRes = await fetch("api_schema.json");
    if (schemaRes.ok) {
      const schema = await schemaRes.json();
      if (schema.api_base_url) STATE.api_base_url = schema.api_base_url;
    }
  } catch (e) {
    console.warn("Could not read api_schema.json, fallback to default API URL");
  }

  setupEventListeners();
  checkAuthSession();
});

// ================= API CLIENT =================
const API = {
  async register(email, password) {
    const res = await fetch(`${STATE.api_base_url}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: STATE.app_id, email, password })
    });
    return res.json();
  },

  async login(email, password) {
    const res = await fetch(`${STATE.api_base_url}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: STATE.app_id, email, password })
    });
    return res.json();
  },

  async logout() {
    if (!STATE.token) return;
    try {
      await fetch(`${STATE.api_base_url}/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${STATE.token}`
        }
      });
    } catch (e) {
      console.warn("Logout request failed:", e);
    }
  },

  async requestOtp(email) {
    const res = await fetch(`${STATE.api_base_url}/request-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: STATE.app_id, email })
    });
    return res.json();
  },

  async resetPassword(email, otp, new_password) {
    const res = await fetch(`${STATE.api_base_url}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: STATE.app_id, email, otp, new_password })
    });
    return res.json();
  },

  // Generic Data CRUD
  async createRecord(collection, data) {
    const res = await fetch(`${STATE.api_base_url}/data`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${STATE.token}`
      },
      body: JSON.stringify({ collection, data })
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error || result.message || "Failed to create record");
    }
    return result.record; // { id, data, ... }
  },

  async readRecords(collection) {
    const res = await fetch(`${STATE.api_base_url}/data?collection=${encodeURIComponent(collection)}`, {
      headers: {
        Authorization: `Bearer ${STATE.token}`
      }
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error || result.message || "Failed to fetch records");
    }
    return result.records || [];
  },

  async updateRecord(id, data) {
    const res = await fetch(`${STATE.api_base_url}/data`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${STATE.token}`
      },
      body: JSON.stringify({ id, data })
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error || result.message || "Failed to update record");
    }
    return result;
  },

  async deleteRecord(id) {
    const res = await fetch(`${STATE.api_base_url}/data?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${STATE.token}`
      }
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error || result.message || "Failed to delete record");
    }
    return result;
  }
};

// ================= TOAST NOTIFICATION =================
function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  const bgColors = {
    success: "bg-emerald-600 text-white",
    error: "bg-red-600 text-white",
    info: "bg-slate-900 text-white",
    warning: "bg-amber-600 text-white"
  };

  toast.className = `px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold flex items-center gap-2 pointer-events-auto toast-animate ${bgColors[type] || bgColors.info}`;
  toast.innerHTML = `<span>${escapeHtml(message)}</span>`;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transition = "opacity 0.3s";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function escapeHtml(str) {
  if (typeof str !== "string") return str;
  return str.replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[m]));
}

// ================= AUTHENTICATION LOGIC =================
function checkAuthSession() {
  if (STATE.token && STATE.user) {
    showApp();
    loadAllCloudData();
  } else {
    showAuth();
  }
}

function showAuth() {
  document.getElementById("authView").classList.remove("hidden");
  document.getElementById("mainAppView").classList.add("hidden");
}

function showApp() {
  document.getElementById("authView").classList.add("hidden");
  document.getElementById("mainAppView").classList.remove("hidden");
  if (STATE.user && STATE.user.email) {
    document.getElementById("userDisplayEmail").textContent = STATE.user.email;
    document.getElementById("printCompEmail").textContent = STATE.user.email;
  }
}

// ================= EVENT LISTENERS =================
function setupEventListeners() {
  // Auth Tabs
  const tabLoginBtn = document.getElementById("tabLoginBtn");
  const tabRegisterBtn = document.getElementById("tabRegisterBtn");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");

  tabLoginBtn.addEventListener("click", () => {
    tabLoginBtn.className = "flex-1 pb-3 text-sm font-semibold border-b-2 border-blue-600 text-blue-600 transition";
    tabRegisterBtn.className = "flex-1 pb-3 text-sm font-medium border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition";
    loginForm.classList.remove("hidden");
    registerForm.classList.add("hidden");
  });

  tabRegisterBtn.addEventListener("click", () => {
    tabRegisterBtn.className = "flex-1 pb-3 text-sm font-semibold border-b-2 border-blue-600 text-blue-600 transition";
    tabLoginBtn.className = "flex-1 pb-3 text-sm font-medium border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition";
    registerForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
  });

  // Login submission
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const submitBtn = document.getElementById("loginSubmitBtn");

    submitBtn.disabled = true;
    submitBtn.innerHTML = "Authenticating...";

    try {
      const res = await API.login(email, password);
      if (res.success && res.token) {
        STATE.token = res.token;
        STATE.user = res.user || { email };
        localStorage.setItem("inventobill_token", STATE.token);
        localStorage.setItem("inventobill_user", JSON.stringify(STATE.user));
        showToast("Logged in successfully!", "success");
        showApp();
        await loadAllCloudData();
      } else {
        showToast(res.error || res.message || "Invalid credentials", "error");
      }
    } catch (err) {
      showToast(err.message || "Network error logging in", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = "<span>Sign In to Dashboard</span>";
    }
  });

  // Register submission
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const businessName = document.getElementById("regBusinessName").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;
    const submitBtn = document.getElementById("registerSubmitBtn");

    submitBtn.disabled = true;
    submitBtn.innerHTML = "Registering business...";

    try {
      const regRes = await API.register(email, password);
      if (regRes.success) {
        showToast("Account created! Logging in automatically...", "info");
        // Automatic login to retrieve Bearer token
        const loginRes = await API.login(email, password);
        if (loginRes.success && loginRes.token) {
          STATE.token = loginRes.token;
          STATE.user = loginRes.user || { email, businessName };
          localStorage.setItem("inventobill_token", STATE.token);
          localStorage.setItem("inventobill_user", JSON.stringify(STATE.user));
          showToast("Welcome to InventoBill!", "success");
          showApp();
          await loadAllCloudData();
        } else {
          showToast("Registered successfully. Please log in.", "success");
          tabLoginBtn.click();
        }
      } else {
        showToast(regRes.error || regRes.message || "Registration failed", "error");
      }
    } catch (err) {
      showToast(err.message || "Network error registering", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = "<span>Register & Initialize Cloud</span>";
    }
  });

  // Logout
  document.getElementById("logoutBtn").addEventListener("click", async () => {
    await API.logout();
    STATE.token = null;
    STATE.user = null;
    localStorage.removeItem("inventobill_token");
    localStorage.removeItem("inventobill_user");
    showToast("Logged out successfully.", "info");
    showAuth();
  });

  // Forgot password modal
  document.getElementById("openForgotModalBtn").addEventListener("click", () => {
    document.getElementById("forgotModal").classList.remove("hidden");
    document.getElementById("otpStep1").classList.remove("hidden");
    document.getElementById("otpStep2").classList.add("hidden");
  });
  document.getElementById("closeForgotModalBtn").addEventListener("click", () => {
    document.getElementById("forgotModal").classList.add("hidden");
  });

  document.getElementById("requestOtpBtn").addEventListener("click", async () => {
    const email = document.getElementById("forgotEmail").value.trim();
    if (!email) return showToast("Enter your email address", "warning");

    const btn = document.getElementById("requestOtpBtn");
    btn.disabled = true;
    btn.textContent = "Requesting OTP...";
    try {
      const res = await API.requestOtp(email);
      if (res.success) {
        showToast("Passcode sent to email!", "success");
        document.getElementById("otpStep1").classList.add("hidden");
        document.getElementById("otpStep2").classList.remove("hidden");
      } else {
        showToast(res.error || res.message || "Failed to send OTP", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Send Reset Passcode";
    }
  });

  document.getElementById("submitResetPassBtn").addEventListener("click", async () => {
    const email = document.getElementById("forgotEmail").value.trim();
    const otp = document.getElementById("resetOtp").value.trim();
    const new_password = document.getElementById("resetNewPass").value;

    if (!otp || !new_password) return showToast("Please fill all fields", "warning");

    const btn = document.getElementById("submitResetPassBtn");
    btn.disabled = true;
    btn.textContent = "Updating Password...";
    try {
      const res = await API.resetPassword(email, otp, new_password);
      if (res.success) {
        showToast("Password updated! Logging in...", "success");
        document.getElementById("forgotModal").classList.add("hidden");
        // Login with new credentials
        const loginRes = await API.login(email, new_password);
        if (loginRes.success && loginRes.token) {
          STATE.token = loginRes.token;
          STATE.user = loginRes.user || { email };
          localStorage.setItem("inventobill_token", STATE.token);
          localStorage.setItem("inventobill_user", JSON.stringify(STATE.user));
          showApp();
          await loadAllCloudData();
        }
      } else {
        showToast(res.error || res.message || "Failed to reset password", "error");
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Update Password & Login";
    }
  });

  // Navigation Buttons
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      switchTab(tab);
    });
  });

  document.getElementById("cloudSyncBtn").addEventListener("click", async () => {
    const icon = document.getElementById("syncIcon");
    icon.classList.add("animate-spin");
    await loadAllCloudData();
    icon.classList.remove("animate-spin");
    showToast("Cloud synchronized!", "success");
  });

  document.getElementById("quickSaleBtn").addEventListener("click", () => {
    openSaleInvoiceModal();
  });

  // Product Filter & Search
  document.getElementById("productSearchInput").addEventListener("input", renderProductsTable);
  document.getElementById("productCategoryFilter").addEventListener("change", renderProductsTable);
  document.getElementById("salesSearchInput").addEventListener("input", renderSalesTable);
  document.getElementById("reportPeriodSelect").addEventListener("change", renderReports);

  // Form Submissions
  setupProductForm();
  setupCustomerForm();
  setupSupplierForm();
  setupSaleInvoiceForm();
  setupPurchaseForm();
}

// ================= TAB NAVIGATION =================
function switchTab(tabId) {
  STATE.activeTab = tabId;
  const sections = {
    dashboard: "viewDashboard",
    sales: "viewSales",
    purchases: "viewPurchases",
    products: "viewProducts",
    customers: "viewCustomers",
    suppliers: "viewSuppliers",
    reports: "viewReports"
  };

  const titles = {
    dashboard: "Business Dashboard",
    sales: "Sales & Billing",
    purchases: "Purchases & Inward",
    products: "Inventory Catalog",
    customers: "Customers Ledger",
    suppliers: "Suppliers Ledger",
    reports: "Financial Reports"
  };

  Object.entries(sections).forEach(([key, sectionId]) => {
    const el = document.getElementById(sectionId);
    if (el) {
      if (key === tabId) el.classList.remove("hidden");
      else el.classList.add("hidden");
    }
  });

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    if (btn.dataset.tab === tabId) {
      btn.className = "nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition text-white bg-blue-600/30 border border-blue-500/30";
    } else {
      btn.className = "nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition hover:bg-slate-800 hover:text-white text-slate-300";
    }
  });

  document.getElementById("currentSectionTitle").textContent = titles[tabId] || "InventoBill";

  // Re-render relevant view
  if (tabId === "dashboard") renderDashboard();
  if (tabId === "products") renderProductsTable();
  if (tabId === "customers") renderCustomersTable();
  if (tabId === "suppliers") renderSuppliersTable();
  if (tabId === "sales") renderSalesTable();
  if (tabId === "purchases") renderPurchasesTable();
  if (tabId === "reports") renderReports();
}

// ================= CLOUD DATA SYNC =================
async function loadAllCloudData() {
  if (!STATE.token) return;
  try {
    const [products, customers, suppliers, sales, purchases] = await Promise.all([
      API.readRecords("products"),
      API.readRecords("customers"),
      API.readRecords("suppliers"),
      API.readRecords("sales"),
      API.readRecords("purchases")
    ]);

    STATE.data.products = products.map((r) => ({ id: r.id, ...r.data }));
    STATE.data.customers = customers.map((r) => ({ id: r.id, ...r.data }));
    STATE.data.suppliers = suppliers.map((r) => ({ id: r.id, ...r.data }));
    STATE.data.sales = sales.map((r) => ({ id: r.id, ...r.data }));
    STATE.data.purchases = purchases.map((r) => ({ id: r.id, ...r.data }));

    updateCategoryOptions();
    renderDashboard();
    renderProductsTable();
    renderCustomersTable();
    renderSuppliersTable();
    renderSalesTable();
    renderPurchasesTable();
    renderReports();
  } catch (err) {
    showToast("Cloud sync: " + err.message, "error");
  }
}

// ================= DETERMINISTIC CALCULATIONS & DASHBOARD =================
function renderDashboard() {
  // 1. Sales Totals
  const totalSales = STATE.data.sales.reduce((sum, s) => sum + (Number(s.grand_total) || 0), 0);
  const totalSalesPaid = STATE.data.sales.reduce((sum, s) => sum + (Number(s.paid_amount) || 0), 0);
  const totalReceivables = STATE.data.sales.reduce((sum, s) => sum + (Number(s.balance_amount) || 0), 0);

  // 2. Purchases Totals
  const totalPurchases = STATE.data.purchases.reduce((sum, p) => sum + (Number(p.grand_total) || 0), 0);
  const totalPayables = STATE.data.purchases.reduce((sum, p) => sum + (Number(p.balance_amount) || 0), 0);

  // 3. Stock counts and Low Stock
  const lowStockItems = STATE.data.products.filter((p) => Number(p.stock) <= Number(p.min_stock || 5));

  // Update DOM
  document.getElementById("dashTotalSales").textContent = `$${totalSales.toFixed(2)}`;
  document.getElementById("dashSalesCount").textContent = STATE.data.sales.length;
  document.getElementById("dashTotalPurchases").textContent = `$${totalPurchases.toFixed(2)}`;
  document.getElementById("dashPurchasesCount").textContent = STATE.data.purchases.length;
  document.getElementById("dashReceivables").textContent = `$${totalReceivables.toFixed(2)}`;
  document.getElementById("dashPayables").textContent = `$${totalPayables.toFixed(2)}`;

  document.getElementById("dashProductCount").textContent = STATE.data.products.length;
  document.getElementById("dashCustomerCount").textContent = STATE.data.customers.length;
  document.getElementById("dashSupplierCount").textContent = STATE.data.suppliers.length;
  document.getElementById("dashLowStockCount").textContent = lowStockItems.length;

  // Banner
  const alertBanner = document.getElementById("lowStockAlertBanner");
  if (lowStockItems.length > 0) {
    alertBanner.classList.remove("hidden");
    const names = lowStockItems.map((p) => `${p.name} (${p.stock} left)`).slice(0, 4).join(", ");
    document.getElementById("lowStockItemsNames").textContent = names + (lowStockItems.length > 4 ? ` and ${lowStockItems.length - 4} more.` : ".");
  } else {
    alertBanner.classList.add("hidden");
  }

  // Recent Sales Table
  const salesTbody = document.getElementById("dashRecentSalesTbody");
  const recentSales = [...STATE.data.sales].reverse().slice(0, 5);
  if (recentSales.length === 0) {
    salesTbody.innerHTML = `<tr><td colspan="4" class="py-4 text-center text-slate-400">No sales transactions recorded yet.</td></tr>`;
  } else {
    salesTbody.innerHTML = recentSales.map((s) => {
      const balance = Number(s.balance_amount) || 0;
      const statusBadge = balance <= 0
        ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">Paid</span>`
        : `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">Due $${balance.toFixed(2)}</span>`;
      return `
        <tr class="table-row-hover">
          <td class="py-2 px-3 font-mono font-semibold text-blue-600">${escapeHtml(s.invoice_no)}</td>
          <td class="py-2 px-3">${escapeHtml(s.customer_name || "Walk-in")}</td>
          <td class="py-2 px-3 text-right font-bold">$${Number(s.grand_total || 0).toFixed(2)}</td>
          <td class="py-2 px-3 text-center">${statusBadge}</td>
        </tr>
      `;
    }).join("");
  }

  // Recent Purchases Table
  const purchTbody = document.getElementById("dashRecentPurchasesTbody");
  const recentPurchases = [...STATE.data.purchases].reverse().slice(0, 5);
  if (recentPurchases.length === 0) {
    purchTbody.innerHTML = `<tr><td colspan="4" class="py-4 text-center text-slate-400">No purchase transactions recorded yet.</td></tr>`;
  } else {
    purchTbody.innerHTML = recentPurchases.map((p) => {
      const balance = Number(p.balance_amount) || 0;
      const statusBadge = balance <= 0
        ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">Cleared</span>`
        : `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">Due $${balance.toFixed(2)}</span>`;
      return `
        <tr class="table-row-hover">
          <td class="py-2 px-3 font-mono font-semibold text-purple-600">${escapeHtml(p.purchase_no)}</td>
          <td class="py-2 px-3">${escapeHtml(p.supplier_name || "Supplier")}</td>
          <td class="py-2 px-3 text-right font-bold">$${Number(p.grand_total || 0).toFixed(2)}</td>
          <td class="py-2 px-3 text-center">${statusBadge}</td>
        </tr>
      `;
    }).join("");
  }
}

// ================= PRODUCT MANAGEMENT =================
function updateCategoryOptions() {
  const select = document.getElementById("productCategoryFilter");
  if (!select) return;
  const currentVal = select.value;
  const cats = Array.from(new Set(STATE.data.products.map((p) => p.category).filter(Boolean))).sort();
  select.innerHTML = '<option value="">All Categories</option>' + cats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  select.value = currentVal;
}

function renderProductsTable() {
  const query = (document.getElementById("productSearchInput").value || "").toLowerCase().trim();
  const cat = document.getElementById("productCategoryFilter").value;

  const filtered = STATE.data.products.filter((p) => {
    const matchesSearch = (p.name || "").toLowerCase().includes(query) || (p.sku || "").toLowerCase().includes(query);
    const matchesCat = !cat || p.category === cat;
    return matchesSearch && matchesCat;
  });

  document.getElementById("productFilteredCount").textContent = filtered.length;
  const tbody = document.getElementById("productsTableBody");

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-8 text-center text-slate-400">No products matching your query. Click "Add New Product" to stock items.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((p) => {
    const stock = Number(p.stock) || 0;
    const minStock = Number(p.min_stock) || 5;
    const isLow = stock <= minStock;
    const statusBadge = isLow
      ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700">Low (${stock})</span>`
      : `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">In Stock</span>`;

    return `
      <tr class="table-row-hover">
        <td class="py-3 px-4 font-semibold text-slate-900">${escapeHtml(p.name)}</td>
        <td class="py-3 px-4 font-mono text-slate-500">${escapeHtml(p.sku)}</td>
        <td class="py-3 px-4"><span class="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[11px]">${escapeHtml(p.category)}</span></td>
        <td class="py-3 px-4 text-right font-medium text-slate-600">$${Number(p.purchase_price || 0).toFixed(2)}</td>
        <td class="py-3 px-4 text-right font-bold text-slate-900">$${Number(p.selling_price || 0).toFixed(2)}</td>
        <td class="py-3 px-4 text-center font-bold ${isLow ? 'text-red-600' : 'text-slate-800'}">${stock}</td>
        <td class="py-3 px-4 text-center">${statusBadge}</td>
        <td class="py-3 px-4 text-center">
          <div class="flex items-center justify-center gap-2">
            <button onclick="editProduct('${p.id}')" class="text-blue-600 hover:text-blue-800 text-xs font-semibold">Edit</button>
            <span class="text-slate-300">|</span>
            <button onclick="deleteProduct('${p.id}')" class="text-red-600 hover:text-red-800 text-xs font-semibold">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function setupProductForm() {
  document.getElementById("openAddProductModalBtn").addEventListener("click", () => {
    document.getElementById("prodEditId").value = "";
    document.getElementById("productModalTitle").textContent = "Add Product to Inventory";
    document.getElementById("productForm").reset();
    document.getElementById("productModal").classList.remove("hidden");
  });

  document.getElementById("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("prodEditId").value;
    const name = document.getElementById("prodName").value.trim();
    const sku = document.getElementById("prodSku").value.trim().toUpperCase();
    const category = document.getElementById("prodCategory").value.trim();
    const purchase_price = parseFloat(document.getElementById("prodCostPrice").value) || 0;
    const selling_price = parseFloat(document.getElementById("prodSellPrice").value) || 0;
    const stock = parseInt(document.getElementById("prodStock").value, 10) || 0;
    const min_stock = parseInt(document.getElementById("prodMinStock").value, 10) || 5;

    const payload = { name, sku, category, purchase_price, selling_price, stock, min_stock };
    const btn = document.getElementById("saveProductBtn");
    btn.disabled = true;
    btn.textContent = "Saving...";

    try {
      if (id) {
        await API.updateRecord(id, payload);
        const idx = STATE.data.products.findIndex((p) => p.id === id);
        if (idx !== -1) STATE.data.products[idx] = { id, ...payload };
        showToast("Product updated successfully", "success");
      } else {
        const created = await API.createRecord("products", payload);
        STATE.data.products.push({ id: created.id, ...created.data });
        showToast("Product added to inventory", "success");
      }
      closeProductModal();
      updateCategoryOptions();
      renderProductsTable();
      renderDashboard();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Save Product";
    }
  });
}

function closeProductModal() {
  document.getElementById("productModal").classList.add("hidden");
}

function editProduct(id) {
  const prod = STATE.data.products.find((p) => p.id === id);
  if (!prod) return;
  document.getElementById("prodEditId").value = prod.id;
  document.getElementById("productModalTitle").textContent = "Edit Product Details";
  document.getElementById("prodName").value = prod.name;
  document.getElementById("prodSku").value = prod.sku;
  document.getElementById("prodCategory").value = prod.category;
  document.getElementById("prodCostPrice").value = prod.purchase_price;
  document.getElementById("prodSellPrice").value = prod.selling_price;
  document.getElementById("prodStock").value = prod.stock;
  document.getElementById("prodMinStock").value = prod.min_stock || 5;
  document.getElementById("productModal").classList.remove("hidden");
}

async function deleteProduct(id) {
  if (!confirm("Are you sure you want to delete this product?")) return;
  try {
    await API.deleteRecord(id);
    STATE.data.products = STATE.data.products.filter((p) => p.id !== id);
    showToast("Product deleted", "info");
    updateCategoryOptions();
    renderProductsTable();
    renderDashboard();
  } catch (err) {
    showToast("Delete failed: " + err.message, "error");
  }
}

// ================= CUSTOMER MANAGEMENT =================
function renderCustomersTable() {
  const tbody = document.getElementById("customersTableBody");
  if (STATE.data.customers.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400">No customers registered yet. Click "Add Customer" to start ledger.</td></tr>`;
    return;
  }

  tbody.innerHTML = STATE.data.customers.map((c) => {
    // Deterministic calculation of total purchases and pending balance from sales
    const custSales = STATE.data.sales.filter((s) => s.customer_id === c.id);
    const invoiceCount = custSales.length;
    const totalSpent = custSales.reduce((acc, s) => acc + (Number(s.grand_total) || 0), 0);
    const balanceDue = custSales.reduce((acc, s) => acc + (Number(s.balance_amount) || 0), 0);

    return `
      <tr class="table-row-hover">
        <td class="py-3 px-4 font-semibold text-slate-900">${escapeHtml(c.name)}</td>
        <td class="py-3 px-4 text-slate-600">${escapeHtml(c.phone)}<div class="text-[11px] text-slate-400">${escapeHtml(c.email || "")}</div></td>
        <td class="py-3 px-4 text-slate-500 max-w-xs truncate">${escapeHtml(c.address || "N/A")}</td>
        <td class="py-3 px-4 text-right font-medium">${invoiceCount}</td>
        <td class="py-3 px-4 text-right font-bold text-slate-900">$${totalSpent.toFixed(2)}</td>
        <td class="py-3 px-4 text-right font-bold ${balanceDue > 0 ? 'text-amber-600' : 'text-emerald-600'}">$${balanceDue.toFixed(2)}</td>
        <td class="py-3 px-4 text-center">
          <div class="flex items-center justify-center gap-2">
            <button onclick="editCustomer('${c.id}')" class="text-cyan-600 hover:text-cyan-800 text-xs font-semibold">Edit</button>
            <span class="text-slate-300">|</span>
            <button onclick="deleteCustomer('${c.id}')" class="text-red-600 hover:text-red-800 text-xs font-semibold">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function setupCustomerForm() {
  document.getElementById("openAddCustomerModalBtn").addEventListener("click", () => {
    document.getElementById("custEditId").value = "";
    document.getElementById("customerModalTitle").textContent = "Register Customer";
    document.getElementById("customerForm").reset();
    document.getElementById("customerModal").classList.remove("hidden");
  });

  document.getElementById("customerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("custEditId").value;
    const name = document.getElementById("custName").value.trim();
    const phone = document.getElementById("custPhone").value.trim();
    const email = document.getElementById("custEmail").value.trim();
    const address = document.getElementById("custAddress").value.trim();

    const payload = { name, phone, email, address };
    const btn = document.getElementById("saveCustomerBtn");
    btn.disabled = true;
    btn.textContent = "Saving...";

    try {
      if (id) {
        await API.updateRecord(id, payload);
        const idx = STATE.data.customers.findIndex((c) => c.id === id);
        if (idx !== -1) STATE.data.customers[idx] = { id, ...payload };
        showToast("Customer updated", "success");
      } else {
        const created = await API.createRecord("customers", payload);
        STATE.data.customers.push({ id: created.id, ...created.data });
        showToast("Customer registered", "success");
      }
      closeCustomerModal();
      renderCustomersTable();
      renderDashboard();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Save Customer";
    }
  });
}

function closeCustomerModal() {
  document.getElementById("customerModal").classList.add("hidden");
}

function editCustomer(id) {
  const cust = STATE.data.customers.find((c) => c.id === id);
  if (!cust) return;
  document.getElementById("custEditId").value = cust.id;
  document.getElementById("customerModalTitle").textContent = "Edit Customer";
  document.getElementById("custName").value = cust.name;
  document.getElementById("custPhone").value = cust.phone;
  document.getElementById("custEmail").value = cust.email || "";
  document.getElementById("custAddress").value = cust.address || "";
  document.getElementById("customerModal").classList.remove("hidden");
}

async function deleteCustomer(id) {
  if (!confirm("Are you sure you want to delete this customer record?")) return;
  try {
    await API.deleteRecord(id);
    STATE.data.customers = STATE.data.customers.filter((c) => c.id !== id);
    showToast("Customer deleted", "info");
    renderCustomersTable();
    renderDashboard();
  } catch (err) {
    showToast("Delete failed: " + err.message, "error");
  }
}

// ================= SUPPLIER MANAGEMENT =================
function renderSuppliersTable() {
  const tbody = document.getElementById("suppliersTableBody");
  if (STATE.data.suppliers.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400">No trade suppliers registered yet. Click "Add Supplier" to record vendors.</td></tr>`;
    return;
  }

  tbody.innerHTML = STATE.data.suppliers.map((s) => {
    // Deterministic calculation of total purchases and pending balance from purchases
    const suppPurchases = STATE.data.purchases.filter((p) => p.supplier_id === s.id);
    const poCount = suppPurchases.length;
    const totalPurchased = suppPurchases.reduce((acc, p) => acc + (Number(p.grand_total) || 0), 0);
    const balanceDue = suppPurchases.reduce((acc, p) => acc + (Number(p.balance_amount) || 0), 0);

    return `
      <tr class="table-row-hover">
        <td class="py-3 px-4 font-semibold text-slate-900">${escapeHtml(s.name)}</td>
        <td class="py-3 px-4 text-slate-600">${escapeHtml(s.phone)}<div class="text-[11px] text-slate-400">${escapeHtml(s.email || "")}</div></td>
        <td class="py-3 px-4 text-slate-500 max-w-xs truncate">${escapeHtml(s.address || "N/A")}</td>
        <td class="py-3 px-4 text-right font-medium">${poCount}</td>
        <td class="py-3 px-4 text-right font-bold text-slate-900">$${totalPurchased.toFixed(2)}</td>
        <td class="py-3 px-4 text-right font-bold ${balanceDue > 0 ? 'text-rose-600' : 'text-emerald-600'}">$${balanceDue.toFixed(2)}</td>
        <td class="py-3 px-4 text-center">
          <div class="flex items-center justify-center gap-2">
            <button onclick="editSupplier('${s.id}')" class="text-indigo-600 hover:text-indigo-800 text-xs font-semibold">Edit</button>
            <span class="text-slate-300">|</span>
            <button onclick="deleteSupplier('${s.id}')" class="text-red-600 hover:text-red-800 text-xs font-semibold">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function setupSupplierForm() {
  document.getElementById("openAddSupplierModalBtn").addEventListener("click", () => {
    document.getElementById("suppEditId").value = "";
    document.getElementById("supplierModalTitle").textContent = "Register Vendor / Supplier";
    document.getElementById("supplierForm").reset();
    document.getElementById("supplierModal").classList.remove("hidden");
  });

  document.getElementById("supplierForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("suppEditId").value;
    const name = document.getElementById("suppName").value.trim();
    const phone = document.getElementById("suppPhone").value.trim();
    const email = document.getElementById("suppEmail").value.trim();
    const address = document.getElementById("suppAddress").value.trim();

    const payload = { name, phone, email, address };
    const btn = document.getElementById("saveSupplierBtn");
    btn.disabled = true;
    btn.textContent = "Saving...";

    try {
      if (id) {
        await API.updateRecord(id, payload);
        const idx = STATE.data.suppliers.findIndex((s) => s.id === id);
        if (idx !== -1) STATE.data.suppliers[idx] = { id, ...payload };
        showToast("Supplier updated", "success");
      } else {
        const created = await API.createRecord("suppliers", payload);
        STATE.data.suppliers.push({ id: created.id, ...created.data });
        showToast("Supplier registered", "success");
      }
      closeSupplierModal();
      renderSuppliersTable();
      renderDashboard();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Save Supplier";
    }
  });
}

function closeSupplierModal() {
  document.getElementById("supplierModal").classList.add("hidden");
}

function editSupplier(id) {
  const supp = STATE.data.suppliers.find((s) => s.id === id);
  if (!supp) return;
  document.getElementById("suppEditId").value = supp.id;
  document.getElementById("supplierModalTitle").textContent = "Edit Supplier Details";
  document.getElementById("suppName").value = supp.name;
  document.getElementById("suppPhone").value = supp.phone;
  document.getElementById("suppEmail").value = supp.email || "";
  document.getElementById("suppAddress").value = supp.address || "";
  document.getElementById("supplierModal").classList.remove("hidden");
}

async function deleteSupplier(id) {
  if (!confirm("Are you sure you want to delete this supplier?")) return;
  try {
    await API.deleteRecord(id);
    STATE.data.suppliers = STATE.data.suppliers.filter((s) => s.id !== id);
    showToast("Supplier deleted", "info");
    renderSuppliersTable();
    renderDashboard();
  } catch (err) {
    showToast("Delete failed: " + err.message, "error");
  }
}

// ================= SALES & INVOICE BILLING =================
function renderSalesTable() {
  const query = (document.getElementById("salesSearchInput").value || "").toLowerCase().trim();
  const filtered = STATE.data.sales.filter((s) => {
    return (s.invoice_no || "").toLowerCase().includes(query) || (s.customer_name || "").toLowerCase().includes(query);
  });

  document.getElementById("salesTableCount").textContent = filtered.length;
  const tbody = document.getElementById("salesTableBody");

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-8 text-center text-slate-400">No sales invoices found. Click "Create New Invoice" to initiate billing.</td></tr>`;
    return;
  }

  tbody.innerHTML = [...filtered].reverse().map((s) => {
    const balance = Number(s.balance_amount) || 0;
    const isCredit = balance > 0;
    return `
      <tr class="table-row-hover">
        <td class="py-3 px-4 font-mono font-bold text-blue-600">${escapeHtml(s.invoice_no)}</td>
        <td class="py-3 px-4 text-slate-500">${escapeHtml(s.date)}</td>
        <td class="py-3 px-4 font-semibold text-slate-800">${escapeHtml(s.customer_name || "Walk-in")}</td>
        <td class="py-3 px-4 text-right font-bold text-slate-900">$${Number(s.grand_total || 0).toFixed(2)}</td>
        <td class="py-3 px-4 text-right font-medium text-emerald-600">$${Number(s.paid_amount || 0).toFixed(2)}</td>
        <td class="py-3 px-4 text-right font-bold ${isCredit ? 'text-amber-600' : 'text-slate-400'}">$${balance.toFixed(2)}</td>
        <td class="py-3 px-4 text-center"><span class="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-medium">${escapeHtml(s.payment_mode || "Cash")}</span></td>
        <td class="py-3 px-4 text-center">
          <div class="flex items-center justify-center gap-2">
            <button onclick="previewInvoice('${s.id}')" class="text-blue-600 hover:text-blue-800 text-xs font-semibold">Print</button>
            <span class="text-slate-300">|</span>
            <button onclick="deleteSale('${s.id}')" class="text-red-600 hover:text-red-800 text-xs font-semibold">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function openSaleInvoiceModal() {
  if (STATE.data.products.length === 0) {
    showToast("Please add at least one product before creating a sale", "warning");
    switchTab("products");
    return;
  }

  // Generate unique invoice number
  const rand = Math.floor(1000 + Math.random() * 9000);
  document.getElementById("saleInvNumber").value = `INV-${Date.now().toString().slice(-4)}${rand}`;
  document.getElementById("saleInvDate").value = new Date().toISOString().split("T")[0];

  // Populate customers dropdown
  const custSelect = document.getElementById("saleInvCustomerSelect");
  custSelect.innerHTML = '<option value="">-- Choose Customer --</option>' + STATE.data.customers.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${c.phone})</option>`).join("");

  // Clear line items
  STATE.saleFormItems = [];
  addSaleLineItem(); // add initial item

  document.getElementById("saleDiscountInput").value = "0.00";
  document.getElementById("salePaidInput").value = "0.00";
  document.getElementById("salePaymentMode").value = "Cash";
  document.getElementById("saleNotes").value = "Thank you for your business!";
  recalcSaleTotals();

  document.getElementById("saleInvoiceModal").classList.remove("hidden");
}

function closeSaleInvoiceModal() {
  document.getElementById("saleInvoiceModal").classList.add("hidden");
}

function addSaleLineItem() {
  const defaultProd = STATE.data.products[0];
  if (!defaultProd) return;
  STATE.saleFormItems.push({
    product_id: defaultProd.id,
    name: defaultProd.name,
    sku: defaultProd.sku,
    price: Number(defaultProd.selling_price) || 0,
    qty: 1
  });
  renderSaleLineItems();
  recalcSaleTotals();
}

function renderSaleLineItems() {
  const tbody = document.getElementById("saleLineItemsTbody");
  tbody.innerHTML = STATE.saleFormItems.map((item, index) => {
    const prod = STATE.data.products.find((p) => p.id === item.product_id) || {};
    const stock = Number(prod.stock) || 0;
    const lineTotal = (item.price * item.qty).toFixed(2);

    const productOptions = STATE.data.products.map((p) => `
      <option value="${p.id}" ${p.id === item.product_id ? "selected" : ""}>
        ${escapeHtml(p.name)} [Stock: ${p.stock}] ($${Number(p.selling_price).toFixed(2)})
      </option>
    `).join("");

    return `
      <tr class="align-middle">
        <td class="py-1.5 px-3">
          <select onchange="onSaleProductChanged(${index}, this.value)" class="w-full text-xs py-1 px-1.5 rounded border border-slate-300 bg-white">
            ${productOptions}
          </select>
        </td>
        <td class="py-1.5 px-3 text-center text-xs font-semibold ${stock <= 0 ? 'text-red-600' : 'text-slate-700'}">${stock}</td>
        <td class="py-1.5 px-3 text-right">
          <input type="number" step="0.01" min="0" value="${item.price}" oninput="onSalePriceChanged(${index}, this.value)" class="w-20 text-right text-xs py-1 px-1 rounded border border-slate-300">
        </td>
        <td class="py-1.5 px-3 text-center">
          <input type="number" min="1" max="${Math.max(1, stock)}" value="${item.qty}" oninput="onSaleQtyChanged(${index}, this.value)" class="w-14 text-center text-xs py-1 px-1 rounded border border-slate-300 font-bold">
        </td>
        <td class="py-1.5 px-3 text-right font-bold text-slate-800">$${lineTotal}</td>
        <td class="py-1.5 px-2 text-center">
          <button type="button" onclick="removeSaleLineItem(${index})" class="text-red-500 hover:text-red-700 font-bold text-sm">&times;</button>
        </td>
      </tr>
    `;
  }).join("");
}

function onSaleProductChanged(index, newProdId) {
  const prod = STATE.data.products.find((p) => p.id === newProdId);
  if (!prod) return;
  STATE.saleFormItems[index].product_id = prod.id;
  STATE.saleFormItems[index].name = prod.name;
  STATE.saleFormItems[index].sku = prod.sku;
  STATE.saleFormItems[index].price = Number(prod.selling_price) || 0;
  STATE.saleFormItems[index].qty = 1;
  renderSaleLineItems();
  recalcSaleTotals();
}

function onSalePriceChanged(index, val) {
  STATE.saleFormItems[index].price = parseFloat(val) || 0;
  renderSaleLineItems();
  recalcSaleTotals();
}

function onSaleQtyChanged(index, val) {
  STATE.saleFormItems[index].qty = parseInt(val, 10) || 1;
  renderSaleLineItems();
  recalcSaleTotals();
}

function removeSaleLineItem(index) {
  if (STATE.saleFormItems.length <= 1) {
    showToast("Invoice must have at least one product", "warning");
    return;
  }
  STATE.saleFormItems.splice(index, 1);
  renderSaleLineItems();
  recalcSaleTotals();
}

// Deterministic offline calculation for sales totals
function recalcSaleTotals() {
  const subtotal = STATE.saleFormItems.reduce((acc, it) => acc + (it.price * it.qty), 0);
  const discount = parseFloat(document.getElementById("saleDiscountInput").value) || 0;
  const grandTotal = Math.max(0, subtotal - discount);

  // Default paid amount is grand total for cash unless altered
  const paidInput = document.getElementById("salePaidInput");
  const mode = document.getElementById("salePaymentMode").value;
  if (mode === "Cash" && parseFloat(paidInput.value) === 0) {
    paidInput.value = grandTotal.toFixed(2);
  } else if (mode === "Credit / Due" && parseFloat(paidInput.value) === grandTotal) {
    paidInput.value = "0.00";
  }

  const paid = parseFloat(paidInput.value) || 0;
  const balanceDue = Math.max(0, grandTotal - paid);

  document.getElementById("saleCalcSubtotal").textContent = `$${subtotal.toFixed(2)}`;
  document.getElementById("saleCalcGrandTotal").textContent = `$${grandTotal.toFixed(2)}`;
  document.getElementById("saleCalcBalanceDue").textContent = `$${balanceDue.toFixed(2)}`;
}

function setupSaleInvoiceForm() {
  document.getElementById("saleAddLineItemBtn").addEventListener("click", addSaleLineItem);
  document.getElementById("saleDiscountInput").addEventListener("input", recalcSaleTotals);
  document.getElementById("salePaidInput").addEventListener("input", recalcSaleTotals);
  document.getElementById("salePaymentMode").addEventListener("change", recalcSaleTotals);

  document.getElementById("saleInvoiceForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (STATE.saleFormItems.length === 0) return showToast("No items added", "warning");

    // Stock verification
    for (const item of STATE.saleFormItems) {
      const prod = STATE.data.products.find((p) => p.id === item.product_id);
      if (!prod) return showToast(`Product not found: ${item.name}`, "error");
      if (Number(prod.stock) < item.qty) {
        return showToast(`Insufficient stock for "${prod.name}" (Available: ${prod.stock}, Required: ${item.qty})`, "error");
      }
    }

    const customerId = document.getElementById("saleInvCustomerSelect").value;
    const cust = STATE.data.customers.find((c) => c.id === customerId);
    const invoice_no = document.getElementById("saleInvNumber").value;
    const date = document.getElementById("saleInvDate").value;
    const discount = parseFloat(document.getElementById("saleDiscountInput").value) || 0;
    const subtotal = STATE.saleFormItems.reduce((acc, it) => acc + (it.price * it.qty), 0);
    const grand_total = Math.max(0, subtotal - discount);
    const paid_amount = parseFloat(document.getElementById("salePaidInput").value) || 0;
    const balance_amount = Math.max(0, grand_total - paid_amount);
    const payment_mode = document.getElementById("salePaymentMode").value;
    const notes = document.getElementById("saleNotes").value.trim();

    const saleRecord = {
      invoice_no,
      customer_id: customerId || "",
      customer_name: cust ? cust.name : "Walk-in Customer",
      date,
      subtotal,
      discount,
      grand_total,
      paid_amount,
      balance_amount,
      payment_mode,
      items_json: JSON.stringify(STATE.saleFormItems),
      notes
    };

    const btn = document.getElementById("saveSaleInvoiceBtn");
    btn.disabled = true;
    btn.textContent = "Processing Sale...";

    try {
      // 1. Save Sale to cloud
      const createdSale = await API.createRecord("sales", saleRecord);
      STATE.data.sales.push({ id: createdSale.id, ...createdSale.data });

      // 2. Decrement physical stock on products via cloud PUT
      for (const item of STATE.saleFormItems) {
        const prod = STATE.data.products.find((p) => p.id === item.product_id);
        if (prod) {
          const newStock = Math.max(0, Number(prod.stock) - item.qty);
          await API.updateRecord(prod.id, { ...prod, stock: newStock });
          prod.stock = newStock;
        }
      }

      showToast("Invoice generated and stock updated!", "success");
      closeSaleInvoiceModal();
      renderSalesTable();
      renderProductsTable();
      renderCustomersTable();
      renderDashboard();

      // Open print preview automatically
      previewInvoice(createdSale.id);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Generate Invoice & Update Stock";
    }
  });
}

async function deleteSale(id) {
  if (!confirm("Are you sure you want to delete this invoice record? (Note: Stock levels will not be reversed automatically)")) return;
  try {
    await API.deleteRecord(id);
    STATE.data.sales = STATE.data.sales.filter((s) => s.id !== id);
    showToast("Invoice deleted", "info");
    renderSalesTable();
    renderCustomersTable();
    renderDashboard();
  } catch (err) {
    showToast("Delete failed: " + err.message, "error");
  }
}

// ================= PURCHASES & PROCUREMENT =================
function renderPurchasesTable() {
  const tbody = document.getElementById("purchasesTableBody");
  if (STATE.data.purchases.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-8 text-center text-slate-400">No purchase entries recorded yet. Click "Record Purchase Entry" to receive stock.</td></tr>`;
    return;
  }

  tbody.innerHTML = [...STATE.data.purchases].reverse().map((p) => {
    const balance = Number(p.balance_amount) || 0;
    const hasDue = balance > 0;
    return `
      <tr class="table-row-hover">
        <td class="py-3 px-4 font-mono font-bold text-purple-600">${escapeHtml(p.purchase_no)}</td>
        <td class="py-3 px-4 text-slate-500">${escapeHtml(p.date)}</td>
        <td class="py-3 px-4 font-semibold text-slate-800">${escapeHtml(p.supplier_name || "Supplier")}</td>
        <td class="py-3 px-4 text-right font-bold text-slate-900">$${Number(p.grand_total || 0).toFixed(2)}</td>
        <td class="py-3 px-4 text-right font-medium text-purple-600">$${Number(p.paid_amount || 0).toFixed(2)}</td>
        <td class="py-3 px-4 text-right font-bold ${hasDue ? 'text-rose-600' : 'text-slate-400'}">$${balance.toFixed(2)}</td>
        <td class="py-3 px-4 text-center"><span class="bg-purple-50 text-purple-700 px-2 py-0.5 rounded text-[11px] font-medium">${escapeHtml(p.payment_mode || "Bank Wire")}</span></td>
        <td class="py-3 px-4 text-center">
          <button onclick="deletePurchase('${p.id}')" class="text-red-600 hover:text-red-800 text-xs font-semibold">Delete</button>
        </td>
      </tr>
    `;
  }).join("");
}

function openPurchaseModal() {
  if (STATE.data.products.length === 0) {
    showToast("Please add at least one product in catalog first", "warning");
    switchTab("products");
    return;
  }
  if (STATE.data.suppliers.length === 0) {
    showToast("Please register at least one trade supplier first", "warning");
    switchTab("suppliers");
    return;
  }

  const rand = Math.floor(1000 + Math.random() * 9000);
  document.getElementById("purchNumber").value = `PO-${Date.now().toString().slice(-4)}${rand}`;
  document.getElementById("purchDate").value = new Date().toISOString().split("T")[0];

  const suppSelect = document.getElementById("purchSupplierSelect");
  suppSelect.innerHTML = '<option value="">-- Choose Supplier --</option>' + STATE.data.suppliers.map((s) => `<option value="${s.id}">${escapeHtml(s.name)} (${s.phone})</option>`).join("");

  STATE.purchFormItems = [];
  addPurchaseLineItem();

  document.getElementById("purchPaidInput").value = "0.00";
  document.getElementById("purchPaymentMode").value = "Bank Transfer";
  document.getElementById("purchNotes").value = "";
  recalcPurchTotals();

  document.getElementById("purchaseModal").classList.remove("hidden");
}

function closePurchaseModal() {
  document.getElementById("purchaseModal").classList.add("hidden");
}

function addPurchaseLineItem() {
  const defaultProd = STATE.data.products[0];
  if (!defaultProd) return;
  STATE.purchFormItems.push({
    product_id: defaultProd.id,
    name: defaultProd.name,
    sku: defaultProd.sku,
    cost: Number(defaultProd.purchase_price) || 0,
    qty: 10
  });
  renderPurchaseLineItems();
  recalcPurchTotals();
}

function renderPurchaseLineItems() {
  const tbody = document.getElementById("purchLineItemsTbody");
  tbody.innerHTML = STATE.purchFormItems.map((item, index) => {
    const lineTotal = (item.cost * item.qty).toFixed(2);
    const productOptions = STATE.data.products.map((p) => `
      <option value="${p.id}" ${p.id === item.product_id ? "selected" : ""}>
        ${escapeHtml(p.name)} [SKU: ${p.sku}] (Current: ${p.stock})
      </option>
    `).join("");

    return `
      <tr class="align-middle">
        <td class="py-1.5 px-3">
          <select onchange="onPurchProductChanged(${index}, this.value)" class="w-full text-xs py-1 px-1.5 rounded border border-slate-300 bg-white">
            ${productOptions}
          </select>
        </td>
        <td class="py-1.5 px-3 text-right">
          <input type="number" step="0.01" min="0" value="${item.cost}" oninput="onPurchCostChanged(${index}, this.value)" class="w-20 text-right text-xs py-1 px-1 rounded border border-slate-300">
        </td>
        <td class="py-1.5 px-3 text-center">
          <input type="number" min="1" value="${item.qty}" oninput="onPurchQtyChanged(${index}, this.value)" class="w-16 text-center text-xs py-1 px-1 rounded border border-slate-300 font-bold">
        </td>
        <td class="py-1.5 px-3 text-right font-bold text-slate-800">$${lineTotal}</td>
        <td class="py-1.5 px-2 text-center">
          <button type="button" onclick="removePurchLineItem(${index})" class="text-red-500 hover:text-red-700 font-bold text-sm">&times;</button>
        </td>
      </tr>
    `;
  }).join("");
}

function onPurchProductChanged(index, newProdId) {
  const prod = STATE.data.products.find((p) => p.id === newProdId);
  if (!prod) return;
  STATE.purchFormItems[index].product_id = prod.id;
  STATE.purchFormItems[index].name = prod.name;
  STATE.purchFormItems[index].sku = prod.sku;
  STATE.purchFormItems[index].cost = Number(prod.purchase_price) || 0;
  STATE.purchFormItems[index].qty = 10;
  renderPurchaseLineItems();
  recalcPurchTotals();
}

function onPurchCostChanged(index, val) {
  STATE.purchFormItems[index].cost = parseFloat(val) || 0;
  renderPurchaseLineItems();
  recalcPurchTotals();
}

function onPurchQtyChanged(index, val) {
  STATE.purchFormItems[index].qty = parseInt(val, 10) || 1;
  renderPurchaseLineItems();
  recalcPurchTotals();
}

function removePurchLineItem(index) {
  if (STATE.purchFormItems.length <= 1) {
    showToast("Purchase must have at least one product", "warning");
    return;
  }
  STATE.purchFormItems.splice(index, 1);
  renderPurchaseLineItems();
  recalcPurchTotals();
}

// Deterministic offline calculation for purchases
function recalcPurchTotals() {
  const grandTotal = STATE.purchFormItems.reduce((acc, it) => acc + (it.cost * it.qty), 0);
  const paidInput = document.getElementById("purchPaidInput");
  const mode = document.getElementById("purchPaymentMode").value;

  if (mode !== "Credit / Unpaid" && parseFloat(paidInput.value) === 0) {
    paidInput.value = grandTotal.toFixed(2);
  }

  const paid = parseFloat(paidInput.value) || 0;
  const balanceDue = Math.max(0, grandTotal - paid);

  document.getElementById("purchCalcGrandTotal").textContent = `$${grandTotal.toFixed(2)}`;
  document.getElementById("purchCalcBalanceDue").textContent = `$${balanceDue.toFixed(2)}`;
}

function setupPurchaseForm() {
  document.getElementById("openNewPurchaseModalBtn").addEventListener("click", openPurchaseModal);
  document.getElementById("purchAddLineItemBtn").addEventListener("click", addPurchaseLineItem);
  document.getElementById("purchPaidInput").addEventListener("input", recalcPurchTotals);
  document.getElementById("purchPaymentMode").addEventListener("change", recalcPurchTotals);

  document.getElementById("purchaseForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (STATE.purchFormItems.length === 0) return showToast("No items added", "warning");

    const supplierId = document.getElementById("purchSupplierSelect").value;
    const supp = STATE.data.suppliers.find((s) => s.id === supplierId);
    if (!supp) return showToast("Please select a valid supplier", "warning");

    const purchase_no = document.getElementById("purchNumber").value;
    const date = document.getElementById("purchDate").value;
    const grand_total = STATE.purchFormItems.reduce((acc, it) => acc + (it.cost * it.qty), 0);
    const paid_amount = parseFloat(document.getElementById("purchPaidInput").value) || 0;
    const balance_amount = Math.max(0, grand_total - paid_amount);
    const payment_mode = document.getElementById("purchPaymentMode").value;
    const notes = document.getElementById("purchNotes").value.trim();

    const purchRecord = {
      purchase_no,
      supplier_id: supplierId,
      supplier_name: supp.name,
      date,
      subtotal: grand_total,
      grand_total,
      paid_amount,
      balance_amount,
      payment_mode,
      items_json: JSON.stringify(STATE.purchFormItems),
      notes
    };

    const btn = document.getElementById("savePurchaseBtn");
    btn.disabled = true;
    btn.textContent = "Recording Purchase...";

    try {
      // 1. Create Purchase record in cloud
      const created = await API.createRecord("purchases", purchRecord);
      STATE.data.purchases.push({ id: created.id, ...created.data });

      // 2. Increment stock in products catalog
      for (const item of STATE.purchFormItems) {
        const prod = STATE.data.products.find((p) => p.id === item.product_id);
        if (prod) {
          const newStock = Number(prod.stock) + item.qty;
          await API.updateRecord(prod.id, { ...prod, stock: newStock });
          prod.stock = newStock;
        }
      }

      showToast("Purchase logged and stock incremented!", "success");
      closePurchaseModal();
      renderPurchasesTable();
      renderProductsTable();
      renderSuppliersTable();
      renderDashboard();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Record Inward & Increase Stock";
    }
  });
}

async function deletePurchase(id) {
  if (!confirm("Are you sure you want to delete this purchase entry?")) return;
  try {
    await API.deleteRecord(id);
    STATE.data.purchases = STATE.data.purchases.filter((p) => p.id !== id);
    showToast("Purchase record deleted", "info");
    renderPurchasesTable();
    renderSuppliersTable();
    renderDashboard();
  } catch (err) {
    showToast("Delete failed: " + err.message, "error");
  }
}

// ================= PRINT INVOICE GENERATOR =================
function previewInvoice(saleId) {
  const sale = STATE.data.sales.find((s) => s.id === saleId);
  if (!sale) return showToast("Sale record not found", "error");

  const cust = STATE.data.customers.find((c) => c.id === sale.customer_id) || {};
  let items = [];
  try {
    items = JSON.parse(sale.items_json || "[]");
  } catch (e) {
    items = [];
  }

  document.getElementById("printInvNo").textContent = sale.invoice_no;
  document.getElementById("printInvDate").textContent = `Date: ${sale.date}`;
  document.getElementById("printCustName").textContent = sale.customer_name || "Walk-in Customer";
  document.getElementById("printCustPhone").textContent = cust.phone ? `Phone: ${cust.phone}` : "";
  document.getElementById("printCustAddress").textContent = cust.address || "Counter Sale";

  document.getElementById("printPayMode").textContent = `Mode: ${sale.payment_mode || "Cash"}`;
  const balance = Number(sale.balance_amount) || 0;
  if (balance <= 0) {
    document.getElementById("printPayStatus").textContent = "PAID IN FULL";
    document.getElementById("printPayStatus").className = "font-bold text-emerald-600";
  } else {
    document.getElementById("printPayStatus").textContent = `PARTIAL DUE: $${balance.toFixed(2)}`;
    document.getElementById("printPayStatus").className = "font-bold text-amber-600";
  }

  const tbody = document.getElementById("printItemsTbody");
  tbody.innerHTML = items.map((it) => `
    <tr class="py-1">
      <td class="py-2">
        <div class="font-bold text-slate-800">${escapeHtml(it.name)}</div>
        <div class="text-[10px] text-slate-400 font-mono">${escapeHtml(it.sku || "")}</div>
      </td>
      <td class="py-2 text-right">$${Number(it.price).toFixed(2)}</td>
      <td class="py-2 text-center font-bold">${it.qty}</td>
      <td class="py-2 text-right font-bold">$${(it.price * it.qty).toFixed(2)}</td>
    </tr>
  `).join("");

  document.getElementById("printSubtotal").textContent = `$${Number(sale.subtotal || sale.grand_total).toFixed(2)}`;
  document.getElementById("printDiscount").textContent = `$${Number(sale.discount || 0).toFixed(2)}`;
  document.getElementById("printGrandTotal").textContent = `$${Number(sale.grand_total || 0).toFixed(2)}`;
  document.getElementById("printPaid").textContent = `$${Number(sale.paid_amount || 0).toFixed(2)}`;
  document.getElementById("printBalance").textContent = `$${balance.toFixed(2)}`;
  document.getElementById("printNotes").textContent = sale.notes || "Thank you for your business!";

  document.getElementById("printInvoiceModal").classList.remove("hidden");
}

function closePrintInvoiceModal() {
  document.getElementById("printInvoiceModal").classList.add("hidden");
}

// ================= FINANCIAL REPORTS & DETERMINISTIC ANALYTICS =================
function renderReports() {
  const period = document.getElementById("reportPeriodSelect").value;
  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];
  const thisMonthStr = todayStr.substring(0, 7); // "YYYY-MM"

  // Filter sales & purchases by selected period
  const filteredSales = STATE.data.sales.filter((s) => {
    if (period === "today") return s.date === todayStr;
    if (period === "this_month") return (s.date || "").startsWith(thisMonthStr);
    return true; // "all"
  });

  const filteredPurchases = STATE.data.purchases.filter((p) => {
    if (period === "today") return p.date === todayStr;
    if (period === "this_month") return (p.date || "").startsWith(thisMonthStr);
    return true;
  });

  // 1. Calculations over records received
  const revenue = filteredSales.reduce((acc, s) => acc + (Number(s.grand_total) || 0), 0);
  const cost = filteredPurchases.reduce((acc, p) => acc + (Number(p.grand_total) || 0), 0);
  const profit = revenue - cost;

  document.getElementById("repTotalRevenue").textContent = `$${revenue.toFixed(2)}`;
  document.getElementById("repTotalCost").textContent = `$${cost.toFixed(2)}`;
  document.getElementById("repGrossProfit").textContent = `$${profit.toFixed(2)}`;
  document.getElementById("repGrossProfit").className = `text-2xl font-black mt-2 ${profit >= 0 ? 'text-blue-700' : 'text-red-600'}`;

  // 2. Warehouse Stock Valuation (Local native JavaScript calculations)
  const totalSkus = STATE.data.products.length;
  const totalUnits = STATE.data.products.reduce((acc, p) => acc + (Number(p.stock) || 0), 0);
  const costValuation = STATE.data.products.reduce((acc, p) => acc + ((Number(p.purchase_price) || 0) * (Number(p.stock) || 0)), 0);
  const retailValuation = STATE.data.products.reduce((acc, p) => acc + ((Number(p.selling_price) || 0) * (Number(p.stock) || 0)), 0);

  document.getElementById("repTotalSkus").textContent = totalSkus;
  document.getElementById("repTotalUnits").textContent = totalUnits;
  document.getElementById("repCostValuation").textContent = `$${costValuation.toFixed(2)}`;
  document.getElementById("repRetailValuation").textContent = `$${retailValuation.toFixed(2)}`;

  // 3. Credit & Liquidity Position
  const realizedCash = STATE.data.sales.reduce((acc, s) => acc + (Number(s.paid_amount) || 0), 0);
  const customerCredit = STATE.data.sales.reduce((acc, s) => acc + (Number(s.balance_amount) || 0), 0);
  const supplierDebt = STATE.data.purchases.reduce((acc, p) => acc + (Number(p.balance_amount) || 0), 0);
  const netGap = customerCredit - supplierDebt;

  document.getElementById("repRealizedCash").textContent = `$${realizedCash.toFixed(2)}`;
  document.getElementById("repCustomerCredit").textContent = `$${customerCredit.toFixed(2)}`;
  document.getElementById("repSupplierDebt").textContent = `$${supplierDebt.toFixed(2)}`;
  document.getElementById("repNetWorkingCap").textContent = `$${netGap.toFixed(2)}`;
  document.getElementById("repNetWorkingCap").className = `font-bold ${netGap >= 0 ? 'text-emerald-700' : 'text-rose-600'}`;
}