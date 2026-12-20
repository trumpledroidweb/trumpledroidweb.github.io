/**
 * SimpleBiz - Business Management System
 * Dynamic Cloud API Integration, Image Worker Client & Local Deterministic Logic
 */

// Application Constants
const API_BASE_URL = "https://trumpledroid-api.cloudbeta28624.workers.dev";
const IMAGE_WORKER_URL = "https://trumpledroid-image.cloudbeta28624.workers.dev";
const APP_STORAGE_KEY_TOKEN = "simplebiz_auth_token";
const APP_STORAGE_KEY_USER = "simplebiz_user_info";

// Runtime Memory State
let runtimeAppMeta = { app_name: "simplebiz", app_id: "simplebiz" };
let currentUserToken = null;
let currentProfile = null;
let cachedImageUrls = new Map(); // image_id -> objectURL (Blob)

// Business Data Store
const store = {
  products: [],
  customers: [],
  sales: [],
  expenses: [],
  gallery: [],
  activities: []
};

// Pending File Blob Uploads for modal forms
let pendingProductImageBlob = null;
let pendingExpenseReceiptBlob = null;
let pendingGalleryImageBlob = null;

// ================= INITIALIZATION =================
document.addEventListener("DOMContentLoaded", async () => {
  await loadAppMeta();
  checkAuthentication();
  setupEventListeners();
});

async function loadAppMeta() {
  try {
    const res = await fetch("app-meta.json");
    if (res.ok) {
      const data = await res.json();
      runtimeAppMeta = data;
    }
  } catch (err) {
    console.warn("Using default app metadata fallback", err);
  }
}

function checkAuthentication() {
  const token = localStorage.getItem(APP_STORAGE_KEY_TOKEN);
  const user = localStorage.getItem(APP_STORAGE_KEY_USER);

  if (token) {
    currentUserToken = token;
    try {
      currentProfile = user ? JSON.parse(user) : { email: "owner@simplebiz.com" };
    } catch {
      currentProfile = { email: "owner@simplebiz.com" };
    }
    showApp();
    syncAllData();
  } else {
    showAuth();
  }
}

function showAuth() {
  const authOverlay = document.getElementById("auth-overlay");
  if (authOverlay) authOverlay.classList.remove("hidden");
  document.body.classList.add("modal-open");
}

function showApp() {
  const authOverlay = document.getElementById("auth-overlay");
  if (authOverlay) authOverlay.classList.add("hidden");
  document.body.classList.remove("modal-open");

  const emailEl = document.getElementById("user-display-email");
  if (emailEl && currentProfile) {
    emailEl.innerText = currentProfile.email;
  }
  navigateView("dashboard");
}

function setupEventListeners() {
  // Set default sale date to today
  const saleDateInput = document.getElementById("sale-date");
  if (saleDateInput) saleDateInput.value = new Date().toISOString().split("T")[0];

  const expDateInput = document.getElementById("expense-date");
  if (expDateInput) expDateInput.value = new Date().toISOString().split("T")[0];
}

// ================= AUTHENTICATION WORKFLOW =================
function switchAuthTab(tab) {
  const loginBtn = document.getElementById("tab-login-btn");
  const signupBtn = document.getElementById("tab-signup-btn");
  const loginForm = document.getElementById("login-form");
  const signupForm = document.getElementById("signup-form");

  if (tab === "login") {
    loginBtn.className = "py-2.5 rounded-lg transition-all text-slate-900 bg-white shadow-sm";
    signupBtn.className = "py-2.5 rounded-lg transition-all text-slate-500 hover:text-slate-900";
    loginForm.classList.remove("hidden");
    signupForm.classList.add("hidden");
  } else {
    signupBtn.className = "py-2.5 rounded-lg transition-all text-slate-900 bg-white shadow-sm";
    loginBtn.className = "py-2.5 rounded-lg transition-all text-slate-500 hover:text-slate-900";
    signupForm.classList.remove("hidden");
    loginForm.classList.add("hidden");
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const submitBtn = document.getElementById("login-submit-btn");

  if (!email || !password) {
    showToast("Please enter email and password", "error");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerHTML = `<span>Signing in...</span>`;

  try {
    const appId = runtimeAppMeta.app_id || runtimeAppMeta.app_name || "simplebiz";
    const res = await fetch(`${API_BASE_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: appId, email, password })
    });

    const data = await res.json();

    if (res.ok && data.success && data.token) {
      currentUserToken = data.token;
      currentProfile = data.user || { email };
      localStorage.setItem(APP_STORAGE_KEY_TOKEN, currentUserToken);
      localStorage.setItem(APP_STORAGE_KEY_USER, JSON.stringify(currentProfile));

      showToast("Welcome back to SimpleBiz!", "success");
      showApp();
      syncAllData();
    } else {
      showToast(data.message || data.error || "Login failed", "error");
    }
  } catch (err) {
    console.error("Login request error", err);
    showToast("Network error during login", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<span>Sign In to Dashboard</span><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>`;
  }
}

async function handleSignup(e) {
  e.preventDefault();
  const email = document.getElementById("signup-email").value.trim();
  const password = document.getElementById("signup-password").value;
  const confirmPassword = document.getElementById("signup-confirm-password").value;
  const submitBtn = document.getElementById("signup-submit-btn");

  if (password !== confirmPassword) {
    showToast("Passwords do not match", "error");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerHTML = `<span>Registering...</span>`;

  try {
    const appId = runtimeAppMeta.app_id || runtimeAppMeta.app_name || "simplebiz";
    // 1. Call POST /register
    const regRes = await fetch(`${API_BASE_URL}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: appId, email, password })
    });
    const regData = await regRes.json();

    if (regRes.ok && regData.success) {
      showToast("Account created! Logging in...", "success");
      
      // 2. Critical rule: Auto-login via POST /login
      const loginRes = await fetch(`${API_BASE_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app_id: appId, email, password })
      });
      const loginData = await loginRes.json();

      if (loginRes.ok && loginData.success && loginData.token) {
        currentUserToken = loginData.token;
        currentProfile = loginData.user || { email };
        localStorage.setItem(APP_STORAGE_KEY_TOKEN, currentUserToken);
        localStorage.setItem(APP_STORAGE_KEY_USER, JSON.stringify(currentProfile));

        showToast("Business registered successfully!", "success");
        showApp();
        syncAllData();
      } else {
        switchAuthTab("login");
        showToast("Registration successful. Please sign in.", "info");
      }
    } else {
      showToast(regData.message || regData.error || "Registration failed", "error");
    }
  } catch (err) {
    console.error("Signup error", err);
    showToast("Network error during registration", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<span>Register Business</span><svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`;
  }
}

async function handleLogout() {
  if (confirm("Are you sure you want to sign out?")) {
    if (currentUserToken) {
      try {
        await fetch(`${API_BASE_URL}/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${currentUserToken}` }
        });
      } catch (e) {
        // Continue logout locally
      }
    }
    // Clean memory
    currentUserToken = null;
    currentProfile = null;
    localStorage.removeItem(APP_STORAGE_KEY_TOKEN);
    localStorage.removeItem(APP_STORAGE_KEY_USER);

    // Revoke object URLs to free RAM
    cachedImageUrls.forEach(url => URL.revokeObjectURL(url));
    cachedImageUrls.clear();

    showToast("Signed out successfully", "info");
    showAuth();
  }
}

// Password Reset OTP Dialog Workflow
function showForgotPasswordModal() {
  document.getElementById("forgot-modal").classList.remove("hidden");
  document.getElementById("forgot-modal").classList.add("flex");
  document.getElementById("forgot-step-1").classList.remove("hidden");
  document.getElementById("forgot-step-2").classList.add("hidden");
}

function closeForgotPasswordModal() {
  document.getElementById("forgot-modal").classList.add("hidden");
  document.getElementById("forgot-modal").classList.remove("flex");
}

async function handleRequestOtp() {
  const email = document.getElementById("forgot-email").value.trim();
  const appId = runtimeAppMeta.app_id || runtimeAppMeta.app_name || "simplebiz";

  if (!email) {
    showToast("Please provide your account email", "error");
    return;
  }

  try {
    const res = await fetch(`${API_BASE_URL}/request-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app_id: appId, email })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast("OTP sent to your email", "success");
      document.getElementById("forgot-step-1").classList.add("hidden");
      document.getElementById("forgot-step-2").classList.remove("hidden");
    } else {
      showToast(data.message || data.error || "Failed to send OTP", "error");
    }
  } catch (err) {
    showToast("Network error requesting OTP", "error");
  }
}

async function handleResetPassword() {
  const email = document.getElementById("forgot-email").value.trim();
  const otp = document.getElementById("forgot-otp").value.trim();
  const newPassword = document.getElementById("forgot-new-password").value;
  const appId = runtimeAppMeta.app_id || runtimeAppMeta.app_name || "simplebiz";

  if (!otp || !newPassword) {
    showToast("Please enter the 6-digit OTP and your new password", "error");
    return;
  }

  try {
    const res = await fetch(`${API_BASE_URL}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: appId,
        email,
        otp,
        new_password: newPassword
      })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast("Password reset successful! Please sign in.", "success");
      closeForgotPasswordModal();
      switchAuthTab("login");
    } else {
      showToast(data.message || data.error || "Password reset failed", "error");
    }
  } catch (err) {
    showToast("Network error resetting password", "error");
  }
}

// ================= PRIVATE IMAGE WORKER LAYER =================

/**
 * Compresses an image client-side to ensure it is under the 200KB Image Worker limit.
 */
function compressImageClientSide(file, maxWidth = 1000, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target.result;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.getElementById("compression-canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Compress to JPEG or WebP
        canvas.toBlob(
          (blob) => {
            if (blob) {
              if (blob.size > 204800) {
                // If still above 200KB, compress with lower quality
                canvas.toBlob(
                  (secondPassBlob) => {
                    resolve(secondPassBlob || blob);
                  },
                  "image/jpeg",
                  0.55
                );
              } else {
                resolve(blob);
              }
            } else {
              reject(new Error("Image compression failed"));
            }
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

/**
 * Uploads compressed blob to Image Worker
 * POST https://trumpledroid-image.cloudbeta28624.workers.dev/upload
 */
async function uploadToImageWorker(blob, filename = "image.jpg") {
  if (!currentUserToken) throw new Error("Authentication required");

  if (blob.size > 204800) {
    throw new Error("File exceeds 200 KB limit even after compression.");
  }

  const formData = new FormData();
  formData.append("image", blob, filename);

  const res = await fetch(`${IMAGE_WORKER_URL}/upload`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${currentUserToken}`
    },
    body: formData
  });

  const data = await res.json();
  if (res.ok && data.success && data.image && data.image.id) {
    return data.image.id;
  } else {
    throw new Error(data.message || data.error || "Image upload failed");
  }
}

/**
 * Fetches authenticated private image bytes from Image Worker and creates an Object URL
 */
async function getAuthenticatedImageUrl(imageId) {
  if (!imageId) return null;
  if (cachedImageUrls.has(imageId)) return cachedImageUrls.get(imageId);

  try {
    const res = await fetch(`${IMAGE_WORKER_URL}/image?id=${encodeURIComponent(imageId)}`, {
      headers: {
        Authorization: `Bearer ${currentUserToken}`
      }
    });

    if (res.ok) {
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      cachedImageUrls.set(imageId, objectUrl);
      return objectUrl;
    } else {
      console.warn("Could not load image id", imageId, res.status);
      return null;
    }
  } catch (err) {
    console.warn("Image fetch error", err);
    return null;
  }
}

/**
 * Deletes private image from Image Worker
 */
async function deleteImageFromWorker(imageId) {
  if (!imageId || !currentUserToken) return;
  try {
    await fetch(`${IMAGE_WORKER_URL}/image?id=${encodeURIComponent(imageId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${currentUserToken}` }
    });
    if (cachedImageUrls.has(imageId)) {
      URL.revokeObjectURL(cachedImageUrls.get(imageId));
      cachedImageUrls.delete(imageId);
    }
  } catch (err) {
    console.error("Image delete error", err);
  }
}

// Modal Image Preview Handlers
async function previewAndCompressImage(input, context) {
  const file = input.files && input.files[0];
  if (!file) return;

  try {
    showToast("Processing image...", "info");
    const compressedBlob = await compressImageClientSide(file);
    const previewUrl = URL.createObjectURL(compressedBlob);

    if (context === "product") {
      pendingProductImageBlob = compressedBlob;
      const img = document.getElementById("product-img-element");
      const placeholder = document.getElementById("product-img-placeholder");
      const removeBtn = document.getElementById("product-remove-img-btn");
      img.src = previewUrl;
      img.classList.remove("hidden");
      placeholder.classList.add("hidden");
      removeBtn.classList.remove("hidden");
    } else if (context === "expense") {
      pendingExpenseReceiptBlob = compressedBlob;
      const img = document.getElementById("expense-img-element");
      const placeholder = document.getElementById("expense-img-placeholder");
      const removeBtn = document.getElementById("expense-remove-img-btn");
      img.src = previewUrl;
      img.classList.remove("hidden");
      placeholder.classList.add("hidden");
      removeBtn.classList.remove("hidden");
    } else if (context === "gallery") {
      pendingGalleryImageBlob = compressedBlob;
      const img = document.getElementById("gallery-img-element");
      const container = document.getElementById("gallery-preview-container");
      img.src = previewUrl;
      container.classList.remove("hidden");
    }
  } catch (err) {
    showToast("Failed to process image: " + err.message, "error");
  }
}

function removeProductImage() {
  pendingProductImageBlob = null;
  document.getElementById("product-image-id").value = "";
  const img = document.getElementById("product-img-element");
  const placeholder = document.getElementById("product-img-placeholder");
  const removeBtn = document.getElementById("product-remove-img-btn");
  const fileInput = document.getElementById("product-file-input");
  fileInput.value = "";
  img.src = "";
  img.classList.add("hidden");
  placeholder.classList.remove("hidden");
  removeBtn.classList.add("hidden");
}

function removeExpenseReceipt() {
  pendingExpenseReceiptBlob = null;
  document.getElementById("expense-receipt-id").value = "";
  const img = document.getElementById("expense-img-element");
  const placeholder = document.getElementById("expense-img-placeholder");
  const removeBtn = document.getElementById("expense-remove-img-btn");
  const fileInput = document.getElementById("expense-file-input");
  fileInput.value = "";
  img.src = "";
  img.classList.add("hidden");
  placeholder.classList.remove("hidden");
  removeBtn.classList.add("hidden");
}

// ================= CLOUD DATA API (CRUD) LAYER =================

async function createRecord(collection, recordData) {
  if (!currentUserToken) throw new Error("No token");
  const res = await fetch(`${API_BASE_URL}/data`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${currentUserToken}`
    },
    body: JSON.stringify({
      collection,
      data: recordData
    })
  });
  const json = await res.json();
  if (res.ok && json.success && json.record) {
    return {
      id: json.record.id,
      ...json.record.data,
      created_at: json.record.created_at
    };
  } else {
    throw new Error(json.message || json.error || "Failed to create record");
  }
}

async function fetchRecords(collection) {
  if (!currentUserToken) return [];
  const res = await fetch(`${API_BASE_URL}/data?collection=${encodeURIComponent(collection)}`, {
    headers: {
      Authorization: `Bearer ${currentUserToken}`
    }
  });
  const json = await res.json();
  if (res.ok && json.success && Array.isArray(json.records)) {
    return json.records.map((r) => ({
      id: r.id,
      ...r.data,
      created_at: r.created_at
    }));
  }
  return [];
}

async function updateRecord(recordId, updateFields) {
  if (!currentUserToken) throw new Error("No token");
  const res = await fetch(`${API_BASE_URL}/data`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${currentUserToken}`
    },
    body: JSON.stringify({
      id: recordId,
      data: updateFields
    })
  });
  const json = await res.json();
  if (res.ok && json.success) {
    return true;
  } else {
    throw new Error(json.message || json.error || "Failed to update record");
  }
}

async function deleteRecord(recordId) {
  if (!currentUserToken) throw new Error("No token");
  const res = await fetch(`${API_BASE_URL}/data?id=${encodeURIComponent(recordId)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${currentUserToken}`
    }
  });
  const json = await res.json();
  if (res.ok && json.success) {
    return true;
  } else {
    throw new Error(json.message || json.error || "Failed to delete record");
  }
}

// Master Synchronization Routine
async function syncAllData(notify = false) {
  if (!currentUserToken) return;

  if (notify) showToast("Syncing business cloud data...", "info");

  try {
    const [products, customers, sales, expenses, gallery] = await Promise.all([
      fetchRecords("products"),
      fetchRecords("customers"),
      fetchRecords("sales"),
      fetchRecords("expenses"),
      fetchRecords("gallery")
    ]);

    store.products = products;
    store.customers = customers;
    store.sales = sales;
    store.expenses = expenses;
    store.gallery = gallery;

    // Build Activity Timeline
    recalculateDashboardAndActivities();

    // Render Current Views
    renderProducts();
    renderCustomers();
    renderSalesTable();
    renderExpenses();
    renderGallery();
    renderReports();

    if (notify) showToast("All records up-to-date!", "success");
  } catch (err) {
    console.error("Sync error:", err);
    if (notify) showToast("Failed to sync records from server", "error");
  }
}

// ================= LOCAL DETERMINISTIC CALCULATIONS & DASHBOARD =================

function recalculateDashboardAndActivities() {
  // 1. Total Products & Low Stock Count
  const totalProducts = store.products.length;
  const lowStockItems = store.products.filter(p => Number(p.stock || 0) <= 5);

  document.getElementById("stat-total-products").innerText = totalProducts;
  document.getElementById("stat-low-stock-count").innerText = `${lowStockItems.length} low stock items`;

  // 2. Customers & Total Outstanding Receivables
  const totalCustomers = store.customers.length;
  const totalOutstanding = store.customers.reduce((acc, c) => acc + Number(c.outstanding_balance || 0), 0);

  document.getElementById("stat-total-customers").innerText = totalCustomers;
  document.getElementById("stat-outstanding-total").innerText = `$${totalOutstanding.toFixed(2)} outstanding`;

  // 3. Total Sales & Count
  const totalSalesRevenue = store.sales.reduce((acc, s) => acc + Number(s.total_amount || 0), 0);
  document.getElementById("stat-total-sales").innerText = `$${totalSalesRevenue.toFixed(2)}`;
  document.getElementById("stat-sales-count").innerText = `${store.sales.length} invoices completed`;

  // 4. Total Expenses & Net Profit
  const totalExpenses = store.expenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const netBalance = totalSalesRevenue - totalExpenses;

  document.getElementById("stat-total-expenses").innerText = `$${totalExpenses.toFixed(2)}`;
  const netEl = document.getElementById("stat-net-profit");
  netEl.innerText = `Net Profit: $${netBalance.toFixed(2)}`;
  if (netBalance >= 0) {
    netEl.className = "text-[11px] font-semibold mt-1 text-emerald-600";
  } else {
    netEl.className = "text-[11px] font-semibold mt-1 text-rose-600";
  }

  // 5. Low Stock Widget in Dashboard
  const lowStockContainer = document.getElementById("dashboard-low-stock-list");
  if (lowStockItems.length === 0) {
    lowStockContainer.innerHTML = `<p class="text-xs text-emerald-600 font-medium py-3 text-center">✓ All inventory stocks are healthy!</p>`;
  } else {
    lowStockContainer.innerHTML = lowStockItems.slice(0, 4).map(p => `
      <div class="flex items-center justify-between p-2.5 bg-amber-50/70 border border-amber-200/60 rounded-xl">
        <div class="truncate mr-2">
          <p class="text-xs font-bold text-slate-900 truncate">${escapeHtml(p.name)}</p>
          <span class="text-[10px] text-slate-500">SKU: ${escapeHtml(p.sku || 'N/A')}</span>
        </div>
        <span class="text-xs font-extrabold px-2 py-0.5 rounded-md bg-amber-200 text-amber-900">${p.stock} left</span>
      </div>
    `).join("");
  }

  // 6. Recent Activities Feed
  const activities = [];

  store.sales.forEach(s => {
    activities.push({
      type: "sale",
      date: s.date || s.created_at || new Date().toISOString(),
      title: `Sale to ${s.customer_name}`,
      subtitle: `Total: $${Number(s.total_amount || 0).toFixed(2)} (${s.payment_method || 'Cash'})`,
      iconBg: "bg-teal-50 text-teal-600"
    });
  });

  store.expenses.forEach(e => {
    activities.push({
      type: "expense",
      date: e.date || e.created_at || new Date().toISOString(),
      title: `Expense: ${e.title}`,
      subtitle: `$${Number(e.amount || 0).toFixed(2)} for ${e.category}`,
      iconBg: "bg-rose-50 text-rose-600"
    });
  });

  store.products.forEach(p => {
    activities.push({
      type: "product",
      date: p.created_at || new Date().toISOString(),
      title: `Product Added: ${p.name}`,
      subtitle: `Stock: ${p.stock} • Sell Price: $${Number(p.selling_price || 0).toFixed(2)}`,
      iconBg: "bg-blue-50 text-blue-600"
    });
  });

  // Sort activities newest first
  activities.sort((a, b) => new Date(b.date) - new Date(a.date));

  const activityListEl = document.getElementById("dashboard-recent-activities");
  if (activities.length === 0) {
    activityListEl.innerHTML = `<div class="py-8 text-center text-slate-400 text-sm">No business activities recorded yet. Create a product or make a sale to see real-time events.</div>`;
  } else {
    activityListEl.innerHTML = activities.slice(0, 6).map(act => `
      <div class="flex items-center gap-3.5 p-3 rounded-xl hover:bg-slate-50 transition border border-transparent hover:border-slate-100">
        <div class="w-9 h-9 rounded-xl ${act.iconBg} flex items-center justify-center shrink-0 font-bold text-sm">
          ${act.type === 'sale' ? '$' : act.type === 'expense' ? '−' : '📦'}
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(act.title)}</p>
          <p class="text-[11px] text-slate-500">${escapeHtml(act.subtitle)}</p>
        </div>
        <span class="text-[10px] text-slate-400 shrink-0 font-medium">${act.date ? act.date.substring(0, 10) : ''}</span>
      </div>
    `).join("");
  }
}

// ================= PRODUCT MANAGEMENT =================

function renderProducts(filterText = "", categoryFilter = "") {
  const container = document.getElementById("products-grid");
  const categorySelect = document.getElementById("product-filter-category");

  // Populate categories filter dynamically
  const categories = Array.from(new Set(store.products.map(p => p.category).filter(Boolean)));
  const currentSelectedCategory = categorySelect.value;
  categorySelect.innerHTML = `<option value="">All Categories</option>` + categories.map(c => `
    <option value="${escapeHtml(c)}" ${c === currentSelectedCategory ? 'selected' : ''}>${escapeHtml(c)}</option>
  `).join("");

  let list = store.products;
  if (filterText) {
    const q = filterText.toLowerCase();
    list = list.filter(p => (p.name && p.name.toLowerCase().includes(q)) || (p.sku && p.sku.toLowerCase().includes(q)) || (p.category && p.category.toLowerCase().includes(q)));
  }
  if (categoryFilter) {
    list = list.filter(p => p.category === categoryFilter);
  }

  if (list.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-16 text-center bg-white rounded-2xl border border-slate-200/80 p-8">
        <div class="w-12 h-12 mx-auto rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xl mb-3">📦</div>
        <h4 class="text-sm font-bold text-slate-800">No Products Found</h4>
        <p class="text-xs text-slate-500 mt-1 max-w-xs mx-auto">Add your products with purchase and selling prices, codes and photos.</p>
        <button onclick="openModal('product')" class="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl shadow-xs">Add First Product</button>
      </div>`;
    return;
  }

  container.innerHTML = list.map(p => {
    const margin = Number(p.selling_price || 0) - Number(p.purchase_price || 0);
    const isLowStock = Number(p.stock || 0) <= 5;

    return `
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition overflow-hidden flex flex-col justify-between group">
        <div>
          <!-- Responsive Image Thumbnail (Authenticated image retrieval or placeholder) -->
          <div class="w-full h-44 bg-slate-100 relative overflow-hidden flex items-center justify-center cursor-pointer" onclick="viewProductImage('${p.image_id || ''}', '${escapeHtml(p.name)}')">
            <img id="prod-img-${p.id}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='1.5'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4'/%3E%3C/svg%3E" alt="${escapeHtml(p.name)}">
            <span class="absolute top-2.5 left-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${isLowStock ? 'bg-amber-100 text-amber-800' : 'bg-slate-900/80 text-white'}">
              Stock: ${p.stock}
            </span>
            ${p.category ? `<span class="absolute top-2.5 right-2.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/90 text-slate-700 shadow-xs">${escapeHtml(p.category)}</span>` : ''}
          </div>

          <div class="p-4">
            <div class="flex items-start justify-between gap-2">
              <h4 class="font-bold text-slate-900 text-sm leading-snug line-clamp-1">${escapeHtml(p.name)}</h4>
              ${p.sku ? `<span class="text-[10px] font-mono text-slate-400 shrink-0">${escapeHtml(p.sku)}</span>` : ''}
            </div>

            <p class="text-xs text-slate-500 mt-1 line-clamp-2">${escapeHtml(p.description || 'No description provided')}</p>

            <div class="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <div>
                <span class="text-[10px] text-slate-400 uppercase">Selling</span>
                <p class="font-bold text-slate-900 text-sm">$${Number(p.selling_price || 0).toFixed(2)}</p>
              </div>
              <div class="text-right">
                <span class="text-[10px] text-slate-400 uppercase">Margin</span>
                <p class="font-bold ${margin >= 0 ? 'text-teal-600' : 'text-rose-500'}">+$${margin.toFixed(2)}</p>
              </div>
            </div>
          </div>
        </div>

        <div class="p-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end gap-1.5">
          <button onclick="editProduct('${p.id}')" class="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-teal-700 hover:bg-white rounded-lg transition">Edit</button>
          <button onclick="confirmDeleteProduct('${p.id}')" class="px-2.5 py-1 text-xs font-semibold text-rose-500 hover:text-rose-700 hover:bg-white rounded-lg transition">Delete</button>
        </div>
      </div>
    `;
  }).join("");

  // Asynchronously resolve authenticated product images
  list.forEach(p => {
    if (p.image_id) {
      getAuthenticatedImageUrl(p.image_id).then(url => {
        const imgEl = document.getElementById(`prod-img-${p.id}`);
        if (imgEl && url) imgEl.src = url;
      });
    }
  });
}

function filterProducts() {
  const query = document.getElementById("product-search-input").value;
  const category = document.getElementById("product-filter-category").value;
  renderProducts(query, category);
}

async function saveProduct(e) {
  e.preventDefault();
  const id = document.getElementById("product-id").value;
  const existingImageId = document.getElementById("product-image-id").value;
  const submitBtn = document.getElementById("product-submit-btn");

  const name = document.getElementById("product-name").value.trim();
  const sku = document.getElementById("product-sku").value.trim();
  const purchasePrice = parseFloat(document.getElementById("product-buy-price").value) || 0;
  const sellingPrice = parseFloat(document.getElementById("product-sell-price").value) || 0;
  const stock = parseInt(document.getElementById("product-stock").value, 10) || 0;
  const category = document.getElementById("product-category").value.trim();
  const description = document.getElementById("product-description").value.trim();

  submitBtn.disabled = true;
  submitBtn.innerText = "Saving product...";

  try {
    let finalImageId = existingImageId;

    // Upload new image if selected
    if (pendingProductImageBlob) {
      submitBtn.innerText = "Uploading photo...";
      finalImageId = await uploadToImageWorker(pendingProductImageBlob, `prod_${Date.now()}.jpg`);
    }

    const payload = {
      name,
      sku,
      purchase_price: purchasePrice,
      selling_price: sellingPrice,
      stock,
      category,
      description,
      image_id: finalImageId || ""
    };

    if (id) {
      await updateRecord(id, payload);
      const index = store.products.findIndex(p => p.id === id);
      if (index !== -1) store.products[index] = { ...store.products[index], ...payload };
      showToast("Product updated successfully", "success");
    } else {
      const created = await createRecord("products", payload);
      store.products.unshift(created);
      showToast("Product created successfully", "success");
    }

    closeModal("product");
    recalculateDashboardAndActivities();
    renderProducts();
    renderReports();
  } catch (err) {
    showToast("Error saving product: " + err.message, "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = "Save Product";
  }
}

function editProduct(productId) {
  const product = store.products.find(p => p.id === productId);
  if (!product) return;

  document.getElementById("modal-product-title").innerText = "Edit Product";
  document.getElementById("product-id").value = product.id;
  document.getElementById("product-name").value = product.name || "";
  document.getElementById("product-sku").value = product.sku || "";
  document.getElementById("product-buy-price").value = product.purchase_price || 0;
  document.getElementById("product-sell-price").value = product.selling_price || 0;
  document.getElementById("product-stock").value = product.stock || 0;
  document.getElementById("product-category").value = product.category || "";
  document.getElementById("product-description").value = product.description || "";
  document.getElementById("product-image-id").value = product.image_id || "";

  // Reset image input state
  pendingProductImageBlob = null;
  const imgEl = document.getElementById("product-img-element");
  const placeholder = document.getElementById("product-img-placeholder");
  const removeBtn = document.getElementById("product-remove-img-btn");

  if (product.image_id) {
    getAuthenticatedImageUrl(product.image_id).then(url => {
      if (url) {
        imgEl.src = url;
        imgEl.classList.remove("hidden");
        placeholder.classList.add("hidden");
        removeBtn.classList.remove("hidden");
      }
    });
  } else {
    imgEl.src = "";
    imgEl.classList.add("hidden");
    placeholder.classList.remove("hidden");
    removeBtn.classList.add("hidden");
  }

  openModal("product");
}

async function confirmDeleteProduct(productId) {
  const product = store.products.find(p => p.id === productId);
  if (!product) return;

  if (confirm(`Are you sure you want to delete "${product.name}"?`)) {
    try {
      await deleteRecord(productId);
      if (product.image_id) {
        deleteImageFromWorker(product.image_id);
      }
      store.products = store.products.filter(p => p.id !== productId);
      showToast("Product deleted", "info");
      recalculateDashboardAndActivities();
      renderProducts();
      renderReports();
    } catch (err) {
      showToast("Failed to delete product: " + err.message, "error");
    }
  }
}

function viewProductImage(imageId, title) {
  if (!imageId) return;
  getAuthenticatedImageUrl(imageId).then(url => {
    if (url) {
      document.getElementById("viewer-full-image").src = url;
      document.getElementById("viewer-full-caption").innerText = title || "Product Photo";
      const viewer = document.getElementById("modal-image-viewer");
      viewer.classList.remove("hidden");
      viewer.classList.add("flex");
    }
  });
}

// ================= CUSTOMER MANAGEMENT =================

function renderCustomers(filterText = "") {
  const container = document.getElementById("customers-list");
  let list = store.customers;

  if (filterText) {
    const q = filterText.toLowerCase();
    list = list.filter(c => (c.name && c.name.toLowerCase().includes(q)) || (c.phone && c.phone.includes(q)) || (c.email && c.email.toLowerCase().includes(q)));
  }

  if (list.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-16 text-center bg-white rounded-2xl border border-slate-200/80 p-8">
        <div class="w-12 h-12 mx-auto rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl mb-3">👥</div>
        <h4 class="text-sm font-bold text-slate-800">No Customers Registered</h4>
        <p class="text-xs text-slate-500 mt-1 max-w-xs mx-auto">Create customer accounts to track purchases, addresses, and pending credits.</p>
        <button onclick="openModal('customer')" class="mt-4 px-4 py-2 bg-teal-600 text-white text-xs font-bold rounded-xl shadow-xs">Add First Customer</button>
      </div>`;
    return;
  }

  container.innerHTML = list.map(c => {
    const balance = Number(c.outstanding_balance || 0);
    return `
      <div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between">
        <div>
          <div class="flex items-start justify-between gap-2 mb-2">
            <div>
              <h4 class="font-bold text-slate-900 text-sm">${escapeHtml(c.name)}</h4>
              <p class="text-xs text-slate-500">${escapeHtml(c.phone || 'No phone')}</p>
            </div>
            <span class="text-xs font-bold px-2.5 py-1 rounded-full ${balance > 0 ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}">
              ${balance > 0 ? `Owes $${balance.toFixed(2)}` : 'Settled'}
            </span>
          </div>

          <div class="space-y-1 my-3 text-xs text-slate-600">
            ${c.email ? `<p class="flex items-center gap-1.5"><span class="text-slate-400">✉</span> ${escapeHtml(c.email)}</p>` : ''}
            ${c.address ? `<p class="flex items-center gap-1.5"><span class="text-slate-400">📍</span> ${escapeHtml(c.address)}</p>` : ''}
          </div>
        </div>

        <div class="pt-3 border-t border-slate-100 flex items-center justify-between">
          <button onclick="viewCustomerDetail('${c.id}')" class="text-xs font-bold text-teal-600 hover:text-teal-700">View Ledger &rarr;</button>
          <div class="flex items-center gap-1">
            <button onclick="editCustomer('${c.id}')" class="p-1.5 text-xs text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition">Edit</button>
            <button onclick="confirmDeleteCustomer('${c.id}')" class="p-1.5 text-xs text-rose-500 hover:text-rose-700 rounded-lg hover:bg-rose-50 transition">Delete</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function filterCustomers() {
  const query = document.getElementById("customer-search-input").value;
  renderCustomers(query);
}

async function saveCustomer(e) {
  e.preventDefault();
  const id = document.getElementById("customer-id").value;
  const name = document.getElementById("customer-name").value.trim();
  const phone = document.getElementById("customer-phone").value.trim();
  const email = document.getElementById("customer-email").value.trim();
  const address = document.getElementById("customer-address").value.trim();
  const balance = parseFloat(document.getElementById("customer-balance").value) || 0;
  const submitBtn = document.getElementById("customer-submit-btn");

  submitBtn.disabled = true;
  submitBtn.innerText = "Saving...";

  try {
    const payload = {
      name,
      phone,
      email,
      address,
      outstanding_balance: balance
    };

    if (id) {
      await updateRecord(id, payload);
      const index = store.customers.findIndex(c => c.id === id);
      if (index !== -1) store.customers[index] = { ...store.customers[index], ...payload };
      showToast("Customer updated", "success");
    } else {
      const created = await createRecord("customers", payload);
      store.customers.unshift(created);
      showToast("Customer registered", "success");
    }

    closeModal("customer");
    recalculateDashboardAndActivities();
    renderCustomers();
    renderReports();
  } catch (err) {
    showToast("Error saving customer: " + err.message, "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = "Save Customer";
  }
}

function editCustomer(customerId) {
  const customer = store.customers.find(c => c.id === customerId);
  if (!customer) return;

  document.getElementById("modal-customer-title").innerText = "Edit Customer";
  document.getElementById("customer-id").value = customer.id;
  document.getElementById("customer-name").value = customer.name || "";
  document.getElementById("customer-phone").value = customer.phone || "";
  document.getElementById("customer-email").value = customer.email || "";
  document.getElementById("customer-address").value = customer.address || "";
  document.getElementById("customer-balance").value = customer.outstanding_balance || 0;

  openModal("customer");
}

async function confirmDeleteCustomer(customerId) {
  const customer = store.customers.find(c => c.id === customerId);
  if (!customer) return;

  if (confirm(`Delete customer "${customer.name}"?`)) {
    try {
      await deleteRecord(customerId);
      store.customers = store.customers.filter(c => c.id !== customerId);
      showToast("Customer deleted", "info");
      recalculateDashboardAndActivities();
      renderCustomers();
      renderReports();
    } catch (err) {
      showToast("Delete failed: " + err.message, "error");
    }
  }
}

function viewCustomerDetail(customerId) {
  const customer = store.customers.find(c => c.id === customerId);
  if (!customer) return;

  document.getElementById("cd-name").innerText = customer.name;
  document.getElementById("cd-contact").innerText = `${customer.phone || 'No phone'} • ${customer.email || 'No email'}`;
  document.getElementById("cd-balance").innerText = `$${Number(customer.outstanding_balance || 0).toFixed(2)}`;

  // Find customer's sales history
  const customerSales = store.sales.filter(s => s.customer_id === customerId || s.customer_name === customer.name);
  document.getElementById("cd-order-count").innerText = `${customerSales.length} orders`;

  const listContainer = document.getElementById("cd-purchase-list");
  if (customerSales.length === 0) {
    listContainer.innerHTML = `<p class="text-xs text-slate-400 py-4 text-center">No purchases recorded for this customer yet.</p>`;
  } else {
    listContainer.innerHTML = customerSales.map(s => `
      <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
        <div>
          <span class="font-bold text-slate-800">$${Number(s.total_amount || 0).toFixed(2)}</span>
          <span class="text-slate-400 text-[10px] ml-2">${s.date || ''}</span>
          <p class="text-[10px] text-slate-500">Method: ${s.payment_method} | Paid: $${Number(s.paid_amount || 0).toFixed(2)}</p>
        </div>
        <span class="text-[10px] font-semibold px-2 py-0.5 rounded ${Number(s.pending_amount || 0) > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}">
          ${Number(s.pending_amount || 0) > 0 ? `Due: $${Number(s.pending_amount).toFixed(2)}` : 'Paid'}
        </span>
      </div>
    `).join("");
  }

  const modal = document.getElementById("modal-customer-detail");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

// ================= SALES & BILLING MANAGEMENT =================

function populateSaleCustomersDropdown() {
  const select = document.getElementById("sale-customer-id");
  select.innerHTML = `<option value="">Select Customer</option>` + store.customers.map(c => `
    <option value="${c.id}">${escapeHtml(c.name)} (${c.phone || 'No phone'})</option>
  `).join("");
}

function addSaleLineItem(selectedProductId = "", qty = 1) {
  const container = document.getElementById("sale-items-container");
  const itemIndex = container.children.length;

  const itemDiv = document.createElement("div");
  itemDiv.className = "flex items-center gap-2 sale-line-item";
  itemDiv.innerHTML = `
    <select class="sale-item-product flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs outline-none bg-white" onchange="calculateSaleTotal()">
      <option value="">Select Product</option>
      ${store.products.map(p => `
        <option value="${p.id}" data-price="${p.selling_price || 0}" data-stock="${p.stock || 0}" ${p.id === selectedProductId ? 'selected' : ''}>
          ${escapeHtml(p.name)} ($${Number(p.selling_price || 0).toFixed(2)}) [Stock: ${p.stock}]
        </option>
      `).join("")}
    </select>
    <input type="number" min="1" value="${qty}" class="sale-item-qty w-16 px-2 py-1.5 rounded-lg border border-slate-200 text-xs outline-none text-center bg-white" placeholder="Qty" oninput="calculateSaleTotal()">
    <span class="sale-item-subtotal text-xs font-bold text-slate-800 w-16 text-right">$0.00</span>
    <button type="button" onclick="this.parentElement.remove(); calculateSaleTotal();" class="text-rose-400 hover:text-rose-600 font-bold px-1.5 text-sm">&times;</button>
  `;

  container.appendChild(itemDiv);
  calculateSaleTotal();
}

function calculateSaleTotal() {
  const lineItems = document.querySelectorAll(".sale-line-item");
  let grandTotal = 0;

  lineItems.forEach(line => {
    const productSelect = line.querySelector(".sale-item-product");
    const qtyInput = line.querySelector(".sale-item-qty");
    const subtotalSpan = line.querySelector(".sale-item-subtotal");

    const selectedOption = productSelect.options[productSelect.selectedIndex];
    const price = selectedOption ? parseFloat(selectedOption.getAttribute("data-price") || 0) : 0;
    const qty = parseInt(qtyInput.value, 10) || 0;

    const subtotal = price * qty;
    grandTotal += subtotal;
    subtotalSpan.innerText = `$${subtotal.toFixed(2)}`;
  });

  document.getElementById("sale-calc-total").innerText = `$${grandTotal.toFixed(2)}`;
  document.getElementById("sale-paid-amount").value = grandTotal.toFixed(2);
  calculateSaleBalance();
}

function calculateSaleBalance() {
  const totalText = document.getElementById("sale-calc-total").innerText.replace("$", "");
  const total = parseFloat(totalText) || 0;
  const paid = parseFloat(document.getElementById("sale-paid-amount").value) || 0;
  const pending = Math.max(0, total - paid);

  document.getElementById("sale-pending-amount").value = pending.toFixed(2);
}

async function saveSale(e) {
  e.preventDefault();
  const customerId = document.getElementById("sale-customer-id").value;
  const saleDate = document.getElementById("sale-date").value;
  const paymentMethod = document.getElementById("sale-payment-method").value;
  const paidAmount = parseFloat(document.getElementById("sale-paid-amount").value) || 0;
  const submitBtn = document.getElementById("sale-submit-btn");

  const customer = store.customers.find(c => c.id === customerId);
  if (!customer) {
    showToast("Please choose a valid customer", "error");
    return;
  }

  // Parse items
  const lineItems = document.querySelectorAll(".sale-line-item");
  const items = [];
  let grandTotal = 0;
  let stockError = null;

  lineItems.forEach(line => {
    const productSelect = line.querySelector(".sale-item-product");
    const qtyInput = line.querySelector(".sale-item-qty");
    const selectedOption = productSelect.options[productSelect.selectedIndex];

    if (productSelect.value) {
      const prodId = productSelect.value;
      const prod = store.products.find(p => p.id === prodId);
      const qty = parseInt(qtyInput.value, 10) || 1;
      const price = parseFloat(selectedOption.getAttribute("data-price") || 0);

      // Verify stock
      if (prod && Number(prod.stock || 0) < qty) {
        stockError = `Insufficient stock for "${prod.name}". Available: ${prod.stock}, required: ${qty}`;
      }

      const lineTotal = price * qty;
      grandTotal += lineTotal;

      items.push({
        product_id: prodId,
        product_name: prod ? prod.name : "Product",
        price,
        quantity: qty,
        subtotal: lineTotal
      });
    }
  });

  if (items.length === 0) {
    showToast("Please add at least one product item", "error");
    return;
  }

  if (stockError) {
    showToast(stockError, "error");
    return;
  }

  const pendingAmount = Math.max(0, grandTotal - paidAmount);

  submitBtn.disabled = true;
  submitBtn.innerText = "Processing sale...";

  try {
    // 1. Create Sale Record in backend
    const salePayload = {
      customer_id: customerId,
      customer_name: customer.name,
      items_json: JSON.stringify(items),
      total_amount: grandTotal,
      paid_amount: paidAmount,
      pending_amount: pendingAmount,
      payment_method: paymentMethod,
      date: saleDate
    };

    const createdSale = await createRecord("sales", salePayload);
    store.sales.unshift(createdSale);

    // 2. Automatically reduce product stocks in backend
    for (const item of items) {
      const prod = store.products.find(p => p.id === item.product_id);
      if (prod) {
        const updatedStock = Math.max(0, Number(prod.stock || 0) - item.quantity);
        prod.stock = updatedStock;
        await updateRecord(prod.id, { stock: updatedStock });
      }
    }

    // 3. Update customer outstanding balance if balance pending
    if (pendingAmount > 0) {
      const updatedBalance = Number(customer.outstanding_balance || 0) + pendingAmount;
      customer.outstanding_balance = updatedBalance;
      await updateRecord(customer.id, { outstanding_balance: updatedBalance });
    }

    showToast("Sale completed and stock deducted successfully!", "success");
    closeModal("sale");
    recalculateDashboardAndActivities();
    renderSalesTable();
    renderProducts();
    renderCustomers();
    renderReports();
  } catch (err) {
    showToast("Sale error: " + err.message, "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = "Confirm & Save Sale";
  }
}

function renderSalesTable(filterText = "") {
  const tbody = document.getElementById("sales-table-body");
  let list = store.sales;

  if (filterText) {
    const q = filterText.toLowerCase();
    list = list.filter(s => (s.customer_name && s.customer_name.toLowerCase().includes(q)) || (s.payment_method && s.payment_method.toLowerCase().includes(q)) || (s.date && s.date.includes(q)));
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-slate-400">No sale records logged yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(s => {
    let items = [];
    try {
      items = JSON.parse(s.items_json || "[]");
    } catch {
      items = [];
    }
    const itemsDescription = items.map(i => `${i.product_name} (${i.quantity}x)`).join(", ");
    const isPending = Number(s.pending_amount || 0) > 0;

    return `
      <tr class="hover:bg-slate-50/70 transition">
        <td class="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">${s.date || 'N/A'}</td>
        <td class="py-3 px-4 font-bold text-slate-900">${escapeHtml(s.customer_name)}</td>
        <td class="py-3 px-4 text-xs text-slate-600 max-w-xs truncate" title="${escapeHtml(itemsDescription)}">${escapeHtml(itemsDescription || 'Various Items')}</td>
        <td class="py-3 px-4 font-extrabold text-slate-900">$${Number(s.total_amount || 0).toFixed(2)}</td>
        <td class="py-3 px-4">
          <span class="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">${escapeHtml(s.payment_method)}</span>
        </td>
        <td class="py-3 px-4">
          <span class="text-xs font-bold ${isPending ? 'text-rose-600' : 'text-emerald-600'}">
            ${isPending ? `Due $${Number(s.pending_amount).toFixed(2)}` : 'Paid'}
          </span>
        </td>
        <td class="py-3 px-4 text-right">
          <button onclick="confirmDeleteSale('${s.id}')" class="text-rose-500 hover:text-rose-700 text-xs font-semibold">Delete</button>
        </td>
      </tr>
    `;
  }).join("");
}

function filterSales() {
  const query = document.getElementById("sales-search-input").value;
  renderSalesTable(query);
}

async function confirmDeleteSale(saleId) {
  if (confirm("Delete this sale record? Note: This will not re-add deducted stock.")) {
    try {
      await deleteRecord(saleId);
      store.sales = store.sales.filter(s => s.id !== saleId);
      showToast("Sale record removed", "info");
      recalculateDashboardAndActivities();
      renderSalesTable();
      renderReports();
    } catch (err) {
      showToast("Error deleting sale: " + err.message, "error");
    }
  }
}

// ================= EXPENSE MANAGEMENT =================

function renderExpenses(filterText = "") {
  const container = document.getElementById("expenses-list");
  let list = store.expenses;

  if (filterText) {
    const q = filterText.toLowerCase();
    list = list.filter(e => (e.title && e.title.toLowerCase().includes(q)) || (e.category && e.category.toLowerCase().includes(q)));
  }

  if (list.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-16 text-center bg-white rounded-2xl border border-slate-200/80 p-8">
        <div class="w-12 h-12 mx-auto rounded-full bg-rose-50 text-rose-600 flex items-center justify-center text-xl mb-3">🧾</div>
        <h4 class="text-sm font-bold text-slate-800">No Expenses Recorded</h4>
        <p class="text-xs text-slate-500 mt-1 max-w-xs mx-auto">Track overheads, shop bills, supplier payments, and photograph receipt slips.</p>
        <button onclick="openModal('expense')" class="mt-4 px-4 py-2 bg-rose-600 text-white text-xs font-bold rounded-xl shadow-xs">Record Expense</button>
      </div>`;
    return;
  }

  container.innerHTML = list.map(e => `
    <div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between">
      <div>
        <div class="flex items-start justify-between gap-2 mb-2">
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${escapeHtml(e.category)}</span>
            <h4 class="font-bold text-slate-900 text-sm">${escapeHtml(e.title)}</h4>
          </div>
          <span class="text-base font-black text-rose-600">-$${Number(e.amount || 0).toFixed(2)}</span>
        </div>

        <p class="text-xs text-slate-500 line-clamp-2 my-2">${escapeHtml(e.notes || 'No notes added')}</p>

        <!-- Receipt preview if image attached -->
        ${e.receipt_image_id ? `
          <div class="mt-2 flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 cursor-pointer" onclick="viewReceiptImage('${e.receipt_image_id}', '${escapeHtml(e.title)}')">
            <img id="exp-img-${e.id}" class="w-10 h-10 object-cover rounded-lg bg-slate-200" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' fill='none' stroke='%2394a3b8' viewBox='0 0 24 24'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14'/%3E%3C/svg%3E" alt="Receipt">
            <div class="truncate">
              <span class="text-xs font-bold text-slate-800">Attached Receipt</span>
              <p class="text-[10px] text-teal-600">Click to view full voucher</p>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
        <span>${e.date || ''}</span>
        <div class="flex items-center gap-2">
          <button onclick="confirmDeleteExpense('${e.id}')" class="text-rose-500 hover:text-rose-700 font-semibold">Delete</button>
        </div>
      </div>
    </div>
  `).join("");

  // Resolve receipt images
  list.forEach(e => {
    if (e.receipt_image_id) {
      getAuthenticatedImageUrl(e.receipt_image_id).then(url => {
        const imgEl = document.getElementById(`exp-img-${e.id}`);
        if (imgEl && url) imgEl.src = url;
      });
    }
  });
}

function filterExpenses() {
  const query = document.getElementById("expense-search-input").value;
  renderExpenses(query);
}

async function saveExpense(e) {
  e.preventDefault();
  const id = document.getElementById("expense-id").value;
  const existingReceiptId = document.getElementById("expense-receipt-id").value;
  const title = document.getElementById("expense-title").value.trim();
  const category = document.getElementById("expense-category").value;
  const amount = parseFloat(document.getElementById("expense-amount").value) || 0;
  const date = document.getElementById("expense-date").value;
  const notes = document.getElementById("expense-notes").value.trim();
  const submitBtn = document.getElementById("expense-submit-btn");

  submitBtn.disabled = true;
  submitBtn.innerText = "Saving...";

  try {
    let finalReceiptId = existingReceiptId;

    if (pendingExpenseReceiptBlob) {
      submitBtn.innerText = "Uploading receipt...";
      finalReceiptId = await uploadToImageWorker(pendingExpenseReceiptBlob, `receipt_${Date.now()}.jpg`);
    }

    const payload = {
      title,
      category,
      amount,
      date,
      notes,
      receipt_image_id: finalReceiptId || ""
    };

    if (id) {
      await updateRecord(id, payload);
      const index = store.expenses.findIndex(exp => exp.id === id);
      if (index !== -1) store.expenses[index] = { ...store.expenses[index], ...payload };
      showToast("Expense updated", "success");
    } else {
      const created = await createRecord("expenses", payload);
      store.expenses.unshift(created);
      showToast("Expense logged successfully", "success");
    }

    closeModal("expense");
    recalculateDashboardAndActivities();
    renderExpenses();
    renderReports();
  } catch (err) {
    showToast("Error saving expense: " + err.message, "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = "Save Expense";
  }
}

async function confirmDeleteExpense(expenseId) {
  const expense = store.expenses.find(e => e.id === expenseId);
  if (!expense) return;

  if (confirm(`Delete expense "${expense.title}"?`)) {
    try {
      await deleteRecord(expenseId);
      if (expense.receipt_image_id) {
        deleteImageFromWorker(expense.receipt_image_id);
      }
      store.expenses = store.expenses.filter(e => e.id !== expenseId);
      showToast("Expense deleted", "info");
      recalculateDashboardAndActivities();
      renderExpenses();
      renderReports();
    } catch (err) {
      showToast("Delete failed: " + err.message, "error");
    }
  }
}

function viewReceiptImage(imageId, title) {
  if (!imageId) return;
  getAuthenticatedImageUrl(imageId).then(url => {
    if (url) {
      document.getElementById("viewer-full-image").src = url;
      document.getElementById("viewer-full-caption").innerText = title || "Expense Receipt";
      const viewer = document.getElementById("modal-image-viewer");
      viewer.classList.remove("hidden");
      viewer.classList.add("flex");
    }
  });
}

// ================= BUSINESS GALLERY =================

function renderGallery() {
  const container = document.getElementById("gallery-grid");

  if (store.gallery.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-16 text-center bg-white rounded-2xl border border-slate-200/80 p-8">
        <div class="w-12 h-12 mx-auto rounded-full bg-teal-50 text-teal-600 flex items-center justify-center text-xl mb-3">🖼</div>
        <h4 class="text-sm font-bold text-slate-800">Your Business Gallery is Empty</h4>
        <p class="text-xs text-slate-500 mt-1 max-w-xs mx-auto">Upload pictures of your storefront, certifications, showroom and products.</p>
        <button onclick="openModal('gallery')" class="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl shadow-xs">Upload First Photo</button>
      </div>`;
    return;
  }

  container.innerHTML = store.gallery.map(item => `
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-md transition overflow-hidden flex flex-col justify-between group">
      <div>
        <div class="w-full h-48 bg-slate-100 overflow-hidden relative cursor-pointer" onclick="viewGalleryImage('${item.image_id}', '${escapeHtml(item.title)}')">
          <img id="gal-img-${item.id}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100' fill='none' stroke='%2394a3b8' viewBox='0 0 24 24'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z'/%3E%3C/svg%3E" alt="${escapeHtml(item.title)}">
        </div>
        <div class="p-3.5">
          <h4 class="font-bold text-slate-900 text-sm truncate">${escapeHtml(item.title)}</h4>
          <p class="text-xs text-slate-500 line-clamp-2 mt-1">${escapeHtml(item.description || 'No caption')}</p>
        </div>
      </div>
      <div class="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
        <span class="text-[10px] text-slate-400">${item.date || ''}</span>
        <button onclick="confirmDeleteGallery('${item.id}')" class="text-rose-500 hover:text-rose-700 text-xs font-semibold">Delete</button>
      </div>
    </div>
  `).join("");

  store.gallery.forEach(item => {
    if (item.image_id) {
      getAuthenticatedImageUrl(item.image_id).then(url => {
        const img = document.getElementById(`gal-img-${item.id}`);
        if (img && url) img.src = url;
      });
    }
  });
}

async function saveGalleryImage(e) {
  e.preventDefault();
  const title = document.getElementById("gallery-title").value.trim();
  const description = document.getElementById("gallery-description").value.trim();
  const submitBtn = document.getElementById("gallery-submit-btn");

  if (!pendingGalleryImageBlob) {
    showToast("Please choose an image file to upload", "error");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerText = "Uploading to Cloud...";

  try {
    const imageId = await uploadToImageWorker(pendingGalleryImageBlob, `gallery_${Date.now()}.jpg`);

    const payload = {
      title,
      description,
      image_id: imageId,
      date: new Date().toISOString().split("T")[0]
    };

    const created = await createRecord("gallery", payload);
    store.gallery.unshift(created);

    showToast("Photo added to gallery!", "success");
    closeModal("gallery");
    renderGallery();
  } catch (err) {
    showToast("Upload error: " + err.message, "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerText = "Save Photo";
  }
}

async function confirmDeleteGallery(galleryId) {
  const item = store.gallery.find(g => g.id === galleryId);
  if (!item) return;

  if (confirm(`Delete "${item.title}" from gallery?`)) {
    try {
      await deleteRecord(galleryId);
      if (item.image_id) {
        deleteImageFromWorker(item.image_id);
      }
      store.gallery = store.gallery.filter(g => g.id !== galleryId);
      showToast("Image removed from gallery", "info");
      renderGallery();
    } catch (err) {
      showToast("Delete failed: " + err.message, "error");
    }
  }
}

function viewGalleryImage(imageId, title) {
  if (!imageId) return;
  getAuthenticatedImageUrl(imageId).then(url => {
    if (url) {
      document.getElementById("viewer-full-image").src = url;
      document.getElementById("viewer-full-caption").innerText = title || "Business Gallery";
      const viewer = document.getElementById("modal-image-viewer");
      viewer.classList.remove("hidden");
      viewer.classList.add("flex");
    }
  });
}

// ================= REPORTS & ANALYTICS =================

function renderReports() {
  const totalRev = store.sales.reduce((acc, s) => acc + Number(s.total_amount || 0), 0);
  const totalExp = store.expenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const net = totalRev - totalExp;
  const totalPendingCredit = store.customers.reduce((acc, c) => acc + Number(c.outstanding_balance || 0), 0);

  document.getElementById("report-total-revenue").innerText = `$${totalRev.toFixed(2)}`;
  document.getElementById("report-sales-count").innerText = `${store.sales.length} Total Invoices`;

  document.getElementById("report-total-expenses").innerText = `$${totalExp.toFixed(2)}`;
  document.getElementById("report-expense-count").innerText = `${store.expenses.length} Expense Slips`;

  document.getElementById("report-net-balance").innerText = `$${net.toFixed(2)}`;
  document.getElementById("report-total-outstanding").innerText = `Total customer credit: $${totalPendingCredit.toFixed(2)}`;

  // Inventory valuation report
  let totalStockValue = 0;
  const stockTable = document.getElementById("report-stock-table");

  if (store.products.length === 0) {
    stockTable.innerHTML = `<p class="text-xs text-slate-400 py-4 text-center">No inventory records available.</p>`;
  } else {
    stockTable.innerHTML = store.products.map(p => {
      const stock = Number(p.stock || 0);
      const buyPrice = Number(p.purchase_price || 0);
      const value = stock * buyPrice;
      totalStockValue += value;

      return `
        <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
          <div>
            <p class="font-bold text-slate-800">${escapeHtml(p.name)}</p>
            <span class="text-[10px] text-slate-400">${stock} units @ $${buyPrice.toFixed(2)} buy</span>
          </div>
          <span class="font-extrabold text-slate-900">$${value.toFixed(2)}</span>
        </div>
      `;
    }).join("");
  }

  document.getElementById("report-inventory-value").innerText = `$${totalStockValue.toFixed(2)} Total Worth`;

  // Receivables breakdown
  const debtors = store.customers.filter(c => Number(c.outstanding_balance || 0) > 0);
  const recList = document.getElementById("report-receivables-list");

  if (debtors.length === 0) {
    recList.innerHTML = `<p class="text-xs text-emerald-600 font-medium py-4 text-center">✓ Zero outstanding customer receivables!</p>`;
  } else {
    recList.innerHTML = debtors.map(c => `
      <div class="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/70 border border-rose-100 text-xs">
        <div>
          <p class="font-bold text-slate-900">${escapeHtml(c.name)}</p>
          <span class="text-[10px] text-slate-500">${escapeHtml(c.phone || 'No phone')}</span>
        </div>
        <span class="font-extrabold text-rose-600">$${Number(c.outstanding_balance).toFixed(2)}</span>
      </div>
    `).join("");
  }

  document.getElementById("report-receivables-total").innerText = `$${totalPendingCredit.toFixed(2)} Pending`;
}

// ================= MODAL CONTROLLERS & NAVIGATION =================

function openModal(type) {
  if (type === "product") {
    // Reset product form if opening in add mode
    const idInput = document.getElementById("product-id");
    if (!idInput.value) {
      document.getElementById("modal-product-title").innerText = "Add New Product";
      document.getElementById("form-product").reset();
      removeProductImage();
    }
    const modal = document.getElementById("modal-product");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  } else if (type === "customer") {
    const idInput = document.getElementById("customer-id");
    if (!idInput.value) {
      document.getElementById("modal-customer-title").innerText = "Add Customer";
      document.getElementById("form-customer").reset();
    }
    const modal = document.getElementById("modal-customer");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  } else if (type === "sale") {
    document.getElementById("form-sale").reset();
    populateSaleCustomersDropdown();
    document.getElementById("sale-items-container").innerHTML = "";
    document.getElementById("sale-date").value = new Date().toISOString().split("T")[0];
    addSaleLineItem();
    const modal = document.getElementById("modal-sale");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  } else if (type === "expense") {
    document.getElementById("form-expense").reset();
    document.getElementById("expense-id").value = "";
    document.getElementById("expense-date").value = new Date().toISOString().split("T")[0];
    removeExpenseReceipt();
    const modal = document.getElementById("modal-expense");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  } else if (type === "gallery") {
    document.getElementById("form-gallery").reset();
    document.getElementById("gallery-id").value = "";
    pendingGalleryImageBlob = null;
    document.getElementById("gallery-preview-container").classList.add("hidden");
    const modal = document.getElementById("modal-gallery");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }
}

function closeModal(type) {
  const modal = document.getElementById(`modal-${type}`);
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }
  // Clear IDs
  if (type === "product") document.getElementById("product-id").value = "";
  if (type === "customer") document.getElementById("customer-id").value = "";
  if (type === "expense") document.getElementById("expense-id").value = "";
  if (type === "gallery") document.getElementById("gallery-id").value = "";
}

function closeImageViewer() {
  const viewer = document.getElementById("modal-image-viewer");
  viewer.classList.add("hidden");
  viewer.classList.remove("flex");
}

function navigateView(viewName) {
  const views = ["dashboard", "products", "customers", "sales", "expenses", "gallery", "reports"];

  views.forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) {
      if (v === viewName) {
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    }
  });

  // Update Nav links highlight (Desktop)
  document.querySelectorAll(".nav-item").forEach(btn => {
    if (btn.getAttribute("data-nav") === viewName) {
      btn.classList.add("active-nav");
      btn.classList.remove("text-slate-300");
    } else {
      btn.classList.remove("active-nav");
      btn.classList.add("text-slate-300");
    }
  });

  // Update Mobile bottom nav highlight
  document.querySelectorAll(".mobile-nav-btn").forEach(btn => {
    if (btn.getAttribute("data-nav") === viewName) {
      btn.classList.add("text-teal-600");
      btn.classList.remove("text-slate-400");
    } else {
      btn.classList.remove("text-teal-600");
      btn.classList.add("text-slate-400");
    }
  });

  // Update titles
  const titles = {
    dashboard: "Dashboard Overview",
    products: "Product Catalog & Inventory",
    customers: "Customer Accounts & Ledger",
    sales: "Sales & Invoicing Register",
    expenses: "Business Expenses & Receipts",
    gallery: "Business Media Gallery",
    reports: "Financial & Stock Reports"
  };

  const desktopTitle = document.getElementById("desktop-view-title");
  const mobileTitle = document.getElementById("mobile-view-title");

  if (desktopTitle) desktopTitle.innerText = titles[viewName] || "SimpleBiz";
  if (mobileTitle) mobileTitle.innerText = titles[viewName] || "SimpleBiz";
}

// ================= UTILITIES & TOAST =================

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `pointer-events-auto p-4 rounded-xl shadow-lg border text-sm font-semibold flex items-center justify-between toast-enter ${
    type === "error"
      ? "bg-rose-50 border-rose-200 text-rose-800"
      : type === "success"
      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
      : "bg-slate-900 border-slate-800 text-white"
  }`;

  toast.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <button onclick="this.parentElement.remove()" class="ml-3 font-bold opacity-60 hover:opacity-100">&times;</button>
  `;

  container.appendChild(toast);
  requestAnimationFrame(() => {
    toast.classList.remove("toast-enter");
    toast.classList.add("toast-show");
  });

  setTimeout(() => {
    toast.classList.remove("toast-show");
    toast.classList.add("toast-leave");
    setTimeout(() => toast.remove(), 250);
  }, 4000);
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}