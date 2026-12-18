/**
 * LumiCalc - Beautiful Offline Calculator Engine
 * 100% Client-Side Native Mathematics, Web Audio Synth & Unit System
 */

(() => {
  'use strict';

  // --- AUDIO SYNTHESIZER (Pure Web Audio API, Zero Assets) ---
  class SoundEngine {
    constructor() {
      this.enabled = true;
      this.audioCtx = null;
    }

    init() {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
        }
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
    }

    playClick(freq = 620, type = 'sine') {
      if (!this.enabled) return;
      try {
        this.init();
        if (!this.audioCtx) return;

        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.4, this.audioCtx.currentTime + 0.04);

        gain.gain.setValueAtTime(0.04, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, this.audioCtx.currentTime + 0.04);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.045);
      } catch (e) {
        // audio context blocked or unsupported
      }
    }

    playEquals() {
      if (!this.enabled) return;
      this.playClick(880, 'triangle');
    }

    playClear() {
      if (!this.enabled) return;
      this.playClick(320, 'square');
    }
  }

  const sound = new SoundEngine();

  // --- CALCULATOR CORE STATE ---
  const state = {
    currentInput: '0',
    expression: '',
    storedResult: null,
    isEvaluated: false,
    angleMode: 'deg', // 'deg' or 'rad'
    memory: 0,
    scientificOpen: false,
    history: []
  };

  // DOM Elements
  const mainDisplay = document.getElementById('main-display');
  const exprDisplay = document.getElementById('expression-display');
  const radDegIndicator = document.getElementById('rad-deg-indicator');
  const memoryIndicator = document.getElementById('memory-indicator');
  const sciTray = document.getElementById('scientific-tray');
  const toggleSciBtn = document.getElementById('toggle-scientific-btn');
  const sciModeLabel = document.getElementById('sci-mode-label');
  const soundToggleBtn = document.getElementById('sound-toggle-btn');
  const soundIconOn = document.getElementById('sound-icon-on');
  const soundIconOff = document.getElementById('sound-icon-off');
  const copyDisplayBtn = document.getElementById('copy-display-btn');
  const copiedToast = document.getElementById('copied-toast');
  const themeBtn = document.getElementById('theme-btn');
  const themeDropdown = document.getElementById('theme-dropdown');
  const historyDrawerBtn = document.getElementById('history-drawer-btn');
  const historyDrawer = document.getElementById('history-drawer');
  const closeHistoryBtn = document.getElementById('close-history-btn');
  const drawerBackdrop = document.getElementById('drawer-backdrop');
  const historyList = document.getElementById('history-list');
  const clearHistoryBtn = document.getElementById('clear-history-btn');
  const historyBadge = document.getElementById('history-badge');

  // --- LOCAL PERSISTENCE ---
  const STORAGE_KEYS = {
    HISTORY: 'lumicalc_history',
    THEME: 'lumicalc_theme',
    SOUND: 'lumicalc_sound',
    ANGLE: 'lumicalc_angle'
  };

  function loadPersistedSettings() {
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'theme-midnight';
      setTheme(savedTheme);

      const savedSound = localStorage.getItem(STORAGE_KEYS.SOUND);
      if (savedSound !== null) {
        sound.enabled = savedSound === 'true';
        updateSoundUI();
      }

      const savedAngle = localStorage.getItem(STORAGE_KEYS.ANGLE);
      if (savedAngle) {
        state.angleMode = savedAngle;
        radDegIndicator.textContent = savedAngle.toUpperCase();
      }

      const savedHistory = localStorage.getItem(STORAGE_KEYS.HISTORY);
      if (savedHistory) {
        state.history = JSON.parse(savedHistory);
        renderHistory();
      }
    } catch (e) {
      console.warn('LocalStorage unavailable in restricted sandbox:', e);
    }
  }

  function saveHistoryToStorage() {
    try {
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(state.history.slice(0, 50)));
    } catch (e) {}
  }

  // --- DISPLAY UPDATES ---
  function updateDisplay() {
    // Format big numbers cleanly
    let dispVal = state.currentInput;
    if (dispVal.length > 12) {
      const num = parseFloat(dispVal);
      if (!isNaN(num) && !dispVal.includes('(')) {
        dispVal = num.toPrecision(8);
      }
    }

    mainDisplay.textContent = dispVal;
    exprDisplay.textContent = state.expression;

    // Adjust font size dynamically to avoid overflowing
    if (dispVal.length > 10) {
      mainDisplay.classList.remove('text-3xl', 'sm:text-5xl');
      mainDisplay.classList.add('text-2xl', 'sm:text-3xl');
    } else {
      mainDisplay.classList.remove('text-2xl', 'sm:text-3xl');
      mainDisplay.classList.add('text-3xl', 'sm:text-5xl');
    }

    // Memory Indicator
    if (state.memory !== 0) {
      memoryIndicator.classList.remove('hidden');
    } else {
      memoryIndicator.classList.add('hidden');
    }
  }

  // --- BUTTON INPUT HANDLERS ---
  function handleNumber(num) {
    sound.playClick(700);

    if (state.isEvaluated) {
      state.currentInput = num;
      state.expression = '';
      state.isEvaluated = false;
    } else {
      if (state.currentInput === '0' && num !== '.') {
        state.currentInput = num;
      } else {
        // Prevent double decimals
        if (num === '.' && state.currentInput.includes('.')) return;
        state.currentInput += num;
      }
    }
    updateDisplay();
  }

  function handleOperator(op) {
    sound.playClick(580);
    state.isEvaluated = false;

    // Normalizing display operator to computation syntax
    const cleanOp = op;

    if (state.currentInput !== '') {
      state.expression += ` ${state.currentInput} ${cleanOp}`;
      state.currentInput = '0';
    } else if (state.expression !== '') {
      // Replace last operator if clicked in sequence
      state.expression = state.expression.replace(/[\+\−\×\÷\^\%]$/, cleanOp);
    }
    updateDisplay();
  }

  function handleClear() {
    sound.playClear();
    state.currentInput = '0';
    state.expression = '';
    state.isEvaluated = false;
    updateDisplay();
  }

  function handleBackspace() {
    sound.playClick(400);
    if (state.isEvaluated) {
      state.expression = '';
      state.isEvaluated = false;
      return;
    }
    if (state.currentInput.length > 1) {
      state.currentInput = state.currentInput.slice(0, -1);
    } else {
      state.currentInput = '0';
    }
    updateDisplay();
  }

  function handleNegate() {
    sound.playClick(600);
    if (state.currentInput === '0') return;
    if (state.currentInput.startsWith('-')) {
      state.currentInput = state.currentInput.substring(1);
    } else {
      state.currentInput = '-' + state.currentInput;
    }
    updateDisplay();
  }

  function handlePercentage() {
    sound.playClick(600);
    const num = parseFloat(state.currentInput);
    if (!isNaN(num)) {
      state.currentInput = String(num / 100);
      updateDisplay();
    }
  }

  // --- MATHEMATICAL PARSER (Deterministic Local Evaluation) ---
  function evaluateExpression() {
    sound.playEquals();

    let fullExpr = state.expression;
    if (state.currentInput !== '') {
      fullExpr += ` ${state.currentInput}`;
    }

    fullExpr = fullExpr.trim();
    if (!fullExpr) return;

    try {
      // Safe sanitization and transformation for math
      let sanitized = fullExpr
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/−/g, '-')
        .replace(/\^/g, '**');

      // Check brackets balance
      const openCount = (sanitized.match(/\(/g) || []).length;
      const closeCount = (sanitized.match(/\)/g) || []).length;
      if (openCount > closeCount) {
        sanitized += ')'.repeat(openCount - closeCount);
      }

      // Strict math character verification
      if (!/^[0-9+\-*/().\s*eE,]|Math\.[a-z]+$/.test(sanitized)) {
        throw new Error('Invalid Formula');
      }

      // Local browser native evaluation (deterministic)
      const computeFn = new Function(`return (${sanitized});`);
      const rawResult = computeFn();

      if (rawResult === undefined || isNaN(rawResult)) {
        throw new Error('Math Error');
      }
      if (!isFinite(rawResult)) {
        throw new Error('Cannot divide by 0');
      }

      // Precision rounding to prevent floating point noise like 0.1 + 0.2 = 0.30000000000000004
      const finalResult = Math.round(rawResult * 1e12) / 1e12;

      // Add to calculation history
      addToHistory(fullExpr, finalResult);

      state.expression = `${fullExpr} =`;
      state.currentInput = String(finalResult);
      state.isEvaluated = true;
      updateDisplay();

    } catch (err) {
      mainDisplay.textContent = 'Error';
      state.currentInput = '0';
      state.expression = '';
      state.isEvaluated = true;
    }
  }

  // --- SCIENTIFIC FUNCTIONS ---
  function handleScientific(fn) {
    sound.playClick(750);
    const val = parseFloat(state.currentInput);

    if (fn === 'rad-deg') {
      state.angleMode = state.angleMode === 'deg' ? 'rad' : 'deg';
      radDegIndicator.textContent = state.angleMode.toUpperCase();
      try { localStorage.setItem(STORAGE_KEYS.ANGLE, state.angleMode); } catch (e) {}
      return;
    }

    if (fn === 'pi') {
      state.currentInput = String(Math.PI);
      state.isEvaluated = false;
      updateDisplay();
      return;
    }

    if (fn === 'e') {
      state.currentInput = String(Math.E);
      state.isEvaluated = false;
      updateDisplay();
      return;
    }

    if (isNaN(val)) return;

    let res;
    // Calculate angle conversion
    const angleInRadians = state.angleMode === 'deg' ? (val * Math.PI) / 180 : val;

    switch (fn) {
      case 'sin':
        res = Math.sin(angleInRadians);
        break;
      case 'cos':
        res = Math.cos(angleInRadians);
        break;
      case 'tan':
        if (state.angleMode === 'deg' && Math.abs(val % 180) === 90) {
          mainDisplay.textContent = 'Undefined';
          return;
        }
        res = Math.tan(angleInRadians);
        break;
      case 'fact':
        res = factorial(Math.floor(val));
        break;
      case 'ln':
        if (val <= 0) { mainDisplay.textContent = 'Invalid Input'; return; }
        res = Math.log(val);
        break;
      case 'log':
        if (val <= 0) { mainDisplay.textContent = 'Invalid Input'; return; }
        res = Math.log10(val);
        break;
      case 'sqrt':
        if (val < 0) { mainDisplay.textContent = 'Math Error'; return; }
        res = Math.sqrt(val);
        break;
      case 'square':
        res = Math.pow(val, 2);
        break;
      case 'cbrt':
        res = Math.cbrt(val);
        break;
      case 'inv':
        if (val === 0) { mainDisplay.textContent = 'Div by 0'; return; }
        res = 1 / val;
        break;
      case 'abs':
        res = Math.abs(val);
        break;
      case 'pow':
        state.expression = `${val} ^`;
        state.currentInput = '0';
        updateDisplay();
        return;
      default:
        return;
    }

    if (res !== undefined && !isNaN(res)) {
      const rounded = Math.round(res * 1e12) / 1e12;
      addToHistory(`${fn}(${val})`, rounded);
      state.expression = `${fn}(${val})`;
      state.currentInput = String(rounded);
      state.isEvaluated = true;
      updateDisplay();
    }
  }

  function factorial(n) {
    if (n < 0) return NaN;
    if (n > 170) return Infinity; // Limit for JS 64-bit float
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }

  // --- MEMORY OPERATIONS ---
  function handleMemory(action) {
    sound.playClick(660);
    const curVal = parseFloat(state.currentInput) || 0;

    switch (action) {
      case 'mc':
        state.memory = 0;
        break;
      case 'mr':
        state.currentInput = String(state.memory);
        state.isEvaluated = false;
        break;
      case 'm-plus':
        state.memory += curVal;
        break;
      case 'm-minus':
        state.memory -= curVal;
        break;
      case 'ms':
        state.memory = curVal;
        break;
    }
    updateDisplay();
  }

  // --- CALCULATION HISTORY ---
  function addToHistory(expr, result) {
    const item = {
      id: Date.now(),
      expr: expr,
      result: result,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    state.history.unshift(item);
    if (state.history.length > 50) state.history.pop();
    saveHistoryToStorage();
    renderHistory();

    historyBadge.classList.remove('hidden');
  }

  function renderHistory() {
    if (state.history.length === 0) {
      historyList.innerHTML = `
        <div class="h-48 flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
          <svg class="w-8 h-8 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
          <span>No calculations yet</span>
        </div>`;
      return;
    }

    historyList.innerHTML = state.history.map(item => `
      <div class="p-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 cursor-pointer transition group" data-recall="${item.result}">
        <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono mb-1">
          <span class="truncate max-w-[180px]">${item.expr}</span>
          <span class="text-[10px] text-slate-500">${item.time}</span>
        </div>
        <div class="text-base font-bold font-mono text-cyan-400 group-hover:text-cyan-300 flex items-center justify-between">
          <span>= ${item.result}</span>
          <button class="text-xs text-slate-400 hover:text-white p-1" title="Use result">↵</button>
        </div>
      </div>
    `).join('');

    // Attach click listeners to history items
    historyList.querySelectorAll('[data-recall]').forEach(el => {
      el.addEventListener('click', () => {
        state.currentInput = el.getAttribute('data-recall');
        state.isEvaluated = true;
        updateDisplay();
        toggleHistoryDrawer(false);
      });
    });
  }

  function toggleHistoryDrawer(open) {
    if (open) {
      historyDrawer.classList.remove('translate-x-full');
      drawerBackdrop.classList.remove('hidden');
      setTimeout(() => drawerBackdrop.classList.remove('opacity-0'), 10);
      historyBadge.classList.add('hidden');
    } else {
      historyDrawer.classList.add('translate-x-full');
      drawerBackdrop.classList.add('opacity-0');
      setTimeout(() => drawerBackdrop.classList.add('hidden'), 300);
    }
  }

  // --- THEME SWITCHING ---
  function setTheme(themeName) {
    document.body.className = `${themeName} min-h-screen font-['Plus_Jakarta_Sans',sans-serif] select-none flex flex-col justify-between overflow-x-hidden antialiased`;
    try { localStorage.setItem(STORAGE_KEYS.THEME, themeName); } catch (e) {}
    themeDropdown.classList.add('hidden');
  }

  function updateSoundUI() {
    if (sound.enabled) {
      soundIconOn.classList.remove('hidden');
      soundIconOff.classList.add('hidden');
    } else {
      soundIconOn.classList.add('hidden');
      soundIconOff.classList.remove('hidden');
    }
  }

  // --- OFFLINE UNIT CONVERTER SYSTEM ---
  const UNIT_DEFINITIONS = {
    length: {
      meters: 1,
      kilometers: 1000,
      centimeters: 0.01,
      millimeters: 0.001,
      miles: 1609.344,
      yards: 0.9144,
      feet: 0.3048,
      inches: 0.0254
    },
    mass: {
      kilograms: 1,
      grams: 0.001,
      milligrams: 0.000001,
      pounds: 0.45359237,
      ounces: 0.028349523,
      tonnes: 1000
    },
    temp: {
      // Temperature uses specific transformation formulas
      units: ['celsius', 'fahrenheit', 'kelvin']
    },
    digital: {
      bytes: 1,
      kilobytes: 1024,
      megabytes: 1048576,
      gigabytes: 1073741824,
      terabytes: 1099511627776
    },
    speed: {
      'm/s': 1,
      'km/h': 0.277778,
      'mph': 0.44704,
      'knots': 0.514444
    },
    area: {
      'sq meters': 1,
      'sq km': 1000000,
      'sq feet': 0.092903,
      'acres': 4046.86,
      'hectares': 10000
    }
  };

  let activeUnitCategory = 'length';
  const unitModal = document.getElementById('unit-modal');
  const converterModalBtn = document.getElementById('converter-modal-btn');
  const closeConverterBtn = document.getElementById('close-converter-btn');
  const convFromVal = document.getElementById('converter-from-value');
  const convFromUnit = document.getElementById('converter-from-unit');
  const convToVal = document.getElementById('converter-to-value');
  const convToUnit = document.getElementById('converter-to-unit');
  const swapUnitsBtn = document.getElementById('swap-units-btn');
  const pasteToCalcBtn = document.getElementById('paste-to-calc-btn');

  function populateUnitDropdowns(cat) {
    activeUnitCategory = cat;
    convFromUnit.innerHTML = '';
    convToUnit.innerHTML = '';

    let units = [];
    if (cat === 'temp') {
      units = UNIT_DEFINITIONS.temp.units;
    } else {
      units = Object.keys(UNIT_DEFINITIONS[cat]);
    }

    units.forEach((u, idx) => {
      const opt1 = new Option(u, u);
      const opt2 = new Option(u, u);
      convFromUnit.add(opt1);
      convToUnit.add(opt2);
    });

    if (units.length > 1) {
      convToUnit.selectedIndex = 1;
    }

    computeUnitConversion();
  }

  function computeUnitConversion() {
    const val = parseFloat(convFromVal.value);
    if (isNaN(val)) {
      convToVal.value = '';
      return;
    }

    const u1 = convFromUnit.value;
    const u2 = convToUnit.value;

    if (activeUnitCategory === 'temp') {
      let celsiusVal;
      if (u1 === 'celsius') celsiusVal = val;
      else if (u1 === 'fahrenheit') celsiusVal = (val - 32) * (5 / 9);
      else if (u1 === 'kelvin') celsiusVal = val - 273.15;

      let result;
      if (u2 === 'celsius') result = celsiusVal;
      else if (u2 === 'fahrenheit') result = (celsiusVal * (9 / 5)) + 32;
      else if (u2 === 'kelvin') result = celsiusVal + 273.15;

      convToVal.value = Math.round(result * 1e6) / 1e6;
      return;
    }

    // Standard ratio conversion
    const ratios = UNIT_DEFINITIONS[activeUnitCategory];
    const baseVal = val * ratios[u1];
    const targetVal = baseVal / ratios[u2];
    convToVal.value = Math.round(targetVal * 1e8) / 1e8;
  }

  // --- BUTTON CLICKS & KEYBOARD ATTACHMENT ---
  function setupEventListeners() {
    // Calculator button clicks
    document.querySelectorAll('.calc-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        // Ripple effect
        const rect = btn.getBoundingClientRect();
        const ripple = document.createElement('span');
        ripple.className = 'ripple';
        ripple.style.width = ripple.style.height = `${Math.max(rect.width, rect.height)}px`;
        ripple.style.left = `${e.clientX - rect.left - rect.width / 2}px`;
        ripple.style.top = `${e.clientY - rect.top - rect.height / 2}px`;
        btn.appendChild(ripple);
        setTimeout(() => ripple.remove(), 500);

        const val = btn.getAttribute('data-val');
        const action = btn.getAttribute('data-action');

        if (val) {
          if (['+', '-', '×', '÷'].includes(val)) {
            handleOperator(val);
          } else {
            handleNumber(val);
          }
        } else if (action) {
          switch (action) {
            case 'clear': handleClear(); break;
            case 'backspace': handleBackspace(); break;
            case 'negate': handleNegate(); break;
            case 'equals': evaluateExpression(); break;
          }
        }
      });
    });

    // Scientific tray buttons
    document.querySelectorAll('.sci-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const fn = btn.getAttribute('data-fn');
        handleScientific(fn);
      });
    });

    // Memory bar buttons
    document.querySelectorAll('.mem-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action');
        handleMemory(action);
      });
    });

    // Toggle Scientific Tray
    toggleSciBtn.addEventListener('click', () => {
      state.scientificOpen = !state.scientificOpen;
      if (state.scientificOpen) {
        sciTray.classList.remove('hidden');
        sciModeLabel.textContent = 'Scientific';
      } else {
        sciTray.classList.add('hidden');
        sciModeLabel.textContent = 'Basic';
      }
    });

    // Radians / Degrees indicator click
    radDegIndicator.addEventListener('click', () => {
      handleScientific('rad-deg');
    });

    // Copy to clipboard
    copyDisplayBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(mainDisplay.textContent).then(() => {
        copiedToast.classList.remove('hidden');
        setTimeout(() => copiedToast.classList.add('hidden'), 2000);
      }).catch(() => {});
    });

    // Theme selector
    themeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      themeDropdown.classList.toggle('hidden');
    });
    document.addEventListener('click', () => themeDropdown.classList.add('hidden'));

    document.querySelectorAll('[data-set-theme]').forEach(btn => {
      btn.addEventListener('click', () => {
        setTheme(btn.getAttribute('data-set-theme'));
      });
    });

    // Sound toggle
    soundToggleBtn.addEventListener('click', () => {
      sound.enabled = !sound.enabled;
      try { localStorage.setItem(STORAGE_KEYS.SOUND, sound.enabled); } catch (e) {}
      updateSoundUI();
      if (sound.enabled) sound.playClick(880);
    });

    // History Drawer
    historyDrawerBtn.addEventListener('click', () => toggleHistoryDrawer(true));
    closeHistoryBtn.addEventListener('click', () => toggleHistoryDrawer(false));
    drawerBackdrop.addEventListener('click', () => toggleHistoryDrawer(false));

    clearHistoryBtn.addEventListener('click', () => {
      state.history = [];
      saveHistoryToStorage();
      renderHistory();
    });

    // Unit Converter Modal
    converterModalBtn.addEventListener('click', () => {
      populateUnitDropdowns('length');
      unitModal.classList.remove('hidden');
      setTimeout(() => unitModal.classList.remove('opacity-0'), 10);
    });

    closeConverterBtn.addEventListener('click', () => {
      unitModal.classList.add('opacity-0');
      setTimeout(() => unitModal.classList.add('hidden'), 200);
    });

    document.querySelectorAll('.unit-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.unit-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        populateUnitDropdowns(pill.getAttribute('data-category'));
      });
    });

    convFromVal.addEventListener('input', computeUnitConversion);
    convFromUnit.addEventListener('change', computeUnitConversion);
    convToUnit.addEventListener('change', computeUnitConversion);

    swapUnitsBtn.addEventListener('click', () => {
      const temp = convFromUnit.value;
      convFromUnit.value = convToUnit.value;
      convToUnit.value = temp;
      computeUnitConversion();
    });

    pasteToCalcBtn.addEventListener('click', () => {
      const val = convToVal.value;
      if (val) {
        state.currentInput = val;
        state.isEvaluated = true;
        updateDisplay();
        unitModal.classList.add('opacity-0');
        setTimeout(() => unitModal.classList.add('hidden'), 200);
      }
    });

    // Physical Keyboard Support
    window.addEventListener('keydown', (e) => {
      // Don't intercept when modal input is focused
      if (document.activeElement === convFromVal) return;

      const key = e.key;

      if (!isNaN(key)) {
        highlightKey(key);
        handleNumber(key);
      } else if (key === '.') {
        highlightKey('.');
        handleNumber('.');
      } else if (key === '+') {
        highlightKey('+');
        handleOperator('+');
      } else if (key === '-') {
        highlightKey('-');
        handleOperator('−');
      } else if (key === '*') {
        highlightKey('×');
        handleOperator('×');
      } else if (key === '/') {
        e.preventDefault();
        highlightKey('÷');
        handleOperator('÷');
      } else if (key === '%') {
        highlightKey('%');
        handlePercentage();
      } else if (key === 'Enter' || key === '=') {
        e.preventDefault();
        highlightKey('=');
        evaluateExpression();
      } else if (key === 'Backspace') {
        highlightKey('backspace');
        handleBackspace();
      } else if (key === 'Escape' || key.toLowerCase() === 'c') {
        highlightKey('clear');
        handleClear();
      } else if (key === '(' || key === ')') {
        highlightKey(key);
        handleNumber(key);
      }
    });
  }

  function highlightKey(val) {
    let btn = document.querySelector(`[data-val="${val}"]`);
    if (!btn) {
      btn = document.querySelector(`[data-action="${val}"]`);
    }
    if (btn) {
      btn.classList.add('key-pressed');
      setTimeout(() => btn.classList.remove('key-pressed'), 120);
    }
  }

  // --- INITIALIZE APPLICATION ---
  function init() {
    loadPersistedSettings();
    updateDisplay();
    setupEventListeners();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();