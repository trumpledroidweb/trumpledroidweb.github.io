/**
 * InventoBill - Accounting Engine & Partial Payment Logic
 * Formula: due_balance = grand_total - total_valid_payments
 * Status:
 *   - amount_paid >= grand_total  => "PAID IN FULL"
 *   - amount_paid > 0 && due_balance > 0 => "PARTIALLY PAID"
 *   - amount_paid == 0            => "UNPAID"
 */

class InventoBillApp {
  constructor() {
    this.appMeta = { app_name: 'inventobill', app_id: 'inventobill' };
    this.apiBaseUrl = 'https://trumpledroid-api.cloudbeta28624.workers.dev';
    this.token = localStorage.getItem('ib_token') || null;
    this.user = JSON.parse(localStorage.getItem('ib_user') || 'null');

    // Local / Cloud synced state
    this.customers = [];
    this.invoices = [];
    this.payments = [];
    this.products = [];

    // Current line items for the invoice form
    this.currentLineItems = [];

    this.init();
  }

  async init() {
    await this.loadAppMeta();
    this.bindEvents();
    await this.bootstrapData();
    this.renderAll();
    this.setupPresetForm(1200, 80); // Default to prompt's test case for easy inspection
  }

  async loadAppMeta() {
    try {
      const res = await fetch('app-meta.json');
      if (res.ok) {
        const meta = await res.json();
        this.appMeta = meta;
        if (!this.appMeta.app_id) {
          this.appMeta.app_id = meta.app_name || 'inventobill';
        }
      }
    } catch (e) {
      console.warn('Using fallback app meta:', e);
    }
  }

  /* ----------------------------------------------------
   * Local Financial Engine: Native JavaScript Math
   * Cent-safe rounding to prevent IEEE 754 precision issues
   * ---------------------------------------------------- */
  roundCent(val) {
    const num = Number(val) || 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  formatCurrency(val) {
    return '$' + this.roundCent(val).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  /**
   * Deterministic Accounting Computation
   * Exactly fulfills requirements 1 & 2:
   * due_balance = grand_total - total_valid_payments
   * Never mark PAID IN FULL if due_balance > 0.
   */
  computeAccounting(grandTotal, totalPaid) {
    const safeGrandTotal = this.roundCent(grandTotal);
    const safeTotalPaid = this.roundCent(totalPaid);
    const dueBalance = this.roundCent(Math.max(0, safeGrandTotal - safeTotalPaid));

    let status = 'UNPAID';
    if (safeTotalPaid >= safeGrandTotal && safeGrandTotal > 0) {
      status = 'PAID IN FULL';
    } else if (safeTotalPaid > 0 && dueBalance > 0) {
      status = 'PARTIALLY PAID';
    } else if (dueBalance === 0 && safeGrandTotal === 0) {
      status = 'PAID IN FULL';
    } else {
      status = 'UNPAID';
    }

    return {
      grandTotal: safeGrandTotal,
      amountPaid: safeTotalPaid,
      dueBalance: dueBalance,
      status: status
    };
  }

  /* ----------------------------------------------------
   * Data Storage: Cloud sync with resilient LocalStorage
   * ---------------------------------------------------- */
  async bootstrapData() {
    const localInvoices = localStorage.getItem('ib_invoices');
    const localCustomers = localStorage.getItem('ib_customers');
    const localPayments = localStorage.getItem('ib_payments');

    if (localCustomers) {
      this.customers = JSON.parse(localCustomers);
    } else {
      // Default initial customer matching sample billing profiles
      this.customers = [
        {
          id: 'cust_101',
          name: 'Apex Industrial Supply',
          email: 'accounts@apexsupply.com',
          phone: '(555) 234-5678',
          company: 'Apex Industries',
          outstanding_balance: 0,
          total_invoiced: 0,
          total_paid: 0
        },
        {
          id: 'cust_102',
          name: 'Global Retailers Inc',
          email: 'finance@globalretail.com',
          phone: '(555) 876-5432',
          company: 'Global Retailers',
          outstanding_balance: 0,
          total_invoiced: 0,
          total_paid: 0
        }
      ];
      this.saveLocal('ib_customers', this.customers);
    }

    if (localInvoices) {
      this.invoices = JSON.parse(localInvoices);
    } else {
      this.invoices = [];
    }

    if (localPayments) {
      this.payments = JSON.parse(localPayments);
    } else {
      this.payments = [];
    }

    // Default products catalog
    this.products = [
      { id: 'prod_1', name: 'Commercial Server Unit', sku: 'SRV-100', unit_price: 1200, stock: 45 },
      { id: 'prod_2', name: 'Enterprise Router Switch', sku: 'NET-400', unit_price: 400, stock: 80 },
      { id: 'prod_3', name: 'Software License Pack', sku: 'LIC-080', unit_price: 80, stock: 999 }
    ];

    // Attempt cloud sync if authenticated
    if (this.token) {
      await this.syncFromCloud();
    }

    // Recalculate customer ledgers from scratch to ensure complete ledger consistency
    this.recalculateAllCustomerLedgers();
  }

  saveLocal(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {
      console.warn('LocalStorage save error:', e);
    }
  }

  async syncFromCloud() {
    try {
      this.updateAuthBadge('Syncing Cloud Data...', 'bg-blue-500');
      const invRes = await this.apiGet('invoices');
      if (invRes && invRes.success && Array.isArray(invRes.records)) {
        this.invoices = invRes.records.map(r => ({ id: r.id, ...r.data }));
        this.saveLocal('ib_invoices', this.invoices);
      }

      const custRes = await this.apiGet('customers');
      if (custRes && custRes.success && Array.isArray(custRes.records)) {
        this.customers = custRes.records.map(r => ({ id: r.id, ...r.data }));
        this.saveLocal('ib_customers', this.customers);
      }

      const payRes = await this.apiGet('payments');
      if (payRes && payRes.success && Array.isArray(payRes.records)) {
        this.payments = payRes.records.map(r => ({ id: r.id, ...r.data }));
        this.saveLocal('ib_payments', this.payments);
      }
      this.updateAuthBadge('Cloud Connected', 'bg-emerald-500');
    } catch (e) {
      console.warn('Cloud sync error; running in local resilient mode:', e);
      this.updateAuthBadge('Offline / Local Storage', 'bg-amber-500');
    }
  }

  /* ----------------------------------------------------
   * Generic TrumpleDroid Backend API Client
   * ---------------------------------------------------- */
  async apiGet(collection) {
    if (!this.token) return null;
    const res = await fetch(`${this.apiBaseUrl}/data?collection=${encodeURIComponent(collection)}`, {
      headers: { 'Authorization': `Bearer ${this.token}` }
    });
    return await res.json();
  }

  async apiCreate(collection, data) {
    if (!this.token) return null;
    const res = await fetch(`${this.apiBaseUrl}/data`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`
      },
      body: JSON.stringify({ collection, data })
    });
    return await res.json();
  }

  async apiUpdate(id, data) {
    if (!this.token) return null;
    const res = await fetch(`${this.apiBaseUrl}/data`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.token}`
      },
      body: JSON.stringify({ id, data })
    });
    return await res.json();
  }

  /* ----------------------------------------------------
   * Ledger Audit & Synchronization
   * Computes receivables and customer outstanding balance
   * ---------------------------------------------------- */
  recalculateAllCustomerLedgers() {
    // Reset customer totals
    const customerMap = {};
    this.customers.forEach(c => {
      customerMap[c.id] = {
        total_invoiced: 0,
        total_paid: 0,
        outstanding_balance: 0
      };
    });

    // Sum every invoice
    this.invoices.forEach(inv => {
      const cId = inv.customer_id;
      if (customerMap[cId]) {
        customerMap[cId].total_invoiced = this.roundCent(customerMap[cId].total_invoiced + (inv.grand_total || 0));
        customerMap[cId].total_paid = this.roundCent(customerMap[cId].total_paid + (inv.amount_paid || 0));
        customerMap[cId].outstanding_balance = this.roundCent(customerMap[cId].outstanding_balance + (inv.due_balance || 0));
      }
    });

    // Write back to customer records
    this.customers.forEach(c => {
      if (customerMap[c.id]) {
        c.total_invoiced = customerMap[c.id].total_invoiced;
        c.total_paid = customerMap[c.id].total_paid;
        c.outstanding_balance = customerMap[c.id].outstanding_balance;
      }
    });

    this.saveLocal('ib_customers', this.customers);
  }

  /* ----------------------------------------------------
   * Event Handlers & UI Binding
   * ---------------------------------------------------- */
  bindEvents() {
    // Navigation Tabs
    document.querySelectorAll('.nav-tab').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.getAttribute('data-tab');
        this.switchTab(target);
      });
    });

    // Quick test button on banner
    const quickBtn = document.getElementById('quickTest80Btn');
    if (quickBtn) {
      quickBtn.addEventListener('click', () => {
        this.executeTestCase('partial_80');
      });
    }

    // Invoice Form: Amount Paid input event
    const amountPaidInput = document.getElementById('formAmountPaidInput');
    if (amountPaidInput) {
      amountPaidInput.addEventListener('input', () => this.updateFormCalculations());
    }

    // Invoice Form: Customer select change
    const custSelect = document.getElementById('invoiceCustomerSelect');
    if (custSelect) {
      custSelect.addEventListener('change', () => this.updateFormCalculations());
    }

    // Invoice Form Submission
    const invoiceForm = document.getElementById('createInvoiceForm');
    if (invoiceForm) {
      invoiceForm.addEventListener('submit', (e) => this.handleInvoiceSubmit(e));
    }

    // Search and Filter on invoices list
    const searchInput = document.getElementById('invoiceSearchInput');
    const filterSelect = document.getElementById('invoiceStatusFilter');
    if (searchInput) searchInput.addEventListener('input', () => this.renderInvoicesTable());
    if (filterSelect) filterSelect.addEventListener('change', () => this.renderInvoicesTable());

    // Record Payment Form
    const payForm = document.getElementById('recordPaymentForm');
    if (payForm) {
      payForm.addEventListener('submit', (e) => this.handleRecordPaymentSubmit(e));
    }

    // New Customer Form
    const custForm = document.getElementById('newCustomerForm');
    if (custForm) {
      custForm.addEventListener('submit', (e) => this.handleNewCustomerSubmit(e));
    }

    // Auth Modal handlers
    const authModalBtn = document.getElementById('authModalBtn');
    if (authModalBtn) authModalBtn.addEventListener('click', () => this.openAuthModal());

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => this.logout());

    // Auth Sub-tabs
    const tabLogin = document.getElementById('authTabLogin');
    const tabRegister = document.getElementById('authTabRegister');
    const tabForgot = document.getElementById('authTabForgot');
    if (tabLogin && tabRegister && tabForgot) {
      tabLogin.addEventListener('click', () => this.setAuthTab('login'));
      tabRegister.addEventListener('click', () => this.setAuthTab('register'));
      tabForgot.addEventListener('click', () => this.setAuthTab('forgot'));
    }

    const loginForm = document.getElementById('loginForm');
    if (loginForm) loginForm.addEventListener('submit', (e) => this.handleLogin(e));

    const regForm = document.getElementById('registerForm');
    if (regForm) regForm.addEventListener('submit', (e) => this.handleRegister(e));
  }

  switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.nav-tab').forEach(b => {
      b.classList.remove('bg-indigo-50', 'text-indigo-600', 'font-bold');
      if (b.getAttribute('data-tab') === tabId) {
        b.classList.add('bg-indigo-50', 'text-indigo-600', 'font-bold');
      }
    });

    const targetSection = document.getElementById(`tab-${tabId}`);
    if (targetSection) {
      targetSection.classList.remove('hidden');
    }

    if (tabId === 'dashboard') this.renderDashboard();
    if (tabId === 'invoices') this.renderInvoicesTable();
    if (tabId === 'customers') this.renderCustomersTable();
    if (tabId === 'payments') this.renderPaymentsTable();
  }

  /* ----------------------------------------------------
   * Preset Setup & Form Management
   * ---------------------------------------------------- */
  populatePresetForm(grandTotal, paidNow) {
    this.switchTab('new-invoice');
    this.setupPresetForm(grandTotal, paidNow);
  }

  setupPresetForm(targetGrandTotal, targetPaidNow) {
    // Populate with 1 line item representing targetGrandTotal
    this.currentLineItems = [
      {
        description: 'Enterprise Solution Licensing & Setup',
        qty: 1,
        unit_price: targetGrandTotal,
        total: targetGrandTotal
      }
    ];

    const invNum = 'INV-' + (1000 + this.invoices.length + 1);
    const numInput = document.getElementById('invoiceNumberInput');
    if (numInput) numInput.value = invNum;

    const dateInput = document.getElementById('invoiceDateInput');
    if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

    this.renderLineItems();

    const paidInput = document.getElementById('formAmountPaidInput');
    if (paidInput) {
      paidInput.value = targetPaidNow.toFixed(2);
    }

    this.populateCustomerSelect();
    this.updateFormCalculations();
  }

  populateCustomerSelect() {
    const sel = document.getElementById('invoiceCustomerSelect');
    if (!sel) return;
    sel.innerHTML = '';
    this.customers.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.name} (${c.company || 'Client'})`;
      sel.appendChild(opt);
    });
  }

  addLineItem(desc = 'Professional Service', qty = 1, unitPrice = 100) {
    this.currentLineItems.push({
      description: desc,
      qty: qty,
      unit_price: unitPrice,
      total: this.roundCent(qty * unitPrice)
    });
    this.renderLineItems();
    this.updateFormCalculations();
  }

  removeLineItem(index) {
    this.currentLineItems.splice(index, 1);
    if (this.currentLineItems.length === 0) {
      this.currentLineItems.push({ description: 'Item', qty: 1, unit_price: 0, total: 0 });
    }
    this.renderLineItems();
    this.updateFormCalculations();
  }

  renderLineItems() {
    const tbody = document.getElementById('lineItemsBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    this.currentLineItems.forEach((item, index) => {
      const tr = document.createElement('tr');
      tr.className = 'border-b border-slate-100';
      tr.innerHTML = `
        <td class="p-2">
          <input type="text" value="${item.description}" class="w-full text-xs px-2 py-1.5 border border-slate-200 rounded focus:border-indigo-500 item-desc" data-index="${index}">
        </td>
        <td class="p-2 text-right">
          <input type="number" step="1" min="1" value="${item.qty}" class="w-16 text-xs px-2 py-1.5 border border-slate-200 rounded text-right focus:border-indigo-500 item-qty" data-index="${index}">
        </td>
        <td class="p-2 text-right">
          <input type="number" step="0.01" min="0" value="${item.unit_price}" class="w-24 text-xs px-2 py-1.5 border border-slate-200 rounded text-right font-mono focus:border-indigo-500 item-price" data-index="${index}">
        </td>
        <td class="p-2 text-right font-mono font-bold text-slate-800 item-total">
          ${this.formatCurrency(item.total)}
        </td>
        <td class="p-2 text-center">
          <button type="button" onclick="app.removeLineItem(${index})" class="text-rose-500 hover:text-rose-700 font-bold px-1.5 py-1 text-sm">✕</button>
        </td>
      `;
      tbody.appendChild(tr);
    });

    // Bind item change events
    tbody.querySelectorAll('.item-desc').forEach(input => {
      input.addEventListener('input', (e) => {
        const idx = e.target.getAttribute('data-index');
        this.currentLineItems[idx].description = e.target.value;
      });
    });

    tbody.querySelectorAll('.item-qty').forEach(input => {
      input.addEventListener('input', (e) => {
        const idx = e.target.getAttribute('data-index');
        const qty = Math.max(1, parseInt(e.target.value) || 1);
        this.currentLineItems[idx].qty = qty;
        this.currentLineItems[idx].total = this.roundCent(qty * this.currentLineItems[idx].unit_price);
        this.renderLineItems();
        this.updateFormCalculations();
      });
    });

    tbody.querySelectorAll('.item-price').forEach(input => {
      input.addEventListener('input', (e) => {
        const idx = e.target.getAttribute('data-index');
        const price = Math.max(0, parseFloat(e.target.value) || 0);
        this.currentLineItems[idx].unit_price = price;
        this.currentLineItems[idx].total = this.roundCent(this.currentLineItems[idx].qty * price);
        this.renderLineItems();
        this.updateFormCalculations();
      });
    });
  }

  updateFormCalculations() {
    let subtotal = 0;
    this.currentLineItems.forEach(i => subtotal += i.total);
    subtotal = this.roundCent(subtotal);
    const tax = 0;
    const grandTotal = this.roundCent(subtotal + tax);

    const paidInput = document.getElementById('formAmountPaidInput');
    const amountPaid = this.roundCent(parseFloat(paidInput ? paidInput.value : 0) || 0);

    // Compute via the deterministic Accounting Engine
    const acct = this.computeAccounting(grandTotal, amountPaid);

    // Update UI elements
    const calcSubEl = document.getElementById('calcSubtotal');
    const calcGrandEl = document.getElementById('calcGrandTotal');
    const calcDueEl = document.getElementById('calcDueBalance');
    const statusBadge = document.getElementById('formLiveStatusBadge');

    if (calcSubEl) calcSubEl.textContent = this.formatCurrency(subtotal);
    if (calcGrandEl) calcGrandEl.textContent = this.formatCurrency(grandTotal);
    if (calcDueEl) calcDueEl.textContent = this.formatCurrency(acct.dueBalance);

    if (statusBadge) {
      statusBadge.textContent = acct.status;
      statusBadge.className = 'text-xs px-2.5 py-0.5 rounded-full font-bold ' +
        (acct.status === 'PAID IN FULL' ? 'badge-paid' : (acct.status === 'PARTIALLY PAID' ? 'badge-partial' : 'badge-unpaid'));
    }

    // Customer ledger impact preview
    const custSel = document.getElementById('invoiceCustomerSelect');
    const selectedCustId = custSel ? custSel.value : null;
    const customer = this.customers.find(c => c.id === selectedCustId);
    const currentCustBal = customer ? (customer.outstanding_balance || 0) : 0;

    const curBalDisplay = document.getElementById('currentCustomerBalDisplay');
    const impactDisplay = document.getElementById('customerLedgerImpact');
    const postBalDisplay = document.getElementById('customerPostBalance');

    if (curBalDisplay) curBalDisplay.textContent = this.formatCurrency(currentCustBal);
    if (impactDisplay) impactDisplay.textContent = `+ ${this.formatCurrency(acct.dueBalance)} due balance`;
    if (postBalDisplay) postBalDisplay.textContent = this.formatCurrency(currentCustBal + acct.dueBalance);
  }

  /* ----------------------------------------------------
   * Invoice Creation & Database Transaction Consistency
   * Requirement 4: Save payment and invoice balances consistently
   * ---------------------------------------------------- */
  async handleInvoiceSubmit(e) {
    e.preventDefault();

    const invNum = document.getElementById('invoiceNumberInput').value.trim();
    const custId = document.getElementById('invoiceCustomerSelect').value;
    const invDate = document.getElementById('invoiceDateInput').value;
    const paymentMethod = document.getElementById('invoicePaymentMethod').value;
    const notes = document.getElementById('invoiceNotesInput').value.trim();

    const customer = this.customers.find(c => c.id === custId);
    if (!customer) {
      alert('Please select a valid customer.');
      return;
    }

    let subtotal = 0;
    this.currentLineItems.forEach(i => subtotal += i.total);
    subtotal = this.roundCent(subtotal);
    const grandTotal = subtotal;

    const paidInput = document.getElementById('formAmountPaidInput');
    const amountPaid = this.roundCent(parseFloat(paidInput ? paidInput.value : 0) || 0);

    // Apply strict calculation
    const acct = this.computeAccounting(grandTotal, amountPaid);

    // Construct persistent Invoice record
    const newInvoice = {
      id: 'inv_' + Date.now(),
      invoice_number: invNum,
      customer_id: customer.id,
      customer_name: customer.name,
      subtotal: subtotal,
      tax_amount: 0,
      grand_total: acct.grandTotal,
      amount_paid: acct.amountPaid,
      due_balance: acct.dueBalance,
      status: acct.status,
      items_json: JSON.stringify(this.currentLineItems),
      date: invDate,
      due_date: invDate,
      notes: notes || 'Standard commercial invoice'
    };

    // If an initial payment is made (> 0), record in payment log
    let paymentRecord = null;
    if (acct.amountPaid > 0) {
      paymentRecord = {
        id: 'pay_' + Date.now(),
        invoice_id: newInvoice.id,
        invoice_number: newInvoice.invoice_number,
        customer_id: customer.id,
        amount: acct.amountPaid,
        payment_date: invDate,
        payment_method: paymentMethod,
        notes: `Initial payment at invoice generation (${acct.status})`
      };
      this.payments.unshift(paymentRecord);
      this.saveLocal('ib_payments', this.payments);
    }

    // Save locally
    this.invoices.unshift(newInvoice);
    this.saveLocal('ib_invoices', this.invoices);

    // Recalculate customer ledgers
    this.recalculateAllCustomerLedgers();

    // If online, perform consistent cloud persistence
    if (this.token) {
      try {
        await this.apiCreate('invoices', newInvoice);
        if (paymentRecord) {
          await this.apiCreate('payments', paymentRecord);
        }
        await this.apiUpdate(customer.id, {
          outstanding_balance: customer.outstanding_balance,
          total_invoiced: customer.total_invoiced,
          total_paid: customer.total_paid
        });
      } catch (err) {
        console.warn('Could not sync to cloud, stored locally:', err);
      }
    }

    alert(`Invoice ${newInvoice.invoice_number} saved successfully!\nStatus: ${acct.status}\nAmount Paid: ${this.formatCurrency(acct.amountPaid)}\nDue Balance: ${this.formatCurrency(acct.dueBalance)}\nCustomer Outstanding Credit updated.`);

    this.renderAll();
    this.switchTab('invoices');
  }

  /* ----------------------------------------------------
   * Record Subsequent Payment
   * ---------------------------------------------------- */
  openRecordPaymentModal(invoiceId) {
    const inv = this.invoices.find(i => i.id === invoiceId);
    if (!inv) return;

    document.getElementById('payModalInvoiceId').value = inv.id;
    document.getElementById('payModalInvNum').textContent = inv.invoice_number;
    document.getElementById('payModalCustomer').textContent = inv.customer_name;
    document.getElementById('payModalCurrentDue').textContent = this.formatCurrency(inv.due_balance);

    const amtInput = document.getElementById('payModalAmountInput');
    amtInput.value = inv.due_balance > 0 ? inv.due_balance : 0;
    amtInput.max = inv.due_balance;

    document.getElementById('recordPaymentModal').classList.remove('hidden');
  }

  closePaymentModal() {
    document.getElementById('recordPaymentModal').classList.add('hidden');
  }

  async handleRecordPaymentSubmit(e) {
    e.preventDefault();
    const invId = document.getElementById('payModalInvoiceId').value;
    const inv = this.invoices.find(i => i.id === invId);
    if (!inv) return;

    const payAmount = this.roundCent(parseFloat(document.getElementById('payModalAmountInput').value) || 0);
    const method = document.getElementById('payModalMethod').value;
    const notes = document.getElementById('payModalNotes').value.trim();

    if (payAmount <= 0) {
      alert('Please enter a valid payment amount greater than $0.');
      return;
    }

    if (payAmount > inv.due_balance) {
      if (!confirm(`Entered payment of ${this.formatCurrency(payAmount)} exceeds current due balance of ${this.formatCurrency(inv.due_balance)}. Do you want to pay only the full remaining balance?`)) {
        return;
      }
    }

    const appliedAmount = Math.min(payAmount, inv.due_balance);
    const newTotalPaid = this.roundCent(inv.amount_paid + appliedAmount);

    // Recompute strictly
    const acct = this.computeAccounting(inv.grand_total, newTotalPaid);
    inv.amount_paid = acct.amountPaid;
    inv.due_balance = acct.dueBalance;
    inv.status = acct.status;

    // Create payment transaction
    const payRecord = {
      id: 'pay_' + Date.now(),
      invoice_id: inv.id,
      invoice_number: inv.invoice_number,
      customer_id: inv.customer_id,
      amount: appliedAmount,
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: method,
      notes: notes || `Follow-up payment for ${inv.invoice_number}`
    };

    this.payments.unshift(payRecord);
    this.saveLocal('ib_payments', this.payments);
    this.saveLocal('ib_invoices', this.invoices);

    this.recalculateAllCustomerLedgers();

    // Cloud update if online
    if (this.token) {
      try {
        await this.apiCreate('payments', payRecord);
        await this.apiUpdate(inv.id, {
          amount_paid: inv.amount_paid,
          due_balance: inv.due_balance,
          status: inv.status
        });
      } catch (err) {
        console.warn('Cloud sync error for payment:', err);
      }
    }

    this.closePaymentModal();
    alert(`Payment of ${this.formatCurrency(appliedAmount)} applied!\nNew Due Balance: ${this.formatCurrency(inv.due_balance)}\nStatus: ${inv.status}`);
    this.renderAll();
  }

  /* ----------------------------------------------------
   * Modal: Printable Invoice Document & Preview
   * ---------------------------------------------------- */
  openPreviewModal(invoiceId) {
    const inv = this.invoices.find(i => i.id === invoiceId);
    if (!inv) return;

    const customer = this.customers.find(c => c.id === inv.customer_id) || {
      name: inv.customer_name,
      phone: 'N/A',
      email: 'N/A'
    };

    document.getElementById('modalInvNum').textContent = inv.invoice_number;
    document.getElementById('modalInvDate').textContent = inv.date;
    document.getElementById('modalCustomerName').textContent = customer.name;
    document.getElementById('modalCustomerPhone').textContent = customer.phone || 'Phone: N/A';
    document.getElementById('modalCustomerEmail').textContent = customer.email || 'Email: N/A';

    const statusBadge = document.getElementById('modalInvStatusBadge');
    statusBadge.textContent = inv.status;
    statusBadge.className = 'mt-2 inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ' +
      (inv.status === 'PAID IN FULL' ? 'badge-paid' : (inv.status === 'PARTIALLY PAID' ? 'badge-partial' : 'badge-unpaid'));

    document.getElementById('modalSubtotal').textContent = this.formatCurrency(inv.subtotal);
    document.getElementById('modalGrandTotal').textContent = this.formatCurrency(inv.grand_total);
    document.getElementById('modalAmountPaid').textContent = this.formatCurrency(inv.amount_paid);
    document.getElementById('modalDueBalance').textContent = this.formatCurrency(inv.due_balance);
    document.getElementById('modalNotesText').textContent = inv.notes || 'Payment terms: Due upon receipt.';

    // Populate items
    const tbody = document.getElementById('modalItemsBody');
    tbody.innerHTML = '';
    let items = [];
    try {
      items = JSON.parse(inv.items_json || '[]');
    } catch (e) {
      items = [{ description: 'General Services', qty: 1, unit_price: inv.grand_total, total: inv.grand_total }];
    }

    items.forEach(it => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="py-2 px-3 font-medium text-slate-800">${it.description}</td>
        <td class="py-2 px-3 text-right">${it.qty}</td>
        <td class="py-2 px-3 text-right font-mono">${this.formatCurrency(it.unit_price)}</td>
        <td class="py-2 px-3 text-right font-mono font-bold text-slate-900">${this.formatCurrency(it.total)}</td>
      `;
      tbody.appendChild(tr);
    });

    document.getElementById('invoicePreviewModal').classList.remove('hidden');
  }

  closePreviewModal() {
    document.getElementById('invoicePreviewModal').classList.add('hidden');
  }

  /* ----------------------------------------------------
   * Modal: Customer Creation
   * ---------------------------------------------------- */
  openNewCustomerModal() {
    document.getElementById('newCustomerModal').classList.remove('hidden');
  }

  closeCustomerModal() {
    document.getElementById('newCustomerModal').classList.add('hidden');
  }

  async handleNewCustomerSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('custModalName').value.trim();
    const phone = document.getElementById('custModalPhone').value.trim();
    const email = document.getElementById('custModalEmail').value.trim();

    if (!name) return;

    const newCust = {
      id: 'cust_' + Date.now(),
      name: name,
      phone: phone || 'N/A',
      email: email || 'N/A',
      company: name,
      outstanding_balance: 0,
      total_invoiced: 0,
      total_paid: 0
    };

    this.customers.push(newCust);
    this.saveLocal('ib_customers', this.customers);

    if (this.token) {
      try {
        await this.apiCreate('customers', newCust);
      } catch (err) {
        console.warn('Customer saved locally:', err);
      }
    }

    this.closeCustomerModal();
    this.populateCustomerSelect();
    this.renderCustomersTable();
    alert(`Customer ${name} created successfully.`);
  }

  /* ----------------------------------------------------
   * Rendering: Dashboard, Tables, Financial KPIs
   * ---------------------------------------------------- */
  renderAll() {
    this.renderDashboard();
    this.renderInvoicesTable();
    this.renderCustomersTable();
    this.renderPaymentsTable();
    this.populateCustomerSelect();
  }

  renderDashboard() {
    let totalInvoiced = 0;
    let totalPaid = 0;
    let totalReceivables = 0;
    let partialCount = 0;
    let partialSum = 0;
    let paidCount = 0;
    let paidSum = 0;
    let unpaidCount = 0;
    let unpaidSum = 0;

    this.invoices.forEach(inv => {
      totalInvoiced += (inv.grand_total || 0);
      totalPaid += (inv.amount_paid || 0);
      totalReceivables += (inv.due_balance || 0);

      if (inv.status === 'PAID IN FULL') {
        paidCount++;
        paidSum += inv.grand_total;
      } else if (inv.status === 'PARTIALLY PAID') {
        partialCount++;
        partialSum += inv.due_balance;
      } else {
        unpaidCount++;
        unpaidSum += inv.due_balance;
      }
    });

    totalInvoiced = this.roundCent(totalInvoiced);
    totalPaid = this.roundCent(totalPaid);
    totalReceivables = this.roundCent(totalReceivables);

    // KPI values
    document.getElementById('kpiTotalInvoiced').textContent = this.formatCurrency(totalInvoiced);
    document.getElementById('kpiInvoiceCount').textContent = `${this.invoices.length} total invoices`;

    document.getElementById('kpiTotalPaid').textContent = this.formatCurrency(totalPaid);
    const rate = totalInvoiced > 0 ? ((totalPaid / totalInvoiced) * 100).toFixed(1) : 0;
    document.getElementById('kpiCollectionRate').textContent = `${rate}% collection rate`;

    document.getElementById('kpiTotalReceivables').textContent = this.formatCurrency(totalReceivables);
    const pendingInvs = this.invoices.filter(i => (i.due_balance || 0) > 0).length;
    document.getElementById('kpiPendingCount').textContent = `${pendingInvs} invoices with due balances`;

    document.getElementById('kpiPartialCount').textContent = partialCount;
    document.getElementById('kpiPartialSum').textContent = `${this.formatCurrency(partialSum)} outstanding in partials`;

    // Breakdown cards
    document.getElementById('cardFullyPaidCount').textContent = paidCount;
    document.getElementById('cardFullyPaidSum').textContent = this.formatCurrency(paidSum);
    document.getElementById('cardPartiallyPaidCount').textContent = partialCount;
    document.getElementById('cardPartiallyPaidSum').textContent = this.formatCurrency(partialSum);
    document.getElementById('cardUnpaidCount').textContent = unpaidCount;
    document.getElementById('cardUnpaidSum').textContent = this.formatCurrency(unpaidSum);

    // Accounting Balance Verification: Invoiced = Paid + Receivables
    const sumCheck = this.roundCent(totalPaid + totalReceivables);
    const diff = Math.abs(totalInvoiced - sumCheck);
    const balCheckEl = document.getElementById('accountingBalanceCheck');
    if (diff < 0.01) {
      balCheckEl.textContent = '✓ Perfectly In Balance ($' + totalInvoiced.toFixed(2) + ' = $' + sumCheck.toFixed(2) + ')';
      balCheckEl.className = 'font-bold text-emerald-600';
    } else {
      balCheckEl.textContent = '⚠️ Ledger Variance detected: $' + diff.toFixed(2);
      balCheckEl.className = 'font-bold text-rose-600';
    }

    // Dashboard Recent Invoices
    const tbody = document.getElementById('dashboardInvoicesTable');
    if (!tbody) return;
    tbody.innerHTML = '';
    const recent = this.invoices.slice(0, 5);

    if (recent.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-4 text-center text-slate-400">No invoices yet. Click "+ Create Invoice" or "Run $1200 / $80 Bug Check" above!</td></tr>`;
      return;
    }

    recent.forEach(inv => {
      const tr = document.createElement('tr');
      tr.className = 'table-row-hover';
      tr.innerHTML = this.buildInvoiceRowHtml(inv);
      tbody.appendChild(tr);
    });
  }

  renderInvoicesTable() {
    const tbody = document.getElementById('invoicesListTable');
    if (!tbody) return;
    tbody.innerHTML = '';

    const searchTerm = (document.getElementById('invoiceSearchInput')?.value || '').toLowerCase();
    const filterStatus = document.getElementById('invoiceStatusFilter')?.value || 'ALL';

    const filtered = this.invoices.filter(inv => {
      const matchSearch = inv.invoice_number.toLowerCase().includes(searchTerm) ||
                          (inv.customer_name || '').toLowerCase().includes(searchTerm);
      const matchStatus = filterStatus === 'ALL' || inv.status === filterStatus;
      return matchSearch && matchStatus;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="p-6 text-center text-slate-400">No matching invoices found.</td></tr>`;
      return;
    }

    filtered.forEach(inv => {
      const tr = document.createElement('tr');
      tr.className = 'table-row-hover';
      tr.innerHTML = this.buildInvoiceRowHtml(inv);
      tbody.appendChild(tr);
    });
  }

  buildInvoiceRowHtml(inv) {
    const badgeClass = inv.status === 'PAID IN FULL' ? 'badge-paid' : (inv.status === 'PARTIALLY PAID' ? 'badge-partial' : 'badge-unpaid');
    return `
      <td class="px-4 py-3 font-mono font-bold text-indigo-700">${inv.invoice_number}</td>
      <td class="px-4 py-3 font-semibold text-slate-900">${inv.customer_name}</td>
      <td class="px-4 py-3 text-slate-500">${inv.date}</td>
      <td class="px-4 py-3 text-right font-mono font-bold text-slate-900">${this.formatCurrency(inv.grand_total)}</td>
      <td class="px-4 py-3 text-right font-mono text-emerald-600 font-semibold">${this.formatCurrency(inv.amount_paid)}</td>
      <td class="px-4 py-3 text-right font-mono font-bold text-rose-600">${this.formatCurrency(inv.due_balance)}</td>
      <td class="px-4 py-3 text-center">
        <span class="inline-block px-2.5 py-0.5 rounded-full font-bold text-[11px] ${badgeClass}">${inv.status}</span>
      </td>
      <td class="px-4 py-3 text-right space-x-1">
        <button onclick="app.openPreviewModal('${inv.id}')" class="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]" title="Preview / Print">
          📄 View
        </button>
        ${inv.due_balance > 0 ? `
          <button onclick="app.openRecordPaymentModal('${inv.id}')" class="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px]" title="Add Payment">
            💳 Pay
          </button>
        ` : ''}
      </td>
    `;
  }

  renderCustomersTable() {
    const tbody = document.getElementById('customersTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (this.customers.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">No customers registered yet.</td></tr>`;
      return;
    }

    this.customers.forEach(cust => {
      const tr = document.createElement('tr');
      tr.className = 'table-row-hover';
      const countInvs = this.invoices.filter(i => i.customer_id === cust.id).length;
      const isOwing = (cust.outstanding_balance || 0) > 0;

      tr.innerHTML = `
        <td class="px-4 py-3">
          <div class="font-bold text-slate-900">${cust.name}</div>
          <div class="text-[11px] text-slate-400">${cust.company || ''}</div>
        </td>
        <td class="px-4 py-3 text-slate-500">
          <div>${cust.phone || 'N/A'}</div>
          <div class="text-[11px] text-indigo-600">${cust.email || 'N/A'}</div>
        </td>
        <td class="px-4 py-3 text-right font-mono font-semibold">${this.formatCurrency(cust.total_invoiced || 0)}</td>
        <td class="px-4 py-3 text-right font-mono text-emerald-600 font-semibold">${this.formatCurrency(cust.total_paid || 0)}</td>
        <td class="px-4 py-3 text-right font-mono font-black ${isOwing ? 'text-rose-600' : 'text-slate-700'}">
          ${this.formatCurrency(cust.outstanding_balance || 0)}
        </td>
        <td class="px-4 py-3 text-center">
          <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">${countInvs}</span>
        </td>
        <td class="px-4 py-3 text-right">
          <button onclick="app.filterInvoicesForCustomer('${cust.name}')" class="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded font-semibold text-[11px]">
            Invoices →
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  filterInvoicesForCustomer(name) {
    this.switchTab('invoices');
    const searchInput = document.getElementById('invoiceSearchInput');
    if (searchInput) {
      searchInput.value = name;
      this.renderInvoicesTable();
    }
  }

  renderPaymentsTable() {
    const tbody = document.getElementById('paymentsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (this.payments.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">No payment transactions recorded yet.</td></tr>`;
      return;
    }

    this.payments.forEach(pay => {
      const cust = this.customers.find(c => c.id === pay.customer_id) || { name: 'Customer' };
      const tr = document.createElement('tr');
      tr.className = 'table-row-hover';
      tr.innerHTML = `
        <td class="px-4 py-3 text-slate-600">${pay.payment_date}</td>
        <td class="px-4 py-3 font-mono font-bold text-indigo-700">${pay.invoice_number || 'N/A'}</td>
        <td class="px-4 py-3 font-medium text-slate-900">${cust.name}</td>
        <td class="px-4 py-3">
          <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">${pay.payment_method || 'Cash'}</span>
        </td>
        <td class="px-4 py-3 text-right font-mono font-bold text-emerald-600">${this.formatCurrency(pay.amount)}</td>
        <td class="px-4 py-3 text-slate-500 text-[11px]">${pay.notes || '-'}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  /* ----------------------------------------------------
   * QA BUG TEST SUITE & INTERACTIVE SCENARIOS
   * Direct verification of:
   * Grand Total $1200 with Amount Paid $80 =>
   * Due Balance: $1120, PARTIALLY PAID, Customer Credit: +$1120
   * ---------------------------------------------------- */
  loadPresetScenario(scenarioKey) {
    if (scenarioKey === 'partial_80') {
      this.setupPresetForm(1200, 80);
      this.switchTab('new-invoice');
    } else if (scenarioKey === 'full_1200') {
      this.setupPresetForm(1200, 1200);
      this.switchTab('new-invoice');
    } else if (scenarioKey === 'zero_payment') {
      this.setupPresetForm(1200, 0);
      this.switchTab('new-invoice');
    }
  }

  executeTestCase(caseType) {
    this.switchTab('qa-audit');
    const logBox = document.getElementById('qaConsoleLog');
    const indicator = document.getElementById('qaStatusIndicator');

    const appendLog = (msg, color = 'text-slate-300') => {
      const div = document.createElement('div');
      div.className = color;
      div.textContent = msg;
      logBox.appendChild(div);
      logBox.scrollTop = logBox.scrollHeight;
    };

    indicator.textContent = 'Running Assertions...';
    indicator.className = 'text-amber-400 font-bold';

    let grandTotal, paidNow;
    if (caseType === 'partial_80') {
      grandTotal = 1200;
      paidNow = 80;
      appendLog(`\n========================================`, 'text-indigo-400');
      appendLog(`[TEST 1] EXECUTION: Grand Total $${grandTotal}, Paid Now $${paidNow}`, 'text-amber-300 font-bold');
    } else if (caseType === 'full_1200') {
      grandTotal = 1200;
      paidNow = 1200;
      appendLog(`\n========================================`, 'text-indigo-400');
      appendLog(`[TEST 2] EXECUTION: Grand Total $${grandTotal}, Paid Now $${paidNow} (Full Paid)`, 'text-emerald-300 font-bold');
    } else {
      grandTotal = 1200;
      paidNow = 0;
      appendLog(`\n========================================`, 'text-indigo-400');
      appendLog(`[TEST 3] EXECUTION: Grand Total $${grandTotal}, Paid Now $${paidNow} (Zero Paid)`, 'text-rose-300 font-bold');
    }

    // 1. Calculate via engine
    const acct = this.computeAccounting(grandTotal, paidNow);

    appendLog(`[STEP 1] Formula evaluation: due_balance = grand_total (${grandTotal}) - amount_paid (${paidNow})`);
    appendLog(`         Computed due_balance: $${acct.dueBalance.toFixed(2)}`);
    appendLog(`         Computed payment status: "${acct.status}"`);

    // 2. Perform automated assertions
    let assertionsPassed = true;

    if (caseType === 'partial_80') {
      // Expectation: Due = 1120, Status = PARTIALLY PAID
      if (acct.dueBalance === 1120.00) {
        appendLog(`[PASS] Due balance assertion PASSED: Expected $1,120.00, got $${acct.dueBalance.toFixed(2)}`, 'text-emerald-400');
      } else {
        appendLog(`[FAIL] Due balance assertion FAILED: Expected $1,120.00, got $${acct.dueBalance.toFixed(2)}`, 'text-rose-400 font-bold');
        assertionsPassed = false;
      }

      if (acct.status === 'PARTIALLY PAID') {
        appendLog(`[PASS] Status assertion PASSED: Expected "PARTIALLY PAID", got "${acct.status}"`, 'text-emerald-400');
      } else {
        appendLog(`[FAIL] Status assertion FAILED: Expected "PARTIALLY PAID", got "${acct.status}"`, 'text-rose-400 font-bold');
        assertionsPassed = false;
      }

      if (acct.status !== 'PAID IN FULL') {
        appendLog(`[PASS] Requirement 2 PASSED: Never marked "PAID IN FULL" when due_balance > 0`, 'text-emerald-400');
      } else {
        appendLog(`[FAIL] Requirement 2 FAILED: Marked PAID IN FULL with positive due balance!`, 'text-rose-400 font-bold');
        assertionsPassed = false;
      }
    } else if (caseType === 'full_1200') {
      if (acct.dueBalance === 0.00 && acct.status === 'PAID IN FULL') {
        appendLog(`[PASS] Full payment assertions PASSED: Due $0.00 & Status "PAID IN FULL"`, 'text-emerald-400');
      } else {
        appendLog(`[FAIL] Full payment assertion FAILED`, 'text-rose-400 font-bold');
        assertionsPassed = false;
      }
    } else if (caseType === 'zero_payment') {
      if (acct.dueBalance === 1200.00 && acct.status === 'UNPAID') {
        appendLog(`[PASS] Zero payment assertions PASSED: Due $1,200.00 & Status "UNPAID"`, 'text-emerald-400');
      } else {
        appendLog(`[FAIL] Zero payment assertion FAILED`, 'text-rose-400 font-bold');
        assertionsPassed = false;
      }
    }

    // 3. Create actual verified test transaction into the system
    const targetCust = this.customers[0];
    const initialCustBal = targetCust.outstanding_balance;
    const testInvNum = `QA-${caseType.toUpperCase()}-${Math.floor(Math.random() * 900 + 100)}`;

    const testInvoice = {
      id: 'inv_' + Date.now(),
      invoice_number: testInvNum,
      customer_id: targetCust.id,
      customer_name: targetCust.name,
      subtotal: acct.grandTotal,
      tax_amount: 0,
      grand_total: acct.grandTotal,
      amount_paid: acct.amountPaid,
      due_balance: acct.dueBalance,
      status: acct.status,
      items_json: JSON.stringify([{ description: `QA Test Item (${caseType})`, qty: 1, unit_price: acct.grandTotal, total: acct.grandTotal }]),
      date: new Date().toISOString().split('T')[0],
      due_date: new Date().toISOString().split('T')[0],
      notes: `Automated QA Test Record: ${caseType}`
    };

    if (acct.amountPaid > 0) {
      this.payments.unshift({
        id: 'pay_' + Date.now(),
        invoice_id: testInvoice.id,
        invoice_number: testInvoice.invoice_number,
        customer_id: targetCust.id,
        amount: acct.amountPaid,
        payment_date: testInvoice.date,
        payment_method: 'Bank Transfer',
        notes: `QA initial payment of ${this.formatCurrency(acct.amountPaid)}`
      });
      this.saveLocal('ib_payments', this.payments);
    }

    this.invoices.unshift(testInvoice);
    this.saveLocal('ib_invoices', this.invoices);
    this.recalculateAllCustomerLedgers();

    const finalCustBal = targetCust.outstanding_balance;
    const expectedCustDelta = acct.dueBalance;
    const actualCustDelta = this.roundCent(finalCustBal - initialCustBal);

    appendLog(`[STEP 2] Customer Ledger Impact Check:`);
    appendLog(`         Initial Balance: $${initialCustBal.toFixed(2)}`);
    appendLog(`         New Balance:     $${finalCustBal.toFixed(2)}`);
    appendLog(`         Delta:           +$${actualCustDelta.toFixed(2)} (Expected +$${expectedCustDelta.toFixed(2)})`);

    if (actualCustDelta === expectedCustDelta) {
      appendLog(`[PASS] Customer Outstanding Credit increased precisely by Due Balance (+$${expectedCustDelta.toFixed(2)})`, 'text-emerald-400 font-bold');
    } else {
      appendLog(`[FAIL] Customer credit delta mismatch: Expected +$${expectedCustDelta}, got +$${actualCustDelta}`, 'text-rose-400 font-bold');
      assertionsPassed = false;
    }

    if (assertionsPassed) {
      indicator.textContent = 'All Checks PASSED ✓';
      indicator.className = 'text-emerald-400 font-bold';
      appendLog(`[SUCCESS] Test case completed successfully with 100% accounting accuracy!`, 'text-emerald-300 font-bold');
    } else {
      indicator.textContent = 'Assertion Failed ✕';
      indicator.className = 'text-rose-400 font-bold';
    }

    this.renderAll();
  }

  runAllValidationTests() {
    this.executeTestCase('partial_80');
    setTimeout(() => this.executeTestCase('full_1200'), 500);
    setTimeout(() => this.executeTestCase('zero_payment'), 1000);
  }

  /* ----------------------------------------------------
   * Authentication & OTP Password Reset Workflow
   * Strictly adheres to critical auth response rules:
   * - POST /register does NOT return a token.
   * - Automatic login calls POST /login to extract Bearer token.
   * - OTP workflow sends app_id and email to /request-otp and /reset-password.
   * ---------------------------------------------------- */
  openAuthModal() {
    document.getElementById('authModal').classList.remove('hidden');
    this.setAuthTab('login');
  }

  closeAuthModal() {
    document.getElementById('authModal').classList.add('hidden');
    const msgEl = document.getElementById('authMessage');
    if (msgEl) msgEl.classList.add('hidden');
  }

  setAuthTab(tab) {
    const loginForm = document.getElementById('loginForm');
    const regForm = document.getElementById('registerForm');
    const forgotCont = document.getElementById('forgotPasswordContainer');

    const tabLogin = document.getElementById('authTabLogin');
    const tabRegister = document.getElementById('authTabRegister');
    const tabForgot = document.getElementById('authTabForgot');

    loginForm.classList.add('hidden');
    regForm.classList.add('hidden');
    forgotCont.classList.add('hidden');

    tabLogin.className = 'flex-1 pb-2 text-xs font-bold text-slate-500 hover:text-slate-800';
    tabRegister.className = 'flex-1 pb-2 text-xs font-bold text-slate-500 hover:text-slate-800';
    tabForgot.className = 'flex-1 pb-2 text-xs font-bold text-slate-500 hover:text-slate-800';

    if (tab === 'login') {
      loginForm.classList.remove('hidden');
      tabLogin.className = 'flex-1 pb-2 text-xs font-bold text-indigo-600 border-b-2 border-indigo-600';
    } else if (tab === 'register') {
      regForm.classList.remove('hidden');
      tabRegister.className = 'flex-1 pb-2 text-xs font-bold text-indigo-600 border-b-2 border-indigo-600';
    } else if (tab === 'forgot') {
      forgotCont.classList.remove('hidden');
      tabForgot.className = 'flex-1 pb-2 text-xs font-bold text-indigo-600 border-b-2 border-indigo-600';
      document.getElementById('otpStep1').classList.remove('hidden');
      document.getElementById('otpStep2').classList.add('hidden');
    }
  }

  showAuthMessage(msg, isSuccess = true) {
    const el = document.getElementById('authMessage');
    if (!el) return;
    el.textContent = msg;
    el.className = `text-xs font-medium text-center p-2 rounded-md ${isSuccess ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`;
    el.classList.remove('hidden');
  }

  async handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    try {
      this.showAuthMessage('Authenticating...');
      const res = await fetch(`${this.apiBaseUrl}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: this.appMeta.app_id || 'inventobill',
          email,
          password
        })
      });

      const data = await res.json();
      if (res.ok && data.success && data.token) {
        this.token = data.token;
        this.user = data.user || { email };
        localStorage.setItem('ib_token', this.token);
        localStorage.setItem('ib_user', JSON.stringify(this.user));

        this.showAuthMessage('Login successful!', true);
        this.updateAuthBadge(`Cloud: ${this.user.email}`, 'bg-emerald-500');
        document.getElementById('authModalBtn').classList.add('hidden');
        document.getElementById('logoutBtn').classList.remove('hidden');

        setTimeout(async () => {
          this.closeAuthModal();
          await this.syncFromCloud();
          this.renderAll();
        }, 800);
      } else {
        this.showAuthMessage(data.error || data.message || 'Login failed. Please check credentials.', false);
      }
    } catch (err) {
      this.showAuthMessage('Network error connecting to backend.', false);
    }
  }

  async handleRegister(e) {
    e.preventDefault();
    const email = document.getElementById('registerEmail').value.trim();
    const password = document.getElementById('registerPassword').value;

    try {
      this.showAuthMessage('Creating account...');
      // Step 1: POST /register (Note: never expect a token from /register)
      const regRes = await fetch(`${this.apiBaseUrl}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: this.appMeta.app_id || 'inventobill',
          email,
          password
        })
      });

      const regData = await regRes.json();
      if (!regRes.ok || !regData.success) {
        this.showAuthMessage(regData.error || regData.message || 'Registration failed.', false);
        return;
      }

      this.showAuthMessage('Account created! Authenticating session...', true);

      // Step 2: Automatic login via POST /login to obtain token
      const loginRes = await fetch(`${this.apiBaseUrl}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: this.appMeta.app_id || 'inventobill',
          email,
          password
        })
      });

      const loginData = await loginRes.json();
      if (loginRes.ok && loginData.success && loginData.token) {
        this.token = loginData.token;
        this.user = loginData.user || { email };
        localStorage.setItem('ib_token', this.token);
        localStorage.setItem('ib_user', JSON.stringify(this.user));

        this.updateAuthBadge(`Cloud: ${this.user.email}`, 'bg-emerald-500');
        document.getElementById('authModalBtn').classList.add('hidden');
        document.getElementById('logoutBtn').classList.remove('hidden');

        setTimeout(async () => {
          this.closeAuthModal();
          await this.syncFromCloud();
          this.renderAll();
        }, 800);
      } else {
        this.showAuthMessage('Registered successfully! Please sign in using your password.', true);
        this.setAuthTab('login');
      }
    } catch (err) {
      this.showAuthMessage('Network error during registration.', false);
    }
  }

  async requestOtp() {
    const email = document.getElementById('otpEmail').value.trim();
    if (!email) {
      this.showAuthMessage('Please enter your email to request an OTP.', false);
      return;
    }

    try {
      this.showAuthMessage('Sending OTP...');
      const res = await fetch(`${this.apiBaseUrl}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: this.appMeta.app_id || 'inventobill',
          email: email
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        this.showAuthMessage('OTP sent! Please check your inbox.', true);
        document.getElementById('otpStep1').classList.add('hidden');
        document.getElementById('otpStep2').classList.remove('hidden');
      } else {
        this.showAuthMessage(data.error || data.message || 'Failed to send OTP.', false);
      }
    } catch (err) {
      this.showAuthMessage('Error requesting OTP.', false);
    }
  }

  async resetPasswordWithOtp() {
    const email = document.getElementById('otpEmail').value.trim();
    const otp = document.getElementById('otpCode').value.trim();
    const newPassword = document.getElementById('otpNewPassword').value;

    if (!otp || !newPassword) {
      this.showAuthMessage('Please enter OTP and new password.', false);
      return;
    }

    try {
      this.showAuthMessage('Resetting password...');
      const res = await fetch(`${this.apiBaseUrl}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: this.appMeta.app_id || 'inventobill',
          email: email,
          otp: otp,
          new_password: newPassword
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        this.showAuthMessage('Password reset successfully! You can now log in.', true);
        setTimeout(() => this.setAuthTab('login'), 1500);
      } else {
        this.showAuthMessage(data.error || data.message || 'Invalid or expired OTP.', false);
      }
    } catch (err) {
      this.showAuthMessage('Error resetting password.', false);
    }
  }

  async logout() {
    if (this.token) {
      try {
        await fetch(`${this.apiBaseUrl}/logout`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${this.token}` }
        });
      } catch (e) {
        console.warn('Logout API call:', e);
      }
    }

    this.token = null;
    this.user = null;
    localStorage.removeItem('ib_token');
    localStorage.removeItem('ib_user');

    this.updateAuthBadge('Local Storage Mode', 'bg-amber-500');
    document.getElementById('authModalBtn').classList.remove('hidden');
    document.getElementById('logoutBtn').classList.add('hidden');
    alert('Logged out. System operating in resilient local storage mode.');
  }

  updateAuthBadge(text, colorClass) {
    const textEl = document.getElementById('authStatusText');
    const indicator = document.getElementById('authIndicator');
    if (textEl) textEl.textContent = text;
    if (indicator) {
      indicator.className = `w-2 h-2 rounded-full ${colorClass}`;
    }
  }
}

// Global App Instance
let app;
window.addEventListener('DOMContentLoaded', () => {
  app = new InventoBillApp();
});