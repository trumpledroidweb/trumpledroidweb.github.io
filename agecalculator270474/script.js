/**
 * Chronos Age Studio - Precision Calendar & Astrological Engine
 */

let liveTickerInterval = null;
let currentCalculationData = null;

// Astrology Lookup Tables
const ZODIAC_SIGNS = [
  { name: "Capricorn", icon: "♑", element: "Earth", start: [1, 1], end: [1, 19] },
  { name: "Aquarius", icon: "♒", element: "Air", start: [1, 20], end: [2, 18] },
  { name: "Pisces", icon: "♓", element: "Water", start: [2, 19], end: [3, 20] },
  { name: "Aries", icon: "♈", element: "Fire", start: [3, 21], end: [4, 19] },
  { name: "Taurus", icon: "♉", element: "Earth", start: [4, 20], end: [5, 20] },
  { name: "Gemini", icon: "♊", element: "Air", start: [5, 21], end: [6, 20] },
  { name: "Cancer", icon: "♋", element: "Water", start: [6, 21], end: [7, 22] },
  { name: "Leo", icon: "♌", element: "Fire", start: [7, 23], end: [8, 22] },
  { name: "Virgo", icon: "♍", element: "Earth", start: [8, 23], end: [9, 22] },
  { name: "Libra", icon: "♎", element: "Air", start: [9, 23], end: [10, 22] },
  { name: "Scorpio", icon: "♏", element: "Water", start: [10, 23], end: [11, 21] },
  { name: "Sagittarius", icon: "♐", element: "Fire", start: [11, 22], end: [12, 21] },
  { name: "Capricorn", icon: "♑", element: "Earth", start: [12, 22], end: [12, 31] }
];

const CHINESE_ZODIAC = [
  { name: "Rat", icon: "🐀" },
  { name: "Ox", icon: "🐂" },
  { name: "Tiger", icon: "🐅" },
  { name: "Rabbit", icon: "🐇" },
  { name: "Dragon", icon: "🐉" },
  { name: "Snake", icon: "🐍" },
  { name: "Horse", icon: "🐎" },
  { name: "Goat", icon: "🐐" },
  { name: "Monkey", icon: "🐒" },
  { name: "Rooster", icon: "🐓" },
  { name: "Dog", icon: "🐕" },
  { name: "Pig", icon: "🐖" }
];

const BIRTHSTONES = [
  "Garnet", "Amethyst", "Aquamarine", "Diamond", 
  "Emerald", "Pearl / Alexandrite", "Ruby", "Peridot", 
  "Sapphire", "Opal / Tourmaline", "Topaz / Citrine", "Turquoise / Tanzanite"
];

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Initialize on page load
document.addEventListener("DOMContentLoaded", () => {
  initDefaults();
  loadSavedProfiles();
});

/**
 * Initialize default form dates
 */
function initDefaults() {
  const today = new Date();
  const todayStr = formatDateToInput(today);
  
  const targetDateInput = document.getElementById("target-date");
  if (targetDateInput) {
    targetDateInput.value = todayStr;
  }

  // Set default sample birth date (e.g. 25 years ago)
  const defaultBirth = new Date();
  defaultBirth.setFullYear(today.getFullYear() - 25);
  const birthInput = document.getElementById("birth-date");
  if (birthInput) {
    birthInput.value = formatDateToInput(defaultBirth);
  }

  // Calculate immediately on load
  calculateAge();
}

/**
 * Format a Date object to YYYY-MM-DD for input[type=date]
 */
function formatDateToInput(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Reset Target Date to Current Date
 */
function setTargetToToday() {
  const todayStr = formatDateToInput(new Date());
  document.getElementById("target-date").value = todayStr;
  calculateAge();
  showToast("Target date set to today");
}

/**
 * Quick Preset Loader
 */
function applyPreset(year, monthIndex, day) {
  const d = new Date(year, monthIndex, day);
  document.getElementById("birth-date").value = formatDateToInput(d);
  calculateAge();
  showToast(`Sample loaded: ${d.toLocaleDateString()}`);
}

/**
 * Check if a given year is leap year
 */
function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

/**
 * Get number of days in a specific month of a specific year
 */
function getDaysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * Precise Calendar Arithmetic: Calculate exact years, months, and days difference
 */
function getCalendarDifference(startDate, endDate) {
  let y1 = startDate.getFullYear();
  let m1 = startDate.getMonth();
  let d1 = startDate.getDate();

  let y2 = endDate.getFullYear();
  let m2 = endDate.getMonth();
  let d2 = endDate.getDate();

  // If birth date is after target date
  if (startDate > endDate) {
    return { isPast: false, years: 0, months: 0, days: 0, totalDays: 0 };
  }

  let years = y2 - y1;
  let months = m2 - m1;
  let days = d2 - d1;

  if (days < 0) {
    // Borrow days from the previous month of the target date
    const prevMonthIndex = (m2 - 1 + 12) % 12;
    const prevMonthYear = (m2 === 0) ? y2 - 1 : y2;
    const daysInPrevMonth = getDaysInMonth(prevMonthYear, prevMonthIndex);
    
    days += daysInPrevMonth;
    months -= 1;
  }

  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const diffMs = endDate - startDate;
  const totalDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  return {
    isPast: true,
    years,
    months,
    days,
    totalDays,
    diffMs
  };
}

/**
 * Main Calculation Handler
 */
function calculateAge() {
  const birthDateStr = document.getElementById("birth-date").value;
  const birthTimeStr = document.getElementById("birth-time").value || "00:00";
  const targetDateStr = document.getElementById("target-date").value;

  if (!birthDateStr || !targetDateStr) {
    showToast("Please select valid dates");
    return;
  }

  const [bYear, bMonth, bDay] = birthDateStr.split("-").map(Number);
  const [bHours, bMins] = birthTimeStr.split(":").map(Number);
  const birthDate = new Date(bYear, bMonth - 1, bDay, bHours, bMins, 0, 0);

  const [tYear, tMonth, tDay] = targetDateStr.split("-").map(Number);
  const now = new Date();
  // If target date is today, match current clock hours/mins for precision
  const isTargetToday = formatDateToInput(now) === targetDateStr;
  const targetDate = isTargetToday ? now : new Date(tYear, tMonth - 1, tDay, 23, 59, 59, 999);

  if (birthDate > targetDate) {
    showToast("Birth date cannot be in the future of target date");
    return;
  }

  const diff = getCalendarDifference(birthDate, targetDate);

  // Store for live ticker and share card
  currentCalculationData = {
    birthDate,
    targetDate,
    diff,
    isTargetToday
  };

  // Render hero metrics
  document.getElementById("res-years").textContent = diff.years;
  document.getElementById("res-months").textContent = diff.months;
  document.getElementById("res-days").textContent = diff.days;

  // Render Total Lifespan Stats
  renderLifespanStats(birthDate, targetDate, diff);

  // Render Next Birthday & Astrological Insights
  renderNextBirthday(birthDate, targetDate);
  renderAstrology(birthDate);

  // Unhide results container
  const resultsWrapper = document.getElementById("results-wrapper");
  resultsWrapper.classList.remove("hidden");

  // Start continuous precision live ticker
  startLiveTicker(birthDate);
}

/**
 * Render Total Lifespan stats and biological approximates
 */
function renderLifespanStats(birthDate, targetDate, diff) {
  const diffMs = targetDate.getTime() - birthDate.getTime();
  
  const totalSeconds = Math.floor(diffMs / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalHours = Math.floor(totalMinutes / 60);
  const totalDays = Math.floor(totalHours / 24);
  const totalWeeks = Math.floor(totalDays / 7);
  const totalMonths = (diff.years * 12) + diff.months;

  document.getElementById("stat-months").textContent = totalMonths.toLocaleString();
  document.getElementById("stat-weeks").textContent = totalWeeks.toLocaleString();
  document.getElementById("stat-days").textContent = totalDays.toLocaleString();
  document.getElementById("stat-hours").textContent = totalHours.toLocaleString();
  document.getElementById("stat-minutes").textContent = totalMinutes.toLocaleString();
  document.getElementById("stat-seconds").textContent = totalSeconds.toLocaleString();

  // Biological Estimates
  const heartbeats = Math.floor(totalMinutes * 80);
  const breaths = Math.floor(totalMinutes * 16);
  const sleepYears = ((totalHours * (1 / 3)) / (24 * 365.25)).toFixed(1);

  document.getElementById("bio-heartbeats").textContent = heartbeats.toLocaleString();
  document.getElementById("bio-breaths").textContent = breaths.toLocaleString();
  document.getElementById("bio-sleep").textContent = `${sleepYears} Years`;
}

/**
 * Calculate and render Next Birthday countdown
 */
function renderNextBirthday(birthDate, referenceDate) {
  const refYear = referenceDate.getFullYear();
  let nextBday = new Date(refYear, birthDate.getMonth(), birthDate.getDate(), birthDate.getHours(), birthDate.getMinutes(), 0);

  // If this year's birthday already passed relative to referenceDate, move to next year
  if (nextBday <= referenceDate) {
    nextBday = new Date(refYear + 1, birthDate.getMonth(), birthDate.getDate(), birthDate.getHours(), birthDate.getMinutes(), 0);
  }

  // Previous Birthday for progress bar calculation
  let prevBday = new Date(nextBday.getFullYear() - 1, birthDate.getMonth(), birthDate.getDate(), birthDate.getHours(), birthDate.getMinutes(), 0);

  const diffMs = nextBday.getTime() - referenceDate.getTime();
  const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
  
  const days = Math.floor(totalSeconds / (3600 * 24));
  const hours = Math.floor((totalSeconds % (3600 * 24)) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  document.getElementById("nb-days").textContent = String(days).padStart(2, "0");
  document.getElementById("nb-hours").textContent = String(hours).padStart(2, "0");
  document.getElementById("nb-mins").textContent = String(mins).padStart(2, "0");
  document.getElementById("nb-secs").textContent = String(secs).padStart(2, "0");

  const weekdayName = WEEKDAYS[nextBday.getDay()];
  document.getElementById("next-bday-dayname").textContent = weekdayName;
  document.getElementById("next-bday-date").textContent = `${nextBday.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}`;

  // Progress through current year
  const totalYearSpanMs = nextBday.getTime() - prevBday.getTime();
  const elapsedMs = referenceDate.getTime() - prevBday.getTime();
  const progressPercent = Math.min(100, Math.max(0, (elapsedMs / totalYearSpanMs) * 100));

  document.getElementById("year-progress-pct").textContent = `${progressPercent.toFixed(1)}%`;
  document.getElementById("year-progress-bar").style.width = `${progressPercent.toFixed(1)}%`;
}

/**
 * Astrological calculations
 */
function renderAstrology(birthDate) {
  const month = birthDate.getMonth() + 1; // 1-12
  const day = birthDate.getDate();

  // 1. Western Zodiac
  let sign = ZODIAC_SIGNS[0];
  for (const z of ZODIAC_SIGNS) {
    const [sM, sD] = z.start;
    const [eM, eD] = z.end;
    if ((month === sM && day >= sD) || (month === eM && day <= eD)) {
      sign = z;
      break;
    }
  }

  document.getElementById("zodiac-name").textContent = sign.name;
  document.getElementById("zodiac-icon").textContent = sign.icon;
  document.getElementById("zodiac-element").textContent = `${sign.element} Element`;

  // 2. Chinese Zodiac (Base 1900 was Rat)
  const birthYear = birthDate.getFullYear();
  const chineseIndex = ((birthYear - 1900) % 12 + 12) % 12;
  const chinese = CHINESE_ZODIAC[chineseIndex];

  document.getElementById("chinese-name").textContent = chinese.name;
  document.getElementById("chinese-icon").textContent = chinese.icon;

  // 3. Birth Weekday
  const weekdayName = WEEKDAYS[birthDate.getDay()];
  document.getElementById("birth-weekday").textContent = weekdayName;

  // 4. Traditional Birthstone
  const birthstone = BIRTHSTONES[birthDate.getMonth()];
  document.getElementById("birthstone").textContent = birthstone;
}

/**
 * Live Continuous Ticker Engine (fractional year & realtime next birthday update)
 */
function startLiveTicker(birthDate) {
  if (liveTickerInterval) {
    clearInterval(liveTickerInterval);
  }

  function tick() {
    const now = new Date();
    const diffMs = now.getTime() - birthDate.getTime();
    if (diffMs < 0) return;

    // Fractional year with 8 decimals
    const msInYear = 365.2425 * 24 * 60 * 60 * 1000;
    const fractionalAge = (diffMs / msInYear).toFixed(8);

    const tickerEl = document.getElementById("live-fractional-age");
    if (tickerEl) {
      tickerEl.textContent = `${fractionalAge} Years`;
    }

    // If viewing today's calculation, update next birthday seconds live
    if (currentCalculationData && currentCalculationData.isTargetToday) {
      renderNextBirthday(birthDate, now);
    }
  }

  tick();
  liveTickerInterval = setInterval(tick, 1000);
}

/**
 * Tab Switching Controller
 */
function switchTab(tabKey) {
  const tabs = ["calculator", "compare", "saved"];
  tabs.forEach(t => {
    const btn = document.getElementById(`tab-${t}`);
    const view = document.getElementById(`view-${t}`);
    
    if (t === tabKey) {
      btn.className = "px-4 py-1.5 rounded-lg text-white bg-indigo-600 shadow-sm transition-all";
      view.classList.remove("hidden");
    } else {
      btn.className = "px-4 py-1.5 rounded-lg text-slate-400 hover:text-white transition-all";
      view.classList.add("hidden");
    }
  });

  if (tabKey === "compare") {
    initCompareDefaults();
  }
}

/**
 * Compare Ages Logic
 */
function initCompareDefaults() {
  const d1 = document.getElementById("cmp-date-1");
  const d2 = document.getElementById("cmp-date-2");
  if (!d1.value) {
    const past1 = new Date();
    past1.setFullYear(past1.getFullYear() - 28);
    d1.value = formatDateToInput(past1);
  }
  if (!d2.value) {
    const past2 = new Date();
    past2.setFullYear(past2.getFullYear() - 25);
    d2.value = formatDateToInput(past2);
  }
}

function calculateComparison() {
  const dateStr1 = document.getElementById("cmp-date-1").value;
  const dateStr2 = document.getElementById("cmp-date-2").value;
  const name1 = document.getElementById("cmp-name-1").value.trim() || "Person 1";
  const name2 = document.getElementById("cmp-name-2").value.trim() || "Person 2";

  if (!dateStr1 || !dateStr2) {
    showToast("Please enter both dates");
    return;
  }

  const [y1, m1, d1] = dateStr1.split("-").map(Number);
  const [y2, m2, d2] = dateStr2.split("-").map(Number);

  const dt1 = new Date(y1, m1 - 1, d1);
  const dt2 = new Date(y2, m2 - 1, d2);

  let olderName, youngerName, olderDate, youngerDate;

  if (dt1.getTime() === dt2.getTime()) {
    document.getElementById("cmp-diff-title").textContent = "Same Age!";
    document.getElementById("cmp-diff-explanation").textContent = `${name1} and ${name2} were born on the exact same day.`;
    document.getElementById("cmp-diff-days").textContent = "0 Days";
    document.getElementById("cmp-diff-hours").textContent = "0 Hours";
    document.getElementById("compare-results").classList.remove("hidden");
    return;
  } else if (dt1 < dt2) {
    olderName = name1;
    youngerName = name2;
    olderDate = dt1;
    youngerDate = dt2;
  } else {
    olderName = name2;
    youngerName = name1;
    olderDate = dt2;
    youngerDate = dt1;
  }

  const diff = getCalendarDifference(olderDate, youngerDate);
  const totalDays = diff.totalDays;
  const totalHours = totalDays * 24;

  document.getElementById("cmp-diff-title").textContent = `${diff.years} Years, ${diff.months} Months, ${diff.days} Days`;
  document.getElementById("cmp-diff-explanation").textContent = `${olderName} is older than ${youngerName} by ${totalDays.toLocaleString()} days.`;
  document.getElementById("cmp-diff-days").textContent = `${totalDays.toLocaleString()} Days`;
  document.getElementById("cmp-diff-hours").textContent = `${totalHours.toLocaleString()} Hours`;

  document.getElementById("compare-results").classList.remove("hidden");
}

/**
 * Saved Profiles Management (Local Storage)
 */
const STORAGE_KEY = "chronos_saved_profiles";

function getSavedProfiles() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveProfilesToStorage(profiles) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  loadSavedProfiles();
}

function loadSavedProfiles() {
  const profiles = getSavedProfiles();
  const listEl = document.getElementById("saved-profiles-list");
  const emptyEl = document.getElementById("saved-empty-state");
  const badgeEl = document.getElementById("saved-count-badge");

  if (badgeEl) badgeEl.textContent = profiles.length;

  if (!listEl) return;
  listEl.innerHTML = "";

  if (profiles.length === 0) {
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");

  profiles.forEach(p => {
    const [y, m, d] = p.birthDate.split("-").map(Number);
    const bDate = new Date(y, m - 1, d);
    const ageDiff = getCalendarDifference(bDate, new Date());

    const card = document.createElement("div");
    card.className = "bg-slate-950/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between hover:border-slate-700 transition";
    card.innerHTML = `
      <div>
        <div class="flex items-center justify-between">
          <span class="text-xs px-2.5 py-0.5 rounded-full font-medium bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">${escapeHtml(p.tag || "General")}</span>
          <button onclick="deleteProfile('${p.id}')" class="text-slate-500 hover:text-rose-400 transition text-xs p-1 cursor-pointer" title="Delete">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
        <h4 class="text-base font-bold text-white mt-2">${escapeHtml(p.name)}</h4>
        <div class="text-xs text-slate-400 font-mono mt-0.5">${p.birthDate}</div>
        <div class="mt-3 text-sm font-semibold text-indigo-300">
          ${ageDiff.years} yrs, ${ageDiff.months} mos
        </div>
      </div>
      <div class="pt-3 mt-3 border-t border-slate-900 flex gap-2">
        <button onclick="loadProfileIntoCalculator('${p.birthDate}', '${escapeHtml(p.name)}')" class="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition cursor-pointer">
          Calculate
        </button>
      </div>
    `;
    listEl.appendChild(card);
  });
}

function loadProfileIntoCalculator(dateStr, name) {
  document.getElementById("birth-date").value = dateStr;
  switchTab("calculator");
  calculateAge();
  showToast(`Loaded ${name}'s birthday`);
}

function deleteProfile(id) {
  const current = getSavedProfiles();
  const updated = current.filter(p => p.id !== id);
  saveProfilesToStorage(updated);
  showToast("Profile removed");
}

function openSaveProfileModal() {
  const birthInputVal = document.getElementById("birth-date").value;
  if (birthInputVal) {
    document.getElementById("profile-date").value = birthInputVal;
  }
  document.getElementById("save-modal").classList.remove("hidden");
  document.getElementById("profile-name").focus();
}

function closeSaveProfileModal() {
  document.getElementById("save-modal").classList.add("hidden");
  document.getElementById("save-profile-form").reset();
}

function saveProfileFromModal() {
  const name = document.getElementById("profile-name").value.trim();
  const birthDate = document.getElementById("profile-date").value;
  const tag = document.getElementById("profile-tag").value;

  if (!name || !birthDate) {
    showToast("Please fill in all required fields");
    return;
  }

  const profiles = getSavedProfiles();
  const newProfile = {
    id: "prof_" + Date.now(),
    name,
    birthDate,
    tag,
    createdAt: new Date().toISOString()
  };

  profiles.unshift(newProfile);
  saveProfilesToStorage(profiles);
  closeSaveProfileModal();
  showToast(`Profile "${name}" saved!`);
}

/**
 * Copy Formatted Age Summary to Clipboard
 */
function copySummaryCard() {
  if (!currentCalculationData) return;

  const { diff, birthDate, targetDate } = currentCalculationData;
  const totalMonths = (diff.years * 12) + diff.months;
  const totalDays = diff.totalDays;

  const summary = `Chronos Age Report:
-------------------------
Age: ${diff.years} Years, ${diff.months} Months, ${diff.days} Days
Born On: ${birthDate.toDateString()}
Calculated At: ${targetDate.toDateString()}
Total Duration: ${totalMonths.toLocaleString()} Months | ${totalDays.toLocaleString()} Days
Lifespan Heartbeats: ~${Math.floor(totalDays * 24 * 60 * 80).toLocaleString()} beats
Astrology: ${document.getElementById("zodiac-name").textContent} (${document.getElementById("zodiac-element").textContent})`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(summary).then(() => {
      showToast("Age report copied to clipboard!");
    }).catch(() => {
      fallbackCopy(summary);
    });
  } else {
    fallbackCopy(summary);
  }
}

function fallbackCopy(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand("copy");
    showToast("Age report copied to clipboard!");
  } catch (err) {
    showToast("Failed to copy report");
  }
  document.body.removeChild(textarea);
}

/**
 * Toast helper
 */
let toastTimeout;
function showToast(msg) {
  const toast = document.getElementById("toast");
  const msgEl = document.getElementById("toast-msg");
  if (!toast || !msgEl) return;

  msgEl.textContent = msg;
  toast.classList.remove("translate-y-20", "opacity-0");
  toast.classList.add("translate-y-0", "opacity-100");

  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.remove("translate-y-0", "opacity-100");
    toast.classList.add("translate-y-20", "opacity-0");
  }, 2600);
}

/**
 * Escape HTML utility
 */
function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}