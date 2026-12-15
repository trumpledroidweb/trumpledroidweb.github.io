/**
 * staffcustmgr - Staff & Customer Management Web Application
 * Features: Owner/User vs. Staff role isolation, Private Image Worker (<200KB upload/stream),
 * local offline calculation logic, deterministic CRUD operations via TrumpleDroid API.
 */

// Application Constants
const API_BASE_URL = "https://trumpledroid-api.cloudbeta28624.workers.dev";
const IMAGE_WORKER_URL = "https://trumpledroid-image.cloudbeta28624.workers.dev";
const MAX_IMAGE_BYTES = 204800; // Strictly 200 KB max limit
const COLLECTION_CUSTOMERS = "customers";

// Global Runtime State
const state = {
  appId: "staffcustmgr",
  token: localStorage.getItem("staffcustmgr_token") || null,
  user: JSON.parse(localStorage.getItem("staffcustmgr_user") || "null"),
  customers: [],
  staffList: [],
  activeTab: "customers", // "customers" | "staff"
  // Image cache: Map of photo_id -> blob object URL
  blobCache: new Map(),
  // Pending image for customer modal: { file, dataUrl, compressedBlob, isRemoved }
  modalImageState: null
};

// Initialize Application Lifecycle
document.addEventListener("DOMContentLoaded", async () => {
  await loadAppMeta();
  setupEventListeners();
  checkAuthSession();
});

/**
 * Read app-meta.json dynamically at runtime to bind app_id
 */
async function loadAppMeta() {
  try {
    const res = await fetch("app-meta.json");
    if (res.ok) {
      const meta = await res.json();
      if (meta && meta.app_name) {
        state.appId = meta.app_name.toLowerCase().replace(/[^a-z0-9]/g, "");
      }
    }
  } catch (err) {
    console.warn("Could not read app-meta.json, using fallback app_id:", state.appId);
  }
}

/**
 * Toast Notifications
 */
function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  const bgColors = {
    success: "bg-emerald-900/90 border-emerald-500/50 text-emerald-200",
    error: "bg-rose-900/90 border-rose-500/50 text-rose-200",
    info: "bg-indigo-900/90 border-indigo-500/50 text-indigo-200",
    warning: "bg-amber-900/90 border-amber-500/50 text-amber-200"
  };

  toast.className = `p-3.5 rounded-xl border text-xs shadow-xl backdrop-blur-md flex items-center justify-between gap-3 pointer-events-auto transition-all transform duration-200 ${bgColors[type] || bgColors.info}`;
  toast.innerHTML = `
    <div class="flex items-center gap-2">
      <span>${escapeHtml(message)}</span>
    </div>
    <button class="text-white/60 hover:text-white text-xs cursor-pointer ml-2">&times;</button>
  `;

  toast.querySelector("button").onclick = () => toast.remove();
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("opacity-0", "translate-x-4");
    setTimeout(() => toast.remove(), 250);
  }, 4500);
}

/**
 * Escape HTML safe helper
 */
function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Setup Event Listeners
 */
function setupEventListeners() {
  // Auth Form Tabs
  document.getElementById("tab-login").onclick = () => switchAuthTab("login");
  document.getElementById("tab-register").onclick = () => switchAuthTab("register");
  document.getElementById("tab-forgot").onclick = () => switchAuthTab("forgot");
  document.getElementById("btn-quick-forgot").onclick = () => switchAuthTab("forgot");

  // Auth Submissions
  document.getElementById("form-login").onsubmit = handleLogin;
  document.getElementById("form-register").onsubmit = handleRegister;
  document.getElementById("form-request-otp").onsubmit = handleRequestOTP;
  document.getElementById("form-reset-password").onsubmit = handleResetPassword;
  document.getElementById("btn-logout").onclick = handleLogout;

  // Navigation Tab Switching
  document.getElementById("nav-tab-customers").onclick = () => switchWorkspaceTab("customers");
  document.getElementById("nav-tab-staff").onclick = () => switchWorkspaceTab("staff");

  // Customer Management Events
  document.getElementById("btn-open-create-customer").onclick = () => openCustomerModal();
  document.getElementById("btn-close-cust-modal").onclick = closeCustomerModal;
  document.getElementById("btn-cancel-cust").onclick = closeCustomerModal;
  document.getElementById("form-customer-modal").onsubmit = handleSaveCustomer;
  document.getElementById("btn-refresh-data").onclick = refreshAllData;

  // Photo Input in Customer Modal
  document.getElementById("cust-photo-input").onchange = handlePhotoSelected;
  document.getElementById("btn-remove-photo").onclick = handlePhotoRemove;

  // Staff Management Events (Owner only)
  document.getElementById("btn-open-create-staff").onclick = () => openStaffModal();
  document.getElementById("btn-banner-add-staff").onclick = () => openStaffModal();
  document.getElementById("btn-close-staff-modal").onclick = closeStaffModal;
  document.getElementById("btn-cancel-staff").onclick = closeStaffModal;
  document.getElementById("form-create-staff").onsubmit = handleCreateStaff;

  // Search & Filter Listeners
  document.getElementById("cust-search-input").oninput = renderCustomers;
  document.getElementById("cust-status-filter").onchange = renderCustomers;
  document.getElementById("cust-creator-filter").onchange = renderCustomers;
}

/**
 * Switch Auth Tabs
 */
function switchAuthTab(tab) {
  const loginTab = document.getElementById("tab-login");
  const regTab = document.getElementById("tab-register");
  const forgotTab = document.getElementById("tab-forgot");
  const loginForm = document.getElementById("form-login");
  const regForm = document.getElementById("form-register");
  const forgotForm = document.getElementById("form-forgot");

  loginTab.className = "flex-1 pb-3 text-sm font-semibold text-slate-400 border-b-2 border-transparent hover:text-slate-200 text-center transition cursor-pointer";
  regTab.className = "flex-1 pb-3 text-sm font-semibold text-slate-400 border-b-2 border-transparent hover:text-slate-200 text-center transition cursor-pointer";
  forgotTab.className = "flex-1 pb-3 text-sm font-semibold text-slate-400 border-b-2 border-transparent hover:text-slate-200 text-center transition cursor-pointer";

  loginForm.classList.add("hidden");
  regForm.classList.add("hidden");
  forgotForm.classList.add("hidden");

  if (tab === "login") {
    loginTab.className = "flex-1 pb-3 text-sm font-semibold text-indigo-400 border-b-2 border-indigo-500 text-center transition cursor-pointer";
    loginForm.classList.remove("hidden");
  } else if (tab === "register") {
    regTab.className = "flex-1 pb-3 text-sm font-semibold text-indigo-400 border-b-2 border-indigo-500 text-center transition cursor-pointer";
    regForm.classList.remove("hidden");
  } else {
    forgotTab.className = "flex-1 pb-3 text-sm font-semibold text-indigo-400 border-b-2 border-indigo-500 text-center transition cursor-pointer";
    forgotForm.classList.remove("hidden");
  }
}

/**
 * Check User Session
 */
function checkAuthSession() {
  const authSection = document.getElementById("auth-section");
  const workspaceSection = document.getElementById("app-workspace");
  const navUserPanel = document.getElementById("nav-user-panel");

  if (state.token && state.user) {
    authSection.classList.add("hidden");
    workspaceSection.classList.remove("hidden");
    navUserPanel.classList.remove("hidden");

    // Populate user profile info in navbar
    const userName = state.user.name || state.user.email.split("@")[0];
    const userRole = state.user.role === "staff" ? "staff" : "owner";

    document.getElementById("nav-user-name").textContent = userName;
    document.getElementById("nav-user-email").textContent = state.user.email;

    const badge = document.getElementById("nav-user-role-badge");
    if (userRole === "staff") {
      badge.textContent = "STAFF";
      badge.className = "inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-violet-500/10 text-violet-400 border border-violet-500/20";
    } else {
      badge.textContent = "OWNER";
      badge.className = "inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/20";
    }

    // Role-based UI gating: Hide Staff Management if logged in as staff
    applyRoleGating(userRole);

    // Load Data
    refreshAllData();
  } else {
    authSection.classList.remove("hidden");
    workspaceSection.classList.add("hidden");
    navUserPanel.classList.add("hidden");
    revokeAllCachedBlobs();
  }
}

/**
 * Apply Role Scoping & UI Restrictions
 */
function applyRoleGating(role) {
  const navStaffTab = document.getElementById("nav-tab-staff");
  const btnCreateStaff = document.getElementById("btn-open-create-staff");
  const statCardStaff = document.getElementById("stat-card-staff");
  const statRoleScopeNote = document.getElementById("stat-role-scope-note");

  if (role === "staff") {
    // STAFF RESTRICTIONS:
    // Staff MUST NOT be given UI or API calls to create, list, or delete staff
    navStaffTab.classList.add("hidden");
    btnCreateStaff.classList.add("hidden");
    statCardStaff.classList.add("hidden");
    statRoleScopeNote.textContent = "Self-Managed Records Only";
    // Force active tab to customers if currently on staff
    if (state.activeTab === "staff") {
      switchWorkspaceTab("customers");
    }
  } else {
    // OWNER PRIVILEGES:
    navStaffTab.classList.remove("hidden");
    btnCreateStaff.classList.remove("hidden");
    statCardStaff.classList.remove("hidden");
    statRoleScopeNote.textContent = "Full Organization View";
  }
}

/**
 * Switch Workspace Navigation Tabs
 */
function switchWorkspaceTab(tab) {
  state.activeTab = tab;
  const tabCust = document.getElementById("nav-tab-customers");
  const tabStaff = document.getElementById("nav-tab-staff");
  const viewCust = document.getElementById("view-customers");
  const viewStaff = document.getElementById("view-staff");
  const btnCust = document.getElementById("btn-open-create-customer");
  const btnStaff = document.getElementById("btn-open-create-staff");

  if (tab === "customers") {
    tabCust.className = "px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 text-white shadow-sm flex items-center gap-2 cursor-pointer transition";
    tabStaff.className = "px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700/80 border border-slate-700/60 flex items-center gap-2 cursor-pointer transition";
    viewCust.classList.remove("hidden");
    viewStaff.classList.add("hidden");
    btnCust.classList.remove("hidden");
    btnStaff.classList.add("hidden");
  } else {
    // Safety check for staff access
    if (state.user && state.user.role === "staff") {
      showToast("Access denied: Staff members cannot view staff governance", "error");
      return;
    }
    tabStaff.className = "px-4 py-2 rounded-lg text-sm font-semibold bg-violet-600 text-white shadow-sm flex items-center gap-2 cursor-pointer transition";
    tabCust.className = "px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700/80 border border-slate-700/60 flex items-center gap-2 cursor-pointer transition";
    viewStaff.classList.remove("hidden");
    viewCust.classList.add("hidden");
    btnCust.classList.add("hidden");
    btnStaff.classList.remove("hidden");
    loadStaffList();
  }
}

/**
 * Refresh All Data
 */
async function refreshAllData() {
  await loadCustomerRecords();
  if (state.user && state.user.role !== "staff") {
    await loadStaffList();
  }
}

/**
 * ==========================================================
 * AUTHENTICATION LOGIC
 * ==========================================================
 */

/**
 * Owner Register Flow
 * CRITICAL RULE: POST /register does NOT return a token.
 * After registration succeeds, automatically call POST /login to obtain the token.
 */
async function handleRegister(e) {
  e.preventDefault();
  const email = document.getElementById("reg-email").value.trim();
  const password = document.getElementById("reg-password").value;
  const submitBtn = document.getElementById("btn-submit-register");

  if (!email || !password) {
    showToast("Please provide both email and password", "warning");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerHTML = `<span>Creating Account...</span>`;

  try {
    const regRes = await fetch(`${API_BASE_URL}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: state.appId,
        email,
        password
      })
    });

    const regData = await regRes.json();
    if (!regRes.ok || !regData.success) {
      throw new Error(regData.error || regData.message || "Registration failed");
    }

    showToast("Account created successfully! Signing in...", "success");

    // Automatically call POST /login with the same credentials
    await performLogin(email, password);
  } catch (err) {
    showToast(err.message || "Registration request failed", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<span>Create Owner Account</span>`;
  }
}

/**
 * Unified Login Flow (Owner & Staff)
 */
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const submitBtn = document.getElementById("btn-submit-login");

  if (!email || !password) {
    showToast("Email and password are required", "warning");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerHTML = `<span>Authenticating...</span>`;

  try {
    await performLogin(email, password);
  } catch (err) {
    showToast(err.message || "Invalid email or password", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<span>Sign In to Dashboard</span>`;
  }
}

/**
 * Perform login request and parse token strictly from /login response
 */
async function performLogin(email, password) {
  const res = await fetch(`${API_BASE_URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      app_id: state.appId,
      email,
      password
    })
  });

  const data = await res.json();
  if (!res.ok || !data.token) {
    throw new Error(data.error || data.message || "Login failed. Check credentials.");
  }

  // Persist session
  state.token = data.token;
  state.user = data.user || { email, role: "owner" };
  localStorage.setItem("staffcustmgr_token", state.token);
  localStorage.setItem("staffcustmgr_user", JSON.stringify(state.user));

  showToast(`Welcome back, ${state.user.name || state.user.email}!`, "success");
  checkAuthSession();
}

/**
 * Request OTP for Password Reset
 */
async function handleRequestOTP(e) {
  e.preventDefault();
  const email = document.getElementById("otp-req-email").value.trim();
  const btn = document.getElementById("btn-send-otp");

  if (!email) {
    showToast("Enter account email to request OTP", "warning");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Sending...";

  try {
    const res = await fetch(`${API_BASE_URL}/request-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: state.appId,
        email
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || "Could not send OTP");
    }

    showToast("OTP sent to your email. Please check your inbox.", "success");
    document.getElementById("otp-reset-email").value = email;
  } catch (err) {
    showToast(err.message || "Failed to request OTP", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Send OTP";
  }
}

/**
 * Reset Password with OTP
 */
async function handleResetPassword(e) {
  e.preventDefault();
  const email = document.getElementById("otp-reset-email").value.trim();
  const otp = document.getElementById("otp-code").value.trim();
  const newPassword = document.getElementById("otp-new-pass").value;
  const btn = document.getElementById("btn-confirm-reset");

  if (!email || !otp || !newPassword) {
    showToast("All fields are required to reset password", "warning");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Resetting Password...";

  try {
    const res = await fetch(`${API_BASE_URL}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: state.appId,
        email,
        otp,
        new_password: newPassword
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || "Password reset failed");
    }

    showToast("Password updated successfully! Please sign in.", "success");
    switchAuthTab("login");
    document.getElementById("login-email").value = email;
  } catch (err) {
    showToast(err.message || "Reset failed", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Reset & Update Password";
  }
}

/**
 * Logout
 */
async function handleLogout() {
  if (state.token) {
    try {
      await fetch(`${API_BASE_URL}/logout`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${state.token}`
        }
      });
    } catch (e) {
      console.warn("Logout request failed silently", e);
    }
  }

  revokeAllCachedBlobs();
  state.token = null;
  state.user = null;
  state.customers = [];
  state.staffList = [];
  localStorage.removeItem("staffcustmgr_token");
  localStorage.removeItem("staffcustmgr_user");

  showToast("You have been signed out.", "info");
  checkAuthSession();
}

/**
 * ==========================================================
 * STAFF MANAGEMENT (OWNER ONLY)
 * Endpoints: POST /staff, GET /staff, DELETE /staff?id=<STAFF_ID>
 * ==========================================================
 */

/**
 * Open Create Staff Modal
 */
function openStaffModal() {
  if (state.user && state.user.role === "staff") {
    showToast("Access denied: Staff members cannot create staff accounts", "error");
    return;
  }
  document.getElementById("form-create-staff").reset();
  document.getElementById("modal-staff").classList.remove("hidden");
}

function closeStaffModal() {
  document.getElementById("modal-staff").classList.add("hidden");
}

/**
 * Create Staff Member
 * Note: app_id and user_admin_id are derived automatically on backend from owner's session.
 * Do NOT send app_id or user_admin_id.
 */
async function handleCreateStaff(e) {
  e.preventDefault();
  if (state.user && state.user.role === "staff") return;

  const name = document.getElementById("staff-name-input").value.trim();
  const email = document.getElementById("staff-email-input").value.trim();
  const password = document.getElementById("staff-password-input").value;
  const btn = document.getElementById("btn-submit-staff");

  if (!name || !email || !password) {
    showToast("Please fill all staff fields", "warning");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Registering...";

  try {
    const res = await fetch(`${API_BASE_URL}/staff`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${state.token}`
      },
      body: JSON.stringify({
        name,
        email,
        password
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || "Failed to create staff member");
    }

    showToast(`Staff member "${name}" registered successfully!`, "success");
    closeStaffModal();
    await loadStaffList();
  } catch (err) {
    showToast(err.message || "Error creating staff account", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Register Staff";
  }
}

/**
 * Load Owner's Staff List via GET /staff
 */
async function loadStaffList() {
  if (!state.token || (state.user && state.user.role === "staff")) return;

  try {
    const res = await fetch(`${API_BASE_URL}/staff`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${state.token}`
      }
    });

    const data = await res.json();
    if (res.ok && data.success) {
      state.staffList = Array.isArray(data.staff) ? data.staff : (data.records || []);
      renderStaffTable();
      computeOfflineMetrics();
    }
  } catch (err) {
    console.error("Error loading staff list:", err);
  }
}

/**
 * Render Staff Members Table
 */
function renderStaffTable() {
  const tbody = document.getElementById("staff-table-body");
  const emptyState = document.getElementById("staff-empty");
  tbody.innerHTML = "";

  if (state.staffList.length === 0) {
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  state.staffList.forEach(staff => {
    const tr = document.createElement("tr");
    tr.className = "hover:bg-slate-800/60 transition";
    tr.innerHTML = `
      <td class="py-3 px-4 font-medium text-slate-200">
        <div class="flex items-center gap-2">
          <div class="w-7 h-7 rounded-full bg-violet-500/20 text-violet-300 flex items-center justify-center font-bold text-xs uppercase">
            ${escapeHtml((staff.name || "S").charAt(0))}
          </div>
          <span>${escapeHtml(staff.name || "Staff Member")}</span>
        </div>
      </td>
      <td class="py-3 px-4 text-slate-400 font-mono text-[11px]">${escapeHtml(staff.email || "—")}</td>
      <td class="py-3 px-4">
        <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-violet-500/10 text-violet-400 border border-violet-500/20">
          STAFF
        </span>
      </td>
      <td class="py-3 px-4">
        <span class="inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Active
        </span>
      </td>
      <td class="py-3 px-4 text-right">
        <button class="btn-delete-staff px-2.5 py-1 text-[11px] font-medium text-rose-400 hover:text-white bg-rose-950/30 hover:bg-rose-900/60 border border-rose-800/40 rounded-lg transition cursor-pointer" data-id="${staff.id}" data-name="${escapeHtml(staff.name || staff.email)}">
          Revoke
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  // Bind Staff Delete Actions
  tbody.querySelectorAll(".btn-delete-staff").forEach(btn => {
    btn.onclick = () => {
      const staffId = btn.getAttribute("data-id");
      const staffName = btn.getAttribute("data-name");
      openConfirmModal({
        title: "Revoke Staff Member",
        message: `Are you sure you want to delete staff account "${staffName}"? They will permanently lose system access.`,
        onConfirm: () => deleteStaffMember(staffId)
      });
    };
  });
}

/**
 * Delete Staff Member via DELETE /staff?id=<STAFF_ID>
 */
async function deleteStaffMember(staffId) {
  try {
    const res = await fetch(`${API_BASE_URL}/staff?id=${encodeURIComponent(staffId)}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${state.token}`
      }
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || "Failed to remove staff member");
    }

    showToast("Staff account revoked successfully.", "success");
    await loadStaffList();
  } catch (err) {
    showToast(err.message || "Error revoking staff access", "error");
  }
}

/**
 * ==========================================================
 * PRIVATE IMAGE WORKER INTEGRATION & LOCAL CANVAS COMPRESSION
 * Limit: <= 200 KB (204,800 bytes)
 * ==========================================================
 */

/**
 * Compress an image file using browser Canvas API to ensure it is <= 200KB
 */
async function compressImageToLimit(file) {
  return new Promise((resolve, reject) => {
    // If already under 160KB and valid format, accept directly
    if (file.size <= 180000 && ["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return resolve(file);
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image format"));
      img.onload = () => {
        // Calculate bounded dimensions (max 900x900)
        let width = img.width;
        let height = img.height;
        const maxDim = 900;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Iterative compression to satisfy strict 200KB limit
        let quality = 0.85;
        function tryCompress() {
          canvas.toBlob((blob) => {
            if (!blob) {
              return reject(new Error("Image compression failed"));
            }

            if (blob.size <= MAX_IMAGE_BYTES || quality <= 0.3) {
              const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
                type: "image/jpeg",
                lastModified: Date.now()
              });
              resolve(compressedFile);
            } else {
              quality -= 0.15;
              tryCompress();
            }
          }, "image/jpeg", quality);
        }

        tryCompress();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Handle Photo Selection in Customer Modal
 */
async function handlePhotoSelected(e) {
  const file = e.target.files[0];
  if (!file) return;

  const validTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!validTypes.includes(file.type)) {
    showToast("Only JPEG, PNG, or WebP images are allowed.", "error");
    e.target.value = "";
    return;
  }

  const statusEl = document.getElementById("cust-photo-status");
  statusEl.textContent = "Compressing & optimizing...";

  try {
    const compressed = await compressImageToLimit(file);
    if (compressed.size > MAX_IMAGE_BYTES) {
      throw new Error(`Image size (${Math.round(compressed.size / 1024)} KB) exceeds 200 KB limit.`);
    }

    const previewUrl = URL.createObjectURL(compressed);
    state.modalImageState = {
      file: compressed,
      dataUrl: previewUrl,
      isRemoved: false
    };

    updateModalPhotoUI(previewUrl);
    statusEl.textContent = `Optimized: ${(compressed.size / 1024).toFixed(1)} KB (ready)`;
  } catch (err) {
    showToast(err.message || "Failed to process image", "error");
    statusEl.textContent = "Optimization failed";
    e.target.value = "";
  }
}

/**
 * Handle Photo Removal in Customer Modal
 */
function handlePhotoRemove() {
  state.modalImageState = {
    file: null,
    dataUrl: null,
    isRemoved: true
  };
  document.getElementById("cust-photo-input").value = "";
  updateModalPhotoUI(null);
  document.getElementById("cust-photo-status").textContent = "Photo will be cleared on save";
}

/**
 * Update Modal Photo Preview UI
 */
function updateModalPhotoUI(url) {
  const preview = document.getElementById("cust-photo-preview");
  const placeholder = document.getElementById("cust-photo-placeholder");
  const btnRemove = document.getElementById("btn-remove-photo");

  if (url) {
    preview.src = url;
    preview.classList.remove("hidden");
    placeholder.classList.add("hidden");
    btnRemove.classList.remove("hidden");
  } else {
    preview.src = "";
    preview.classList.add("hidden");
    placeholder.classList.remove("hidden");
    btnRemove.classList.add("hidden");
  }
}

/**
 * Upload Image to Image Worker
 * POST /upload multipart field "image"
 */
async function uploadPrivateImage(file) {
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Image exceeds strict 200 KB size limit.");
  }

  const formData = new FormData();
  formData.append("image", file);

  const res = await fetch(`${IMAGE_WORKER_URL}/upload`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${state.token}`
    },
    body: formData
  });

  const data = await res.json();
  if (!res.ok || !data.success || !data.image || !data.image.id) {
    throw new Error(data.error || data.message || "Image upload failed");
  }

  return data.image.id;
}

/**
 * Delete Image from Image Worker
 * DELETE /image?id=IMAGE_ID
 */
async function deletePrivateImage(imageId) {
  if (!imageId) return;
  try {
    await fetch(`${IMAGE_WORKER_URL}/image?id=${encodeURIComponent(imageId)}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${state.token}`
      }
    });
    // Revoke any cached blob
    if (state.blobCache.has(imageId)) {
      URL.revokeObjectURL(state.blobCache.get(imageId));
      state.blobCache.delete(imageId);
    }
  } catch (err) {
    console.warn("Failed to delete private image:", err);
  }
}

/**
 * Fetch and stream private image via Object URL with Bearer token
 * GET /image?id=IMAGE_ID
 */
async function loadPrivateImageToBlob(imageId) {
  if (!imageId || !state.token) return null;
  if (state.blobCache.has(imageId)) {
    return state.blobCache.get(imageId);
  }

  try {
    const res = await fetch(`${IMAGE_WORKER_URL}/image?id=${encodeURIComponent(imageId)}`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${state.token}`
      }
    });

    if (!res.ok) {
      return null;
    }

    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    state.blobCache.set(imageId, objectUrl);
    return objectUrl;
  } catch (err) {
    console.error("Error streaming private image:", err);
    return null;
  }
}

/**
 * Revoke all cached object URLs to prevent memory leaks
 */
function revokeAllCachedBlobs() {
  for (const url of state.blobCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch (e) {}
  }
  state.blobCache.clear();
}

/**
 * ==========================================================
 * CUSTOMER MANAGEMENT (/data CRUD)
 * ==========================================================
 */

/**
 * Load Customer Records from GET /data?collection=customers
 */
async function loadCustomerRecords() {
  if (!state.token) return;

  try {
    const res = await fetch(`${API_BASE_URL}/data?collection=${COLLECTION_CUSTOMERS}`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${state.token}`
      }
    });

    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.records)) {
      // Map records to clean JavaScript objects
      state.customers = data.records.map(rec => ({
        id: rec.id,
        user_id: rec.user_id,
        created_at: rec.created_at,
        updated_at: rec.updated_at,
        ...(rec.data || {})
      }));

      renderCustomers();
      computeOfflineMetrics();
    }
  } catch (err) {
    console.error("Error fetching customers:", err);
    showToast("Failed to fetch customer records", "error");
  }
}

/**
 * Render Customer Cards
 */
async function renderCustomers() {
  const container = document.getElementById("customers-list");
  const emptyState = document.getElementById("customers-empty");
  const searchTerm = (document.getElementById("cust-search-input").value || "").toLowerCase().trim();
  const statusFilter = document.getElementById("cust-status-filter").value;
  const creatorFilter = document.getElementById("cust-creator-filter").value;

  // Filter customers locally in JavaScript
  const filtered = state.customers.filter(c => {
    // Search Term matching
    const matchSearch = !searchTerm ||
      (c.name && c.name.toLowerCase().includes(searchTerm)) ||
      (c.phone && c.phone.toLowerCase().includes(searchTerm)) ||
      (c.email && c.email.toLowerCase().includes(searchTerm)) ||
      (c.location && c.location.toLowerCase().includes(searchTerm)) ||
      (c.notes && c.notes.toLowerCase().includes(searchTerm));

    // Status Filter
    const matchStatus = statusFilter === "all" || (c.status || "Active") === statusFilter;

    // Creator Filter
    let matchCreator = true;
    if (creatorFilter === "mine") {
      matchCreator = state.user && c.user_id === state.user.id;
    } else if (creatorFilter === "staff") {
      matchCreator = c.creator_role === "staff" || (state.user && c.user_id !== state.user.id);
    }

    return matchSearch && matchStatus && matchCreator;
  });

  container.innerHTML = "";

  if (filtered.length === 0) {
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");

  // Determine current user ID and role for scoping delete/edit buttons
  const isOwner = state.user && state.user.role !== "staff";
  const currentUserId = state.user ? state.user.id : null;

  filtered.forEach(cust => {
    // Permission: Owner can edit/delete all fetched records. Staff can edit/delete ONLY their own records.
    const canManage = isOwner || (cust.user_id && cust.user_id === currentUserId);

    // Clean Creator Tag: Avoid raw "0" IDs
    let creatorLabel = "Owner";
    if (cust.creator_name) {
      creatorLabel = cust.creator_name;
    } else if (cust.creator_role === "staff") {
      creatorLabel = "Staff Team";
    }

    const card = document.createElement("div");
    card.className = "bg-slate-800/70 border border-slate-700/70 rounded-xl p-4 flex flex-col justify-between hover:border-slate-600 transition shadow-sm hover:shadow-md";
    card.setAttribute("data-cust-id", cust.id);

    // Customer initials fallback
    const initials = (cust.name || "C")
      .split(" ")
      .map(n => n.charAt(0))
      .slice(0, 2)
      .join("")
      .toUpperCase();

    // Status Pill Class
    let statusClass = "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
    if (cust.status === "Lead") statusClass = "bg-amber-500/10 text-amber-400 border-amber-500/20";
    if (cust.status === "Inactive") statusClass = "bg-slate-700/40 text-slate-400 border-slate-600/30";

    card.innerHTML = `
      <div class="space-y-3">
        <!-- Card Header: Photo + Info -->
        <div class="flex items-start gap-3">
          <div class="cust-avatar-box w-12 h-12 rounded-xl bg-slate-900 border border-slate-700 overflow-hidden flex-shrink-0 flex items-center justify-center relative">
            <span class="cust-fallback-initials avatar-initials font-bold text-sm text-indigo-400">${initials}</span>
            <img class="cust-photo-img hidden w-full h-full object-cover" alt="${escapeHtml(cust.name)}">
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between gap-1">
              <h4 class="text-sm font-bold text-white truncate">${escapeHtml(cust.name || "Unnamed Customer")}</h4>
              <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${statusClass}">
                ${escapeHtml(cust.status || "Active")}
              </span>
            </div>
            <p class="text-xs text-indigo-300 font-mono mt-0.5 truncate">${escapeHtml(cust.phone || "No phone")}</p>
            ${cust.email ? `<p class="text-[11px] text-slate-400 truncate">${escapeHtml(cust.email)}</p>` : ""}
          </div>
        </div>

        <!-- Location & Notes -->
        <div class="text-xs text-slate-400 space-y-1 bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/60">
          <div class="flex items-center gap-1.5 text-slate-300">
            <svg class="w-3.5 h-3.5 text-slate-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
            <span class="truncate">${escapeHtml(cust.location || "Location not specified")}</span>
          </div>
          ${cust.notes ? `<p class="text-[11px] text-slate-400 line-clamp-2 italic pt-0.5">"${escapeHtml(cust.notes)}"</p>` : ""}
        </div>
      </div>

      <!-- Card Footer: Metadata & Actions -->
      <div class="pt-3 mt-3 border-t border-slate-700/60 flex items-center justify-between">
        <div class="flex items-center gap-1 text-[10px] text-slate-500">
          <span>By:</span>
          <span class="font-semibold text-slate-400 truncate max-w-[100px]">${escapeHtml(creatorLabel)}</span>
        </div>

        <div class="flex items-center gap-1.5">
          ${canManage ? `
            <button class="btn-edit-cust p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition cursor-pointer" title="Edit Customer">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
            </button>
            <button class="btn-delete-cust p-1.5 rounded-lg text-rose-400 hover:text-rose-200 hover:bg-rose-950/40 transition cursor-pointer" title="Delete Customer">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          ` : `
            <span class="text-[10px] text-slate-500 italic">View Only</span>
          `}
        </div>
      </div>
    `;

    // Asynchronously stream customer photo if photo_id exists
    if (cust.photo_id) {
      loadPrivateImageToBlob(cust.photo_id).then(blobUrl => {
        if (blobUrl) {
          const imgEl = card.querySelector(".cust-photo-img");
          const initEl = card.querySelector(".cust-fallback-initials");
          if (imgEl && initEl) {
            imgEl.src = blobUrl;
            imgEl.classList.remove("hidden");
            initEl.classList.add("hidden");
          }
        }
      });
    }

    // Attach actions
    if (canManage) {
      card.querySelector(".btn-edit-cust").onclick = () => openCustomerModal(cust);
      card.querySelector(".btn-delete-cust").onclick = () => {
        openConfirmModal({
          title: "Delete Customer Record",
          message: `Are you sure you want to permanently delete "${cust.name}"?`,
          onConfirm: () => deleteCustomerRecord(cust.id, cust.photo_id)
        });
      };
    }

    container.appendChild(card);
  });
}

/**
 * Open Customer Create/Edit Modal
 */
async function openCustomerModal(customer = null) {
  const modal = document.getElementById("modal-customer");
  const title = document.getElementById("modal-cust-title");
  const saveLabel = document.getElementById("cust-save-label");
  const form = document.getElementById("form-customer-modal");
  const photoStatus = document.getElementById("cust-photo-status");
  const photoLoading = document.getElementById("cust-photo-loading");

  form.reset();
  photoStatus.textContent = "";
  state.modalImageState = null;

  if (customer) {
    title.textContent = "Edit Customer Details";
    saveLabel.textContent = "Save Changes";
    document.getElementById("cust-modal-id").value = customer.id;
    document.getElementById("cust-modal-photoid").value = customer.photo_id || "";
    document.getElementById("cust-input-name").value = customer.name || "";
    document.getElementById("cust-input-phone").value = customer.phone || "";
    document.getElementById("cust-input-email").value = customer.email || "";
    document.getElementById("cust-input-location").value = customer.location || "";
    document.getElementById("cust-input-notes").value = customer.notes || "";
    document.getElementById("cust-input-status").value = customer.status || "Active";

    if (customer.photo_id) {
      photoLoading.classList.remove("hidden");
      const url = await loadPrivateImageToBlob(customer.photo_id);
      photoLoading.classList.add("hidden");
      updateModalPhotoUI(url);
    } else {
      updateModalPhotoUI(null);
    }
  } else {
    title.textContent = "Add New Customer";
    saveLabel.textContent = "Create Customer";
    document.getElementById("cust-modal-id").value = "";
    document.getElementById("cust-modal-photoid").value = "";
    document.getElementById("cust-input-status").value = "Active";
    updateModalPhotoUI(null);
  }

  modal.classList.remove("hidden");
}

function closeCustomerModal() {
  document.getElementById("modal-customer").classList.add("hidden");
  state.modalImageState = null;
}

/**
 * Save Customer Record (Create or Update)
 */
async function handleSaveCustomer(e) {
  e.preventDefault();
  const id = document.getElementById("cust-modal-id").value.trim();
  const existingPhotoId = document.getElementById("cust-modal-photoid").value.trim();
  const name = document.getElementById("cust-input-name").value.trim();
  const phone = document.getElementById("cust-input-phone").value.trim();
  const email = document.getElementById("cust-input-email").value.trim();
  const location = document.getElementById("cust-input-location").value.trim();
  const notes = document.getElementById("cust-input-notes").value.trim();
  const status = document.getElementById("cust-input-status").value;
  const saveBtn = document.getElementById("btn-save-cust");

  if (!name || !phone) {
    showToast("Name and phone are mandatory fields", "warning");
    return;
  }

  saveBtn.disabled = true;
  saveBtn.innerHTML = `<span>Saving...</span>`;

  try {
    let finalPhotoId = existingPhotoId;

    // Handle Image Replacement or Upload
    if (state.modalImageState) {
      if (state.modalImageState.isRemoved) {
        if (existingPhotoId) {
          await deletePrivateImage(existingPhotoId);
        }
        finalPhotoId = "";
      } else if (state.modalImageState.file) {
        // Upload new image
        const newPhotoId = await uploadPrivateImage(state.modalImageState.file);
        // If updating and had previous image, delete the old one
        if (existingPhotoId && existingPhotoId !== newPhotoId) {
          await deletePrivateImage(existingPhotoId);
        }
        finalPhotoId = newPhotoId;
      }
    }

    const payloadData = {
      name,
      phone,
      email,
      location,
      notes,
      status,
      photo_id: finalPhotoId,
      creator_name: state.user ? (state.user.name || state.user.email) : "Owner",
      creator_role: state.user ? (state.user.role || "owner") : "owner"
    };

    if (id) {
      // UPDATE: PUT /data with { id, data }
      const res = await fetch(`${API_BASE_URL}/data`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${state.token}`
        },
        body: JSON.stringify({
          id,
          data: payloadData
        })
      });

      const resData = await res.json();
      if (!res.ok || !resData.success) {
        throw new Error(resData.error || resData.message || "Failed to update customer");
      }

      showToast("Customer updated successfully!", "success");
    } else {
      // CREATE: POST /data with { collection, data }
      const res = await fetch(`${API_BASE_URL}/data`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${state.token}`
        },
        body: JSON.stringify({
          collection: COLLECTION_CUSTOMERS,
          data: payloadData
        })
      });

      const resData = await res.json();
      if (!res.ok || !resData.success || !resData.record) {
        throw new Error(resData.error || resData.message || "Failed to create customer");
      }

      showToast("Customer record created successfully!", "success");
    }

    closeCustomerModal();
    await loadCustomerRecords();
  } catch (err) {
    showToast(err.message || "Error saving customer", "error");
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = `<span>Save Customer</span>`;
  }
}

/**
 * Delete Customer Record via DELETE /data?id=<RECORD_ID>
 */
async function deleteCustomerRecord(recordId, photoId) {
  try {
    const res = await fetch(`${API_BASE_URL}/data?id=${encodeURIComponent(recordId)}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${state.token}`
      }
    });

    const resData = await res.json();
    if (!res.ok || !resData.success) {
      throw new Error(resData.error || resData.message || "Could not delete customer record");
    }

    // Clean up attached private photo if present
    if (photoId) {
      await deletePrivateImage(photoId);
    }

    showToast("Customer deleted successfully.", "success");
    await loadCustomerRecords();
  } catch (err) {
    showToast(err.message || "Deletion failed", "error");
  }
}

/**
 * ==========================================================
 * MANDATORY OFFLINE CALCULATION & BUSINESS LOGIC
 * Evaluates statistics locally in the browser over records
 * matching api_schema.json logic formula: (active / total) * 100
 * ==========================================================
 */
function computeOfflineMetrics() {
  const total = state.customers.length;
  let activeCount = 0;
  let leadCount = 0;

  for (let i = 0; i < total; i++) {
    const status = state.customers[i].status || "Active";
    if (status === "Active") activeCount++;
    if (status === "Lead") leadCount++;
  }

  // Calculate offline activity rate: (active_customers / total_customers) * 100
  const activityRate = total > 0 ? ((activeCount / total) * 100).toFixed(1) : "0.0";

  document.getElementById("stat-total-cust").textContent = total;
  document.getElementById("stat-active-cust").textContent = activeCount;
  document.getElementById("stat-active-rate").textContent = `${activityRate}% Activity Rate`;
  document.getElementById("stat-leads-cust").textContent = leadCount;
  document.getElementById("stat-total-staff").textContent = state.staffList.length;
}

/**
 * Generic Confirmation Modal Helper
 */
function openConfirmModal({ title, message, onConfirm }) {
  const modal = document.getElementById("modal-confirm");
  document.getElementById("confirm-title").textContent = title || "Confirm Action";
  document.getElementById("confirm-message").textContent = message || "Are you sure you wish to proceed?";

  const proceedBtn = document.getElementById("btn-confirm-proceed");
  const cancelBtn = document.getElementById("btn-confirm-cancel");

  const cleanup = () => {
    modal.classList.add("hidden");
    proceedBtn.onclick = null;
    cancelBtn.onclick = null;
  };

  proceedBtn.onclick = async () => {
    cleanup();
    if (typeof onConfirm === "function") {
      await onConfirm();
    }
  };

  cancelBtn.onclick = cleanup;
  modal.classList.remove("hidden");
}