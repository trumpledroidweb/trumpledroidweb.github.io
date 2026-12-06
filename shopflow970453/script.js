/**
 * shopflow - Complete Offline Shop & Customer Khata Management Engine
 */

(function () {
  'use strict';

  // --- STORAGE KEYS ---
  const STORAGE_KEYS = {
    PRODUCTS: 'shopflow_products_v1',
    CUSTOMERS: 'shopflow_customers_v1',
    SALES: 'shopflow_sales_v1',
    SETTINGS: 'shopflow_settings_v1',
    LEDGER: 'shopflow_ledger_v1'
  };

  // --- DEFAULT DATA SEED ---
  const DEFAULT_SETTINGS = {
    shopName: 'ShopFlow Retail Hub',
    address: '100 Market St, Suite 4B, City Center',
    phone: '+1 (555) 019-2834',
    currency: '$',
    taxRate: 5.0,
    receiptFooter: 'Thank you for shopping with us! Please visit again.'
  };

  const DEFAULT_PRODUCTS = [
    {
      id: 'p-1',
      name: 'Organic Arabica Coffee Beans 250g',
      sku: 'COF-001',
      category: 'Beverages',
      cost: 4.50,
      price: 8.99,
      stock: 42,
      minStock: 10
    },
    {
      id: 'p-2',
      name: 'Artisan Sourdough Loaf',
      sku: 'BAK-002',
      category: 'Bakery',
      cost: 1.20,
      price: 3.50,
      stock: 18,
      minStock: 8
    },
    {
      id: 'p-3',
      name: 'Cold Pressed Olive Oil 500ml',
      sku: 'GRO-003',
      category: 'Pantry',
      cost: 7.00,
      price: 12.99,
      stock: 14,
      minStock: 6
    },
    {
      id: 'p-4',
      name: 'Raw Forest Honey Jar 350g',
      sku: 'HON-004',
      category: 'Pantry',
      cost: 5.20,
      price: 9.75,
      stock: 4, // Trigger low stock
      minStock: 8
    },
    {
      id: 'p-5',
      name: 'Matcha Green Tea Premium 100g',
      sku: 'TEA-005',
      category: 'Beverages',
      cost: 9.50,
      price: 17.50,
      stock: 22,
      minStock: 5
    },
    {
      id: 'p-6',
      name: 'Dark Chocolate Sea Salt 80g',
      sku: 'SNK-006',
      category: 'Snacks',
      cost: 1.80,
      price: 4.25,
      stock: 3, // Low stock
      minStock: 12
    }
  ];

  const DEFAULT_CUSTOMERS = [
    {
      id: 'c-1',
      name: 'David Miller',
      phone: '+1 (555) 234-5678',
      address: '42 Pine St, Apt 3',
      notes: 'Morning coffee regular',
      balance: 14.50, // Credit balance due
      totalSpent: 128.40,
      createdAt: new Date(Date.now() - 86400000 * 12).toISOString()
    },
    {
      id: 'c-2',
      name: 'Sophia Chen',
      phone: '+1 (555) 876-5432',
      address: '88 Elm Ave',
      notes: 'Weekly pantry shopper',
      balance: 0.00,
      totalSpent: 265.80,
      createdAt: new Date(Date.now() - 86400000 * 30).toISOString()
    },
    {
      id: 'c-3',
      name: 'Marcus Reynolds',
      phone: '+1 (555) 443-9812',
      address: '15 Oak Boulevard',
      notes: 'Khata account approved',
      balance: 32.25,
      totalSpent: 94.25,
      createdAt: new Date(Date.now() - 86400000 * 5).toISOString()
    }
  ];

  // --- STATE CONTAINER ---
  let state = {
    products: [],
    customers: [],
    sales: [],
    settings: { ...DEFAULT_SETTINGS },
    ledger: [],
    cart: [],
    activePaymentMethod: 'cash',
    discountType: 'fixed',
    discountValue: 0,
    selectedPosCustomer: 'walkin',
    currentTab: 'pos'
  };

  // --- LOCAL PERSISTENCE HELPERS ---
  function loadFromStorage() {
    try {
      const storedSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      state.settings = storedSettings ? JSON.parse(storedSettings) : { ...DEFAULT_SETTINGS };

      const storedProds = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      state.products = storedProds ? JSON.parse(storedProds) : [...DEFAULT_PRODUCTS];

      const storedCusts = localStorage.getItem(STORAGE_KEYS.CUSTOMERS);
      state.customers = storedCusts ? JSON.parse(storedCusts) : [...DEFAULT_CUSTOMERS];

      const storedSales = localStorage.getItem(STORAGE_KEYS.SALES);
      state.sales = storedSales ? JSON.parse(storedSales) : [];

      const storedLedger = localStorage.getItem(STORAGE_KEYS.LEDGER);
      state.ledger = storedLedger ? JSON.parse(storedLedger) : [];

      // Save initial seeds if first time
      if (!storedProds) saveProducts();
      if (!storedCusts) saveCustomers();
      if (!storedSettings) saveSettings();
    } catch (e) {
      console.error('Failed to load storage, using in-memory state', e);
    }
  }

  function saveProducts() {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(state.products));
  }

  function saveCustomers() {
    localStorage.setItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(state.customers));
  }

  function saveSales() {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(state.sales));
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  }

  function saveLedger() {
    localStorage.setItem(STORAGE_KEYS.LEDGER, JSON.stringify(state.ledger));
  }

  // --- TOAST NOTIFICATION ---
  function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-message');
    const iconEl = document.getElementById('toast-icon');

    msgEl.textContent = message;
    if (type === 'success') {
      toast.className = 'fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold text-white flex items-center gap-2 transform translate-y-20 opacity-0 transition-all duration-300 pointer-events-none bg-emerald-600';
      iconEl.textContent = '✓';
    } else if (type === 'error') {
      toast.className = 'fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold text-white flex items-center gap-2 transform translate-y-20 opacity-0 transition-all duration-300 pointer-events-none bg-rose-600';
      iconEl.textContent = '✕';
    } else {
      toast.className = 'fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold text-white flex items-center gap-2 transform translate-y-20 opacity-0 transition-all duration-300 pointer-events-none bg-slate-800 border border-slate-700';
      iconEl.textContent = 'ℹ';
    }

    toast.classList.add('show');
    setTimeout(() => {
      toast.classList.remove('show');
    }, 2800);
  }

  // --- CLIENT-SIDE DETERMINISTIC CALCULATIONS ---
  const Calc = {
    // line total for item
    lineTotal(item) {
      return (Number(item.price) || 0) * (Number(item.qty) || 0);
    },

    // cart subtotal
    cartSubtotal(cart) {
      return cart.reduce((acc, item) => acc + Calc.lineTotal(item), 0);
    },

    // compute discount amount
    discountAmount(subtotal, type, val) {
      const v = Number(val) || 0;
      if (type === 'percent') {
        return Math.min(subtotal, (subtotal * v) / 100);
      }
      return Math.min(subtotal, v);
    },

    // compute tax amount
    taxAmount(taxableSubtotal, taxPercent) {
      return (taxableSubtotal * (Number(taxPercent) || 0)) / 100;
    },

    // grand total calculation
    grandTotal(subtotal, discount, tax) {
      return Math.max(0, subtotal - discount + tax);
    },

    // profit margin percentage
    profitMarginPercent(sellPrice, costPrice) {
      const sp = Number(sellPrice) || 0;
      const cp = Number(costPrice) || 0;
      if (sp <= 0) return 0;
      return ((sp - cp) / sp) * 100;
    },

    // format monetary value
    formatMoney(amount) {
      const curr = state.settings.currency || '$';
      const num = Number(amount) || 0;
      return `${curr}${num.toFixed(2)}`;
    }
  };

  // --- TIME & CLOCK ---
  function initClock() {
    function update() {
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const dateStr = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      const timeEl = document.getElementById('live-time');
      const dateEl = document.getElementById('live-date');
      if (timeEl) timeEl.textContent = timeStr;
      if (dateEl) dateEl.textContent = dateStr;
    }
    update();
    setInterval(update, 1000);
  }

  // --- NAVIGATION TAB SWITCHER ---
  window.switchTab = function (tabName) {
    state.currentTab = tabName;
    document.querySelectorAll('.tab-view').forEach(view => view.classList.add('hidden'));

    const targetView = document.getElementById(`view-${tabName}`);
    if (targetView) targetView.classList.remove('hidden');

    // Update nav buttons
    document.querySelectorAll('.nav-btn').forEach(btn => {
      if (btn.getAttribute('data-tab') === tabName) {
        btn.className = 'nav-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25';
      } else {
        btn.className = 'nav-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors';
      }
    });

    // Update header labels
    const pageTitle = document.getElementById('page-title');
    const pageSubtitle = document.getElementById('page-subtitle');
    const titles = {
      pos: ['Point of Sale', 'Quick Checkout Mode'],
      dashboard: ['Business Overview', 'Real-time Metrics'],
      inventory: ['Inventory & Stock', 'SKU Catalog & Alert Levels'],
      customers: ['Customers & Khata Ledger', 'Credit & Contact Directory'],
      sales: ['Sales Receipts', 'Order History & Re-printing'],
      analytics: ['Business Reports', 'Margins & Performance'],
      settings: ['Settings & Data Backup', 'Offline Sync & Configuration']
    };

    if (titles[tabName]) {
      pageTitle.textContent = titles[tabName][0];
      pageSubtitle.textContent = titles[tabName][1];
    }

    // Refresh specific view contents
    if (tabName === 'dashboard') renderDashboard();
    if (tabName === 'inventory') renderInventoryTable();
    if (tabName === 'customers') renderCustomersTable();
    if (tabName === 'sales') renderSalesTable();
    if (tabName === 'analytics') renderAnalyticsView();
    if (tabName === 'pos') renderPosProducts();
  };

  // --- 1. POS LOGIC ---
  function renderPosCategories() {
    const container = document.getElementById('pos-category-pills');
    if (!container) return;

    const categories = ['all', ...new Set(state.products.map(p => p.category || 'General'))];
    container.innerHTML = categories.map(cat => `
      <button data-cat="${cat}" class="cat-pill ${cat === 'all' ? 'active' : ''} px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-300 hover:text-white shrink-0 capitalize">
        ${cat}
      </button>
    `).join('');

    container.querySelectorAll('.cat-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.cat-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderPosProducts();
      });
    });
  }

  function renderPosProducts() {
    const grid = document.getElementById('pos-product-grid');
    const emptyState = document.getElementById('pos-empty-state');
    if (!grid) return;

    const query = (document.getElementById('pos-search-input')?.value || '').toLowerCase().trim();
    const activePill = document.querySelector('#pos-category-pills .cat-pill.active');
    const activeCat = activePill ? activePill.getAttribute('data-cat') : 'all';

    const filtered = state.products.filter(p => {
      const matchCat = (activeCat === 'all' || p.category === activeCat);
      const matchQuery = !query ||
        p.name.toLowerCase().includes(query) ||
        (p.sku && p.sku.toLowerCase().includes(query)) ||
        (p.category && p.category.toLowerCase().includes(query));
      return matchCat && matchQuery;
    });

    if (filtered.length === 0) {
      grid.innerHTML = '';
      emptyState.classList.remove('hidden');
      return;
    }
    emptyState.classList.add('hidden');

    grid.innerHTML = filtered.map(p => {
      const isOutOfStock = p.stock <= 0;
      const isLowStock = p.stock <= p.minStock && !isOutOfStock;

      return `
        <div class="pos-card bg-slate-800/80 hover:bg-slate-800 border ${isLowStock ? 'border-amber-500/40' : 'border-slate-700/70'} p-3 rounded-xl flex flex-col justify-between cursor-pointer transition active:scale-95 group relative overflow-hidden" data-id="${p.id}">
          <div>
            <div class="flex items-start justify-between gap-1 mb-1.5">
              <span class="text-[10px] font-mono font-medium text-slate-400 truncate">${p.sku || 'SKU-NA'}</span>
              ${isOutOfStock ? `
                <span class="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">Out</span>
              ` : isLowStock ? `
                <span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">Low (${p.stock})</span>
              ` : `
                <span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-medium">${p.stock} in stock</span>
              `}
            </div>
            <h4 class="text-xs font-bold text-white group-hover:text-emerald-400 line-clamp-2 leading-snug">${p.name}</h4>
          </div>

          <div class="mt-3 pt-2 border-t border-slate-700/60 flex items-center justify-between">
            <span class="text-sm font-black font-mono text-emerald-400">${Calc.formatMoney(p.price)}</span>
            <button class="w-6 h-6 rounded-lg bg-emerald-500/20 group-hover:bg-emerald-500 text-emerald-400 group-hover:text-slate-950 flex items-center justify-center font-bold text-sm transition">
              +
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Attach click to add to cart
    grid.querySelectorAll('.pos-card').forEach(card => {
      card.addEventListener('click', () => {
        const prodId = card.getAttribute('data-id');
        addToCart(prodId);
      });
    });
  }

  function addToCart(productId) {
    const product = state.products.find(p => p.id === productId);
    if (!product) return;

    if (product.stock <= 0) {
      showToast(`${product.name} is out of stock!`, 'error');
      return;
    }

    const existing = state.cart.find(item => item.id === productId);
    if (existing) {
      if (existing.qty + 1 > product.stock) {
        showToast(`Cannot add more than ${product.stock} units in stock`, 'error');
        return;
      }
      existing.qty += 1;
    } else {
      state.cart.push({
        id: product.id,
        name: product.name,
        price: Number(product.price),
        cost: Number(product.cost) || 0,
        sku: product.sku,
        qty: 1
      });
    }

    renderCart();
  }

  function updateCartQty(productId, delta) {
    const item = state.cart.find(i => i.id === productId);
    if (!item) return;

    const prod = state.products.find(p => p.id === productId);
    const newQty = item.qty + delta;

    if (newQty <= 0) {
      state.cart = state.cart.filter(i => i.id !== productId);
    } else {
      if (prod && newQty > prod.stock) {
        showToast(`Stock limit reached (${prod.stock} max)`, 'error');
        return;
      }
      item.qty = newQty;
    }

    renderCart();
  }

  function renderCart() {
    const cartList = document.getElementById('pos-cart-list');
    const emptyPlaceholder = document.getElementById('pos-cart-empty');
    if (!cartList) return;

    if (state.cart.length === 0) {
      cartList.innerHTML = '';
      if (emptyPlaceholder) cartList.appendChild(emptyPlaceholder);
      emptyPlaceholder.classList.remove('hidden');
      updateBillingCalculations();
      return;
    }

    cartList.innerHTML = state.cart.map(item => `
      <div class="bg-slate-800/80 border border-slate-700/80 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
        <div class="flex-1 min-w-0">
          <h5 class="font-bold text-white truncate">${item.name}</h5>
          <div class="text-[11px] text-slate-400 font-mono">
            ${Calc.formatMoney(item.price)} × ${item.qty} = <span class="text-emerald-400 font-semibold">${Calc.formatMoney(Calc.lineTotal(item))}</span>
          </div>
        </div>

        <!-- Quantity Controls -->
        <div class="flex items-center gap-1.5 shrink-0 bg-slate-900 border border-slate-700 rounded-lg p-1">
          <button data-action="decrease" data-id="${item.id}" class="w-5 h-5 rounded flex items-center justify-center text-slate-300 hover:bg-slate-800 font-bold">-</button>
          <span class="w-6 text-center font-mono font-bold text-white text-xs">${item.qty}</span>
          <button data-action="increase" data-id="${item.id}" class="w-5 h-5 rounded flex items-center justify-center text-slate-300 hover:bg-slate-800 font-bold">+</button>
        </div>
      </div>
    `).join('');

    // Attach listeners
    cartList.querySelectorAll('button[data-action="increase"]').forEach(btn => {
      btn.addEventListener('click', () => updateCartQty(btn.getAttribute('data-id'), 1));
    });
    cartList.querySelectorAll('button[data-action="decrease"]').forEach(btn => {
      btn.addEventListener('click', () => updateCartQty(btn.getAttribute('data-id'), -1));
    });

    updateBillingCalculations();
  }

  function updateBillingCalculations() {
    const subtotal = Calc.cartSubtotal(state.cart);
    const discType = document.getElementById('cart-discount-type')?.value || 'fixed';
    const discInputVal = parseFloat(document.getElementById('cart-discount-val')?.value || 0) || 0;
    const discountAmt = Calc.discountAmount(subtotal, discType, discInputVal);

    const taxableSubtotal = Math.max(0, subtotal - discountAmt);
    const taxRate = parseFloat(state.settings.taxRate) || 0;
    const taxAmt = Calc.taxAmount(taxableSubtotal, taxRate);
    const grandTotal = Calc.grandTotal(subtotal, discountAmt, taxAmt);

    // Update UI elements
    const subtotalEl = document.getElementById('cart-subtotal');
    const discDispEl = document.getElementById('cart-discount-display');
    const taxRateDisp = document.getElementById('cart-tax-rate-display');
    const taxEl = document.getElementById('cart-tax');
    const grandTotalEl = document.getElementById('cart-grand-total');

    if (subtotalEl) subtotalEl.textContent = Calc.formatMoney(subtotal);
    if (discDispEl) discDispEl.textContent = `-${Calc.formatMoney(discountAmt)}`;
    if (taxRateDisp) taxRateDisp.textContent = `${taxRate}%`;
    if (taxEl) taxEl.textContent = Calc.formatMoney(taxAmt);
    if (grandTotalEl) grandTotalEl.textContent = Calc.formatMoney(grandTotal);

    // Calculate cash change
    const cashInput = parseFloat(document.getElementById('cart-cash-received')?.value || 0) || 0;
    const changeDueEl = document.getElementById('cart-change-due');
    if (changeDueEl) {
      const change = Math.max(0, cashInput - grandTotal);
      changeDueEl.textContent = Calc.formatMoney(change);
    }
  }

  function populateCustomerSelect() {
    const select = document.getElementById('pos-customer-select');
    if (!select) return;

    const previousVal = select.value;
    select.innerHTML = '<option value="walkin">Walk-in Customer (Cash)</option>';

    state.customers.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.name} (${c.phone || 'No phone'})${c.balance > 0 ? ` [Due: ${Calc.formatMoney(c.balance)}]` : ''}`;
      select.appendChild(opt);
    });

    if (previousVal && Array.from(select.options).some(o => o.value === previousVal)) {
      select.value = previousVal;
    }
    updateCustomerDueWarning();
  }

  function updateCustomerDueWarning() {
    const select = document.getElementById('pos-customer-select');
    const warnBox = document.getElementById('pos-customer-due-warning');
    const dueVal = document.getElementById('pos-customer-due-val');
    if (!select || !warnBox) return;

    if (select.value === 'walkin') {
      warnBox.classList.add('hidden');
      return;
    }

    const customer = state.customers.find(c => c.id === select.value);
    if (customer && customer.balance > 0) {
      dueVal.textContent = Calc.formatMoney(customer.balance);
      warnBox.classList.remove('hidden');
    } else {
      warnBox.classList.add('hidden');
    }
  }

  function handleCheckout() {
    if (state.cart.length === 0) {
      showToast('Please add items to cart before checkout', 'error');
      return;
    }

    const subtotal = Calc.cartSubtotal(state.cart);
    const discType = document.getElementById('cart-discount-type')?.value || 'fixed';
    const discInputVal = parseFloat(document.getElementById('cart-discount-val')?.value || 0) || 0;
    const discountAmt = Calc.discountAmount(subtotal, discType, discInputVal);
    const taxableSubtotal = Math.max(0, subtotal - discountAmt);
    const taxRate = parseFloat(state.settings.taxRate) || 0;
    const taxAmt = Calc.taxAmount(taxableSubtotal, taxRate);
    const grandTotal = Calc.grandTotal(subtotal, discountAmt, taxAmt);

    const custSelect = document.getElementById('pos-customer-select');
    const customerId = custSelect ? custSelect.value : 'walkin';
    const customer = state.customers.find(c => c.id === customerId);
    const customerName = customer ? customer.name : 'Walk-in Customer';

    // Verify stock availability
    for (const item of state.cart) {
      const prod = state.products.find(p => p.id === item.id);
      if (!prod || prod.stock < item.qty) {
        showToast(`Insufficient stock for ${item.name}`, 'error');
        return;
      }
    }

    // Deduct stock
    state.cart.forEach(item => {
      const prod = state.products.find(p => p.id === item.id);
      if (prod) {
        prod.stock = Math.max(0, prod.stock - item.qty);
      }
    });
    saveProducts();

    // Prepare Sale Record
    const invoiceNum = 'INV-' + (1000 + state.sales.length + 1);
    const saleRecord = {
      id: 'sale-' + Date.now(),
      invoiceNumber: invoiceNum,
      timestamp: new Date().toISOString(),
      customerId: customerId,
      customerName: customerName,
      items: JSON.parse(JSON.stringify(state.cart)),
      subtotal: subtotal,
      discount: discountAmt,
      tax: taxAmt,
      grandTotal: grandTotal,
      paymentMethod: state.activePaymentMethod
    };

    state.sales.unshift(saleRecord);
    saveSales();

    // Customer balance update if credit sale
    if (customer && customerId !== 'walkin') {
      customer.totalSpent = (customer.totalSpent || 0) + grandTotal;

      if (state.activePaymentMethod === 'credit') {
        customer.balance = (customer.balance || 0) + grandTotal;

        // Add ledger record
        state.ledger.unshift({
          id: 'led-' + Date.now(),
          customerId: customer.id,
          invoiceNumber: invoiceNum,
          type: 'credit_sale',
          amount: grandTotal,
          note: `Invoice ${invoiceNum} on credit`,
          timestamp: new Date().toISOString()
        });
        saveLedger();
      }
      saveCustomers();
    }

    // Show thermal receipt
    displayReceiptModal(saleRecord);

    // Reset Cart
    state.cart = [];
    document.getElementById('cart-discount-val').value = 0;
    const cashRec = document.getElementById('cart-cash-received');
    if (cashRec) cashRec.value = '';

    renderCart();
    renderPosProducts();
    updateBadges();
    showToast(`Bill ${invoiceNum} completed successfully!`, 'success');
  }

  // --- 2. THERMAL RECEIPT GENERATION ---
  function displayReceiptModal(sale) {
    const container = document.getElementById('printable-receipt-area');
    const modal = document.getElementById('modal-receipt');
    if (!container || !modal) return;

    const dateFormatted = new Date(sale.timestamp).toLocaleString();

    container.innerHTML = `
      <div class="text-center pb-3 border-b border-dashed border-slate-300">
        <h2 class="font-extrabold text-base tracking-tight">${state.settings.shopName}</h2>
        <p class="text-[11px] text-slate-600">${state.settings.address}</p>
        <p class="text-[11px] text-slate-600">Tel: ${state.settings.phone}</p>
      </div>

      <div class="py-2.5 border-b border-dashed border-slate-300 text-[11px] space-y-0.5">
        <div class="flex justify-between">
          <span>Bill No: <strong>${sale.invoiceNumber}</strong></span>
          <span>${dateFormatted.split(',')[0]}</span>
        </div>
        <div class="flex justify-between">
          <span>Customer: ${sale.customerName}</span>
          <span class="capitalize font-semibold">${sale.paymentMethod}</span>
        </div>
      </div>

      <!-- Items Table -->
      <div class="py-2.5 border-b border-dashed border-slate-300">
        <table class="w-full text-[11px]">
          <thead>
            <tr class="text-slate-600 border-b border-slate-200">
              <th class="text-left pb-1 font-semibold">Item</th>
              <th class="text-center pb-1 font-semibold">Qty</th>
              <th class="text-right pb-1 font-semibold">Price</th>
              <th class="text-right pb-1 font-semibold">Total</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${sale.items.map(it => `
              <tr>
                <td class="py-1 pr-1 truncate max-w-[120px]">${it.name}</td>
                <td class="py-1 text-center font-mono">${it.qty}</td>
                <td class="py-1 text-right font-mono">${Calc.formatMoney(it.price)}</td>
                <td class="py-1 text-right font-mono font-semibold">${Calc.formatMoney(it.price * it.qty)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <!-- Totals Summary -->
      <div class="py-2.5 space-y-1 text-[11px] border-b border-dashed border-slate-300">
        <div class="flex justify-between text-slate-600">
          <span>Subtotal:</span>
          <span class="font-mono font-semibold">${Calc.formatMoney(sale.subtotal)}</span>
        </div>
        ${sale.discount > 0 ? `
          <div class="flex justify-between text-rose-600">
            <span>Discount:</span>
            <span class="font-mono font-semibold">-${Calc.formatMoney(sale.discount)}</span>
          </div>
        ` : ''}
        <div class="flex justify-between text-slate-600">
          <span>Tax / GST:</span>
          <span class="font-mono font-semibold">${Calc.formatMoney(sale.tax)}</span>
        </div>
        <div class="flex justify-between text-sm font-bold pt-1 border-t border-slate-300">
          <span>Grand Total:</span>
          <span class="font-mono">${Calc.formatMoney(sale.grandTotal)}</span>
        </div>
      </div>

      <div class="text-center pt-3 text-[10px] text-slate-500">
        <p>${state.settings.receiptFooter}</p>
        <p class="mt-1 font-mono text-[9px]">Generated by ShopFlow Offline Hub</p>
      </div>
    `;

    modal.classList.remove('hidden');
  }

  // --- 3. DASHBOARD METRICS ---
  function renderDashboard() {
    // 1. Today sales calculation
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todaySales = state.sales.filter(s => new Date(s.timestamp) >= todayStart);
    const todaySalesTotal = todaySales.reduce((sum, s) => sum + s.grandTotal, 0);

    document.getElementById('dash-today-sales').textContent = Calc.formatMoney(todaySalesTotal);
    document.getElementById('dash-today-count').textContent = `${todaySales.length} orders completed today`;

    // 2. Customer Credit Due
    const totalDue = state.customers.reduce((sum, c) => sum + (c.balance || 0), 0);
    const dueCount = state.customers.filter(c => (c.balance || 0) > 0).length;
    document.getElementById('dash-total-due').textContent = Calc.formatMoney(totalDue);
    document.getElementById('dash-due-count').textContent = `${dueCount} customers with unpaid balance`;

    // 3. Stock valuation
    const stockValuation = state.products.reduce((sum, p) => sum + ((p.cost || 0) * (p.stock || 0)), 0);
    document.getElementById('dash-stock-value').textContent = Calc.formatMoney(stockValuation);
    document.getElementById('dash-stock-items').textContent = `${state.products.length} catalog items`;

    // 4. Low stock count
    const lowStockItems = state.products.filter(p => p.stock <= p.minStock);
    document.getElementById('dash-low-stock-count').textContent = lowStockItems.length;

    // 5. Recent Sales Table (Dashboard slice)
    const recentTable = document.getElementById('dash-recent-sales-tbody');
    if (recentTable) {
      if (state.sales.length === 0) {
        recentTable.innerHTML = '<tr><td colspan="5" class="py-4 text-center text-slate-500">No sales recorded yet</td></tr>';
      } else {
        recentTable.innerHTML = state.sales.slice(0, 5).map(sale => `
          <tr class="hover:bg-slate-800/40">
            <td class="py-2.5 font-mono text-emerald-400 font-semibold">${sale.invoiceNumber}</td>
            <td class="py-2.5 text-white font-medium truncate max-w-[140px]">${sale.customerName}</td>
            <td class="py-2.5 text-slate-400 font-mono">${sale.items.length} items</td>
            <td class="py-2.5">
              <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                sale.paymentMethod === 'credit' ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-800 text-slate-300'
              }">${sale.paymentMethod}</span>
            </td>
            <td class="py-2.5 text-right font-mono font-bold text-white">${Calc.formatMoney(sale.grandTotal)}</td>
          </tr>
        `).join('');
      }
    }

    // 6. Stock Attention Needed List
    const lowStockList = document.getElementById('dash-low-stock-list');
    if (lowStockList) {
      if (lowStockItems.length === 0) {
        lowStockList.innerHTML = '<li class="text-slate-500 italic">All items well stocked!</li>';
      } else {
        lowStockList.innerHTML = lowStockItems.slice(0, 4).map(p => `
          <li class="flex items-center justify-between p-2 rounded-lg bg-slate-800/60 border border-slate-700/60">
            <span class="text-white font-medium truncate max-w-[150px]">${p.name}</span>
            <span class="font-mono text-xs font-bold text-amber-400">${p.stock} left (alert: ${p.minStock})</span>
          </li>
        `).join('');
      }
    }
  }

  // --- 4. INVENTORY LOGIC ---
  function renderInventoryTable() {
    const tbody = document.getElementById('inventory-table-tbody');
    const catSelect = document.getElementById('inventory-filter-category');
    if (!tbody) return;

    // Populate category dropdown
    if (catSelect) {
      const currentVal = catSelect.value;
      const categories = ['all', ...new Set(state.products.map(p => p.category || 'General'))];
      catSelect.innerHTML = categories.map(cat => `
        <option value="${cat}" ${cat === currentVal ? 'selected' : ''}>${cat === 'all' ? 'All Categories' : cat}</option>
      `).join('');
    }

    const query = (document.getElementById('inventory-search')?.value || '').toLowerCase().trim();
    const activeCat = catSelect ? catSelect.value : 'all';
    const lowOnly = document.getElementById('inventory-filter-low')?.classList.contains('active-filter');

    const filtered = state.products.filter(p => {
      const matchCat = activeCat === 'all' || p.category === activeCat;
      const matchLow = !lowOnly || p.stock <= p.minStock;
      const matchQuery = !query ||
        p.name.toLowerCase().includes(query) ||
        (p.sku && p.sku.toLowerCase().includes(query)) ||
        (p.category && p.category.toLowerCase().includes(query));
      return matchCat && matchLow && matchQuery;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center py-8 text-slate-500">No products match the selected criteria</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(p => {
      const margin = Calc.profitMarginPercent(p.price, p.cost);
      const isOutOfStock = p.stock <= 0;
      const isLow = p.stock <= p.minStock && !isOutOfStock;

      return `
        <tr class="hover:bg-slate-800/50">
          <td class="p-3.5">
            <div class="font-bold text-white">${p.name}</div>
            <div class="text-[11px] text-slate-400 font-mono">${p.sku || 'No SKU'}</div>
          </td>
          <td class="p-3.5 text-slate-300 font-medium">${p.category || 'General'}</td>
          <td class="p-3.5 text-right font-mono text-slate-300">${Calc.formatMoney(p.cost)}</td>
          <td class="p-3.5 text-right font-mono font-bold text-emerald-400">${Calc.formatMoney(p.price)}</td>
          <td class="p-3.5 text-right font-mono font-medium ${margin >= 40 ? 'text-teal-400' : 'text-slate-300'}">
            ${margin.toFixed(1)}%
          </td>
          <td class="p-3.5 text-center font-mono font-bold text-white">
            ${p.stock}
          </td>
          <td class="p-3.5 text-center">
            ${isOutOfStock ? `
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">Out of Stock</span>
            ` : isLow ? `
              <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">Low Stock</span>
            ` : `
              <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Optimal</span>
            `}
          </td>
          <td class="p-3.5 text-right space-x-1.5">
            <button data-action="quick-stock" data-id="${p.id}" title="Quick Add +5 Stock" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 font-bold text-xs">
              +5
            </button>
            <button data-action="edit-product" data-id="${p.id}" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs">
              Edit
            </button>
            <button data-action="delete-product" data-id="${p.id}" class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 text-xs">
              Delete
            </button>
          </td>
        </tr>
      `;
    }).join('');

    // Attach actions
    tbody.querySelectorAll('button[data-action="quick-stock"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const prod = state.products.find(p => p.id === id);
        if (prod) {
          prod.stock += 5;
          saveProducts();
          renderInventoryTable();
          updateBadges();
          showToast(`Added 5 units to ${prod.name}`);
        }
      });
    });

    tbody.querySelectorAll('button[data-action="edit-product"]').forEach(btn => {
      btn.addEventListener('click', () => openProductModal(btn.getAttribute('data-id')));
    });

    tbody.querySelectorAll('button[data-action="delete-product"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const prod = state.products.find(p => p.id === id);
        if (prod && confirm(`Are you sure you want to delete "${prod.name}"?`)) {
          state.products = state.products.filter(p => p.id !== id);
          saveProducts();
          renderInventoryTable();
          renderPosProducts();
          updateBadges();
          showToast('Product removed');
        }
      });
    });
  }

  function openProductModal(productId = null) {
    const modal = document.getElementById('modal-product');
    const form = document.getElementById('form-product');
    const title = document.getElementById('modal-product-title');
    if (!modal || !form) return;

    form.reset();
    document.getElementById('prod-margin-calc').textContent = '0.00%';

    if (productId) {
      const prod = state.products.find(p => p.id === productId);
      if (prod) {
        title.textContent = 'Edit Product';
        document.getElementById('prod-id').value = prod.id;
        document.getElementById('prod-name').value = prod.name;
        document.getElementById('prod-sku').value = prod.sku || '';
        document.getElementById('prod-category').value = prod.category || '';
        document.getElementById('prod-cost').value = prod.cost;
        document.getElementById('prod-price').value = prod.price;
        document.getElementById('prod-stock').value = prod.stock;
        document.getElementById('prod-min-stock').value = prod.minStock;
        updateProductMarginPreview();
      }
    } else {
      title.textContent = 'Add New Inventory Item';
      document.getElementById('prod-id').value = '';
    }

    modal.classList.remove('hidden');
  }

  function updateProductMarginPreview() {
    const cost = parseFloat(document.getElementById('prod-cost')?.value || 0) || 0;
    const price = parseFloat(document.getElementById('prod-price')?.value || 0) || 0;
    const margin = Calc.profitMarginPercent(price, cost);
    const profit = Math.max(0, price - cost);
    const marginEl = document.getElementById('prod-margin-calc');
    if (marginEl) {
      marginEl.textContent = `${margin.toFixed(2)}% (${Calc.formatMoney(profit)} profit / unit)`;
    }
  }

  // --- 5. CUSTOMER DIRECTORY & KHATA LEDGER ---
  function renderCustomersTable() {
    const tbody = document.getElementById('customers-table-tbody');
    if (!tbody) return;

    // Update summary stats
    const totalSpentAll = state.customers.reduce((sum, c) => sum + (c.totalSpent || 0), 0);
    const totalDueAll = state.customers.reduce((sum, c) => sum + (c.balance || 0), 0);

    document.getElementById('cust-stat-total').textContent = state.customers.length;
    document.getElementById('cust-stat-credit').textContent = Calc.formatMoney(totalDueAll);
    document.getElementById('cust-stat-lifetime').textContent = Calc.formatMoney(totalSpentAll);

    const query = (document.getElementById('customer-search-input')?.value || '').toLowerCase().trim();
    const filtered = state.customers.filter(c => {
      return !query ||
        c.name.toLowerCase().includes(query) ||
        (c.phone && c.phone.toLowerCase().includes(query)) ||
        (c.address && c.address.toLowerCase().includes(query));
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-8 text-slate-500">No customers found</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(c => `
      <tr class="hover:bg-slate-800/50">
        <td class="p-3.5">
          <div class="font-bold text-white">${c.name}</div>
          <div class="text-[11px] text-slate-400">${c.notes || 'No notes'}</div>
        </td>
        <td class="p-3.5 font-mono text-slate-300">${c.phone || '-'}</td>
        <td class="p-3.5 text-slate-400 truncate max-w-[180px]">${c.address || '-'}</td>
        <td class="p-3.5 text-right font-mono font-medium text-emerald-400">${Calc.formatMoney(c.totalSpent || 0)}</td>
        <td class="p-3.5 text-right font-mono font-bold ${c.balance > 0 ? 'text-rose-400' : 'text-slate-400'}">
          ${Calc.formatMoney(c.balance || 0)}
        </td>
        <td class="p-3.5 text-right space-x-1.5">
          <button data-action="view-ledger" data-id="${c.id}" class="px-2 py-1 rounded-lg bg-teal-500/20 text-teal-300 hover:bg-teal-500/30 font-semibold text-xs border border-teal-500/30">
            Khata Ledger
          </button>
          <button data-action="edit-customer" data-id="${c.id}" class="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs">
            Edit
          </button>
          <button data-action="delete-customer" data-id="${c.id}" class="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 text-xs">
            Delete
          </button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('button[data-action="view-ledger"]').forEach(btn => {
      btn.addEventListener('click', () => openLedgerModal(btn.getAttribute('data-id')));
    });

    tbody.querySelectorAll('button[data-action="edit-customer"]').forEach(btn => {
      btn.addEventListener('click', () => openCustomerModal(btn.getAttribute('data-id')));
    });

    tbody.querySelectorAll('button[data-action="delete-customer"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const c = state.customers.find(item => item.id === id);
        if (c && confirm(`Delete customer account for "${c.name}"?`)) {
          state.customers = state.customers.filter(item => item.id !== id);
          saveCustomers();
          renderCustomersTable();
          populateCustomerSelect();
          updateBadges();
          showToast('Customer record deleted');
        }
      });
    });
  }

  function openCustomerModal(customerId = null) {
    const modal = document.getElementById('modal-customer');
    const form = document.getElementById('form-customer');
    const title = document.getElementById('modal-customer-title');
    if (!modal || !form) return;

    form.reset();
    if (customerId) {
      const c = state.customers.find(item => item.id === customerId);
      if (c) {
        title.textContent = 'Edit Customer Details';
        document.getElementById('cust-id').value = c.id;
        document.getElementById('cust-name').value = c.name;
        document.getElementById('cust-phone').value = c.phone || '';
        document.getElementById('cust-address').value = c.address || '';
        document.getElementById('cust-notes').value = c.notes || '';
      }
    } else {
      title.textContent = 'Add New Customer';
      document.getElementById('cust-id').value = '';
    }

    modal.classList.remove('hidden');
  }

  let activeLedgerCustomerId = null;

  function openLedgerModal(customerId) {
    const modal = document.getElementById('modal-ledger');
    const cust = state.customers.find(c => c.id === customerId);
    if (!modal || !cust) return;

    activeLedgerCustomerId = customerId;
    document.getElementById('ledger-customer-name').textContent = `${cust.name} - Ledger Account`;
    document.getElementById('ledger-customer-phone').textContent = `Phone: ${cust.phone || 'N/A'} | Address: ${cust.address || 'N/A'}`;
    document.getElementById('ledger-current-due').textContent = Calc.formatMoney(cust.balance || 0);

    renderLedgerEntries(customerId);
    modal.classList.remove('hidden');
  }

  function renderLedgerEntries(customerId) {
    const list = document.getElementById('ledger-entries-list');
    if (!list) return;

    const entries = state.ledger.filter(l => l.customerId === customerId);
    if (entries.length === 0) {
      list.innerHTML = '<div class="text-center py-6 text-slate-500 text-xs">No prior credit or repayment entries logged.</div>';
      return;
    }

    list.innerHTML = entries.map(e => {
      const isCredit = e.type === 'credit_sale';
      const dateStr = new Date(e.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

      return `
        <div class="p-2.5 rounded-xl bg-slate-800 border ${isCredit ? 'border-rose-500/30' : 'border-emerald-500/30'} flex items-center justify-between text-xs">
          <div>
            <div class="font-bold ${isCredit ? 'text-rose-300' : 'text-emerald-300'}">
              ${isCredit ? 'Credit Added (Sale)' : 'Payment Received'}
            </div>
            <div class="text-[11px] text-slate-400">${e.note || ''} &bull; ${dateStr}</div>
          </div>
          <div class="font-mono font-bold text-sm ${isCredit ? 'text-rose-400' : 'text-emerald-400'}">
            ${isCredit ? '+' : '-'}${Calc.formatMoney(e.amount)}
          </div>
        </div>
      `;
    }).join('');
  }

  // --- 6. SALES RECEIPTS HISTORY ---
  function renderSalesTable() {
    const tbody = document.getElementById('sales-history-tbody');
    if (!tbody) return;

    const countEl = document.getElementById('sales-total-count');
    if (countEl) countEl.textContent = state.sales.length;

    const query = (document.getElementById('sales-search-input')?.value || '').toLowerCase().trim();
    const payFilter = document.getElementById('sales-filter-payment')?.value || 'all';

    const filtered = state.sales.filter(s => {
      const matchPay = payFilter === 'all' || s.paymentMethod === payFilter;
      const matchQuery = !query ||
        s.invoiceNumber.toLowerCase().includes(query) ||
        s.customerName.toLowerCase().includes(query);
      return matchPay && matchQuery;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center py-8 text-slate-500">No sales receipts found</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(s => {
      const date = new Date(s.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      return `
        <tr class="hover:bg-slate-800/50">
          <td class="p-3.5 font-mono font-bold text-emerald-400">${s.invoiceNumber}</td>
          <td class="p-3.5 text-slate-400 font-mono text-[11px]">${date}</td>
          <td class="p-3.5 font-medium text-white">${s.customerName}</td>
          <td class="p-3.5 text-slate-300 font-mono">${s.items.length} items</td>
          <td class="p-3.5">
            <span class="px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
              s.paymentMethod === 'credit' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-slate-800 text-slate-300 border border-slate-700'
            }">${s.paymentMethod}</span>
          </td>
          <td class="p-3.5 text-right font-mono text-slate-400">
            ${s.discount > 0 ? `-${Calc.formatMoney(s.discount)} / ` : ''}+${Calc.formatMoney(s.tax)}
          </td>
          <td class="p-3.5 text-right font-mono font-black text-white text-sm">${Calc.formatMoney(s.grandTotal)}</td>
          <td class="p-3.5 text-center">
            <button data-action="view-receipt" data-id="${s.id}" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">
              Print / View
            </button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('button[data-action="view-receipt"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const sale = state.sales.find(s => s.id === id);
        if (sale) displayReceiptModal(sale);
      });
    });
  }

  // --- 7. ANALYTICS & REPORTS LOGIC ---
  function renderAnalyticsView() {
    // 1. Total revenue
    const totalRev = state.sales.reduce((sum, s) => sum + s.grandTotal, 0);
    const totalTax = state.sales.reduce((sum, s) => sum + (s.tax || 0), 0);

    // 2. Cost of goods sold (COGS)
    let totalCogs = 0;
    state.sales.forEach(sale => {
      sale.items.forEach(item => {
        const cost = Number(item.cost) || 0;
        totalCogs += cost * (Number(item.qty) || 0);
      });
    });

    const grossProfit = Math.max(0, totalRev - totalCogs - totalTax);
    const avgMargin = totalRev > 0 ? (grossProfit / totalRev) * 100 : 0;

    // 3. Stock Potential Value
    const stockCostVal = state.products.reduce((acc, p) => acc + (p.cost * p.stock), 0);
    const stockPotentialVal = state.products.reduce((acc, p) => acc + (p.price * p.stock), 0);

    document.getElementById('report-gross-profit').textContent = Calc.formatMoney(grossProfit);
    document.getElementById('report-avg-margin').textContent = `${avgMargin.toFixed(1)}%`;
    document.getElementById('report-total-revenue').textContent = Calc.formatMoney(totalRev);
    document.getElementById('report-tax-collected').textContent = Calc.formatMoney(totalTax);
    document.getElementById('report-stock-potential').textContent = Calc.formatMoney(stockPotentialVal);
    document.getElementById('report-stock-cost').textContent = Calc.formatMoney(stockCostVal);

    // 4. Payment breakdown
    const modes = { cash: 0, card: 0, online: 0, credit: 0 };
    state.sales.forEach(s => {
      const mode = s.paymentMethod || 'cash';
      modes[mode] = (modes[mode] || 0) + s.grandTotal;
    });

    const breakdownEl = document.getElementById('report-payment-breakdown');
    if (breakdownEl) {
      breakdownEl.innerHTML = Object.entries(modes).map(([mode, val]) => {
        const pct = totalRev > 0 ? (val / totalRev) * 100 : 0;
        return `
          <div>
            <div class="flex justify-between text-xs mb-1">
              <span class="capitalize font-semibold text-slate-300">${mode}</span>
              <span class="font-mono text-white">${Calc.formatMoney(val)} (${pct.toFixed(0)}%)</span>
            </div>
            <div class="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div class="h-full bg-emerald-500 rounded-full" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }

    // 5. Top 5 selling products
    const itemSoldMap = {};
    state.sales.forEach(s => {
      s.items.forEach(it => {
        if (!itemSoldMap[it.name]) {
          itemSoldMap[it.name] = { qty: 0, revenue: 0 };
        }
        itemSoldMap[it.name].qty += it.qty;
        itemSoldMap[it.name].revenue += it.qty * it.price;
      });
    });

    const topList = Object.entries(itemSoldMap)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    const topEl = document.getElementById('report-top-products');
    if (topEl) {
      if (topList.length === 0) {
        topEl.innerHTML = '<div class="text-xs text-slate-500 italic">No sales transactions available yet</div>';
      } else {
        topEl.innerHTML = topList.map((item, idx) => `
          <div class="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs">
            <div class="flex items-center gap-2">
              <span class="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center font-bold text-[10px] text-white">${idx + 1}</span>
              <span class="font-bold text-white truncate max-w-[160px]">${item.name}</span>
            </div>
            <div class="text-right font-mono">
              <div class="text-emerald-400 font-bold">${Calc.formatMoney(item.revenue)}</div>
              <div class="text-[10px] text-slate-400">${item.qty} units sold</div>
            </div>
          </div>
        `).join('');
      }
    }
  }

  // --- 8. SETTINGS & OFFLINE DATA EXPORT / IMPORT ---
  function initSettingsForm() {
    const form = document.getElementById('store-settings-form');
    if (!form) return;

    // Load initial values into inputs
    document.getElementById('setting-shop-name').value = state.settings.shopName || '';
    document.getElementById('setting-shop-address').value = state.settings.address || '';
    document.getElementById('setting-shop-phone').value = state.settings.phone || '';
    document.getElementById('setting-currency-symbol').value = state.settings.currency || '$';
    document.getElementById('setting-default-tax').value = state.settings.taxRate || 5;
    document.getElementById('setting-receipt-footer').value = state.settings.receiptFooter || '';

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      state.settings.shopName = document.getElementById('setting-shop-name').value;
      state.settings.address = document.getElementById('setting-shop-address').value;
      state.settings.phone = document.getElementById('setting-shop-phone').value;
      state.settings.currency = document.getElementById('setting-currency-symbol').value || '$';
      state.settings.taxRate = parseFloat(document.getElementById('setting-default-tax').value) || 0;
      state.settings.receiptFooter = document.getElementById('setting-receipt-footer').value;

      saveSettings();
      updateAppIdentity();
      updateBillingCalculations();
      showToast('Store settings saved successfully!');
    });
  }

  function updateAppIdentity() {
    const shopTag = document.getElementById('shop-name-tag');
    if (shopTag) shopTag.textContent = state.settings.shopName;

    const currCode = document.getElementById('store-currency-code');
    if (currCode) currCode.textContent = `${state.settings.currency} Currency`;
  }

  function updateBadges() {
    const lowCount = state.products.filter(p => p.stock <= p.minStock).length;
    const lowBadge = document.getElementById('low-stock-badge');
    if (lowBadge) {
      if (lowCount > 0) {
        lowBadge.textContent = `${lowCount} Low`;
        lowBadge.classList.remove('hidden');
      } else {
        lowBadge.classList.add('hidden');
      }
    }

    const dueCount = state.customers.filter(c => (c.balance || 0) > 0).length;
    const creditBadge = document.getElementById('credit-badge');
    if (creditBadge) {
      if (dueCount > 0) {
        creditBadge.textContent = `${dueCount} Due`;
        creditBadge.classList.remove('hidden');
      } else {
        creditBadge.classList.add('hidden');
      }
    }
  }

  // --- 9. EVENT LISTENERS SETUP ---
  function setupEventListeners() {
    // Navigation
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-tab');
        if (tab) window.switchTab(tab);
      });
    });

    // Mobile nav toggle
    const mobileNavToggle = document.getElementById('mobile-nav-toggle');
    const navMenu = document.getElementById('nav-menu');
    if (mobileNavToggle && navMenu) {
      mobileNavToggle.addEventListener('click', () => {
        navMenu.classList.toggle('hidden');
      });
    }

    // Quick Add buttons in Header
    document.getElementById('quick-add-product-btn')?.addEventListener('click', () => openProductModal());
    document.getElementById('quick-add-customer-btn')?.addEventListener('click', () => openCustomerModal());

    // POS search & empty action
    document.getElementById('pos-search-input')?.addEventListener('input', renderPosProducts);
    document.getElementById('pos-empty-add-btn')?.addEventListener('click', () => openProductModal());

    // POS Payment button selection
    document.querySelectorAll('.pay-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.pay-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.activePaymentMethod = btn.getAttribute('data-payment');

        const cashBox = document.getElementById('cash-tendered-box');
        if (cashBox) {
          if (state.activePaymentMethod === 'cash') {
            cashBox.classList.remove('hidden');
          } else {
            cashBox.classList.add('hidden');
          }
        }
      });
    });

    // POS discount & cash change triggers
    document.getElementById('cart-discount-type')?.addEventListener('change', updateBillingCalculations);
    document.getElementById('cart-discount-val')?.addEventListener('input', updateBillingCalculations);
    document.getElementById('cart-cash-received')?.addEventListener('input', updateBillingCalculations);

    // Cart action buttons
    document.getElementById('cart-clear-btn')?.addEventListener('click', () => {
      if (state.cart.length > 0 && confirm('Are you sure you want to clear current cart?')) {
        state.cart = [];
        renderCart();
      }
    });

    document.getElementById('cart-checkout-btn')?.addEventListener('click', handleCheckout);

    // Customer Selection Change
    document.getElementById('pos-customer-select')?.addEventListener('change', updateCustomerDueWarning);
    document.getElementById('pos-new-customer-quick')?.addEventListener('click', () => openCustomerModal());

    // Inventory Controls
    document.getElementById('inventory-search')?.addEventListener('input', renderInventoryTable);
    document.getElementById('inventory-filter-category')?.addEventListener('change', renderInventoryTable);

    const lowFilterBtn = document.getElementById('inventory-filter-low');
    if (lowFilterBtn) {
      lowFilterBtn.addEventListener('click', () => {
        lowFilterBtn.classList.toggle('active-filter');
        if (lowFilterBtn.classList.contains('active-filter')) {
          lowFilterBtn.classList.add('bg-amber-500/20', 'border-amber-500/40');
        } else {
          lowFilterBtn.classList.remove('bg-amber-500/20', 'border-amber-500/40');
        }
        renderInventoryTable();
      });
    }

    document.getElementById('btn-add-product')?.addEventListener('click', () => openProductModal());

    // Customers Controls
    document.getElementById('customer-search-input')?.addEventListener('input', renderCustomersTable);
    document.getElementById('btn-add-customer-modal')?.addEventListener('click', () => openCustomerModal());

    // Sales Controls
    document.getElementById('sales-search-input')?.addEventListener('input', renderSalesTable);
    document.getElementById('sales-filter-payment')?.addEventListener('change', renderSalesTable);

    // Modal Close buttons
    document.querySelectorAll('.modal-close-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-target');
        if (targetId) {
          document.getElementById(targetId)?.classList.add('hidden');
        }
      });
    });

    // Product Form Submit
    document.getElementById('form-product')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('prod-id').value;
      const productData = {
        id: id || ('p-' + Date.now()),
        name: document.getElementById('prod-name').value.trim(),
        sku: document.getElementById('prod-sku').value.trim(),
        category: document.getElementById('prod-category').value.trim() || 'General',
        cost: parseFloat(document.getElementById('prod-cost').value) || 0,
        price: parseFloat(document.getElementById('prod-price').value) || 0,
        stock: parseInt(document.getElementById('prod-stock').value, 10) || 0,
        minStock: parseInt(document.getElementById('prod-min-stock').value, 10) || 5
      };

      if (id) {
        const idx = state.products.findIndex(p => p.id === id);
        if (idx !== -1) state.products[idx] = productData;
      } else {
        state.products.unshift(productData);
      }

      saveProducts();
      document.getElementById('modal-product').classList.add('hidden');
      renderInventoryTable();
      renderPosCategories();
      renderPosProducts();
      updateBadges();
      showToast('Product saved successfully!');
    });

    // Real-time Margin calculation on input
    document.getElementById('prod-cost')?.addEventListener('input', updateProductMarginPreview);
    document.getElementById('prod-price')?.addEventListener('input', updateProductMarginPreview);

    // Customer Form Submit
    document.getElementById('form-customer')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('cust-id').value;
      const custData = {
        id: id || ('c-' + Date.now()),
        name: document.getElementById('cust-name').value.trim(),
        phone: document.getElementById('cust-phone').value.trim(),
        address: document.getElementById('cust-address').value.trim(),
        notes: document.getElementById('cust-notes').value.trim(),
        balance: 0,
        totalSpent: 0,
        createdAt: new Date().toISOString()
      };

      if (id) {
        const existing = state.customers.find(c => c.id === id);
        if (existing) {
          custData.balance = existing.balance;
          custData.totalSpent = existing.totalSpent;
          custData.createdAt = existing.createdAt;
          const idx = state.customers.findIndex(c => c.id === id);
          state.customers[idx] = custData;
        }
      } else {
        state.customers.unshift(custData);
      }

      saveCustomers();
      document.getElementById('modal-customer').classList.add('hidden');
      renderCustomersTable();
      populateCustomerSelect();
      updateBadges();
      showToast('Customer saved!');
    });

    // Ledger Payment Form Submit
    document.getElementById('ledger-payment-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!activeLedgerCustomerId) return;

      const cust = state.customers.find(c => c.id === activeLedgerCustomerId);
      if (!cust) return;

      const amount = parseFloat(document.getElementById('ledger-pay-amount').value) || 0;
      if (amount <= 0) return;

      cust.balance = Math.max(0, (cust.balance || 0) - amount);
      saveCustomers();

      state.ledger.unshift({
        id: 'led-' + Date.now(),
        customerId: cust.id,
        invoiceNumber: 'RCP-' + Date.now().toString().slice(-4),
        type: 'payment_received',
        amount: amount,
        note: `Repayment received via cash/counter`,
        timestamp: new Date().toISOString()
      });
      saveLedger();

      document.getElementById('ledger-pay-amount').value = '';
      document.getElementById('ledger-current-due').textContent = Calc.formatMoney(cust.balance);
      renderLedgerEntries(cust.id);
      renderCustomersTable();
      updateBadges();
      populateCustomerSelect();
      showToast(`Recorded payment of ${Calc.formatMoney(amount)}`);
    });

    // Print Receipt button
    document.getElementById('btn-print-receipt')?.addEventListener('click', () => {
      window.print();
    });

    // JSON Export
    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const exportData = {
        app: 'shopflow',
        version: '1.0',
        exportedAt: new Date().toISOString(),
        settings: state.settings,
        products: state.products,
        customers: state.customers,
        sales: state.sales,
        ledger: state.ledger
      };

      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData, null, 2));
      const dlAnchor = document.createElement('a');
      dlAnchor.setAttribute('href', dataStr);
      dlAnchor.setAttribute('download', `shopflow_backup_${Date.now()}.json`);
      document.body.appendChild(dlAnchor);
      dlAnchor.click();
      dlAnchor.remove();
      showToast('Database backup downloaded');
    });

    // JSON Import
    document.getElementById('btn-import-json')?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = function (event) {
        try {
          const imported = JSON.parse(event.target.result);
          if (imported.products && imported.customers) {
            state.products = imported.products || [];
            state.customers = imported.customers || [];
            state.sales = imported.sales || [];
            state.settings = imported.settings || DEFAULT_SETTINGS;
            state.ledger = imported.ledger || [];

            saveProducts();
            saveCustomers();
            saveSales();
            saveSettings();
            saveLedger();

            updateAppIdentity();
            renderPosCategories();
            renderPosProducts();
            populateCustomerSelect();
            updateBadges();
            showToast('Backup restored successfully!');
          } else {
            showToast('Invalid backup file structure', 'error');
          }
        } catch (err) {
          showToast('Failed to parse JSON file', 'error');
        }
      };
      reader.readAsText(file);
    });

    // Load Demo Data
    document.getElementById('btn-load-sample')?.addEventListener('click', () => {
      if (confirm('Load demo products and sample customer accounts?')) {
        state.products = [...DEFAULT_PRODUCTS];
        state.customers = [...DEFAULT_CUSTOMERS];
        saveProducts();
        saveCustomers();
        renderPosCategories();
        renderPosProducts();
        populateCustomerSelect();
        updateBadges();
        showToast('Sample dataset loaded!');
      }
    });

    // Factory Reset
    document.getElementById('btn-wipe-data')?.addEventListener('click', () => {
      if (confirm('Are you sure you want to permanently clear all records and reset the app?')) {
        localStorage.clear();
        state.products = [];
        state.customers = [];
        state.sales = [];
        state.ledger = [];
        state.settings = { ...DEFAULT_SETTINGS };
        saveSettings();
        window.location.reload();
      }
    });
  }

  // --- 10. INITIALIZATION RUNNER ---
  function init() {
    loadFromStorage();
    initClock();
    updateAppIdentity();
    renderPosCategories();
    renderPosProducts();
    populateCustomerSelect();
    renderCart();
    updateBadges();
    initSettingsForm();
    setupEventListeners();
  }

  // Run on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();