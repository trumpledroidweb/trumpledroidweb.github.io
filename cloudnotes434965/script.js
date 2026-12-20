/**
 * Cloud Notes - Complete Production Client Engine
 * Features: Email/password auth, D1 Cloud persistence, offline word calculation,
 * real-time search, category filtering, multi-device sync, OTP reset.
 */

(function () {
  'use strict';

  // State Management
  const state = {
    appId: null,
    apiBaseUrl: 'https://trumpledroid-api.cloudbeta28624.workers.dev',
    token: localStorage.getItem('cloudnotes_token') || null,
    user: JSON.parse(localStorage.getItem('cloudnotes_user') || 'null'),
    notes: [],
    activeFilter: 'all',
    searchQuery: '',
    viewMode: 'grid', // 'grid' | 'list'
    sortBy: 'newest',
    pendingDeleteId: null
  };

  // DOM Elements Cache
  const el = {
    toastContainer: document.getElementById('toastContainer'),
    authModal: document.getElementById('authModal'),
    loginForm: document.getElementById('loginForm'),
    registerForm: document.getElementById('registerForm'),
    forgotPasswordContainer: document.getElementById('forgotPasswordContainer'),
    requestOtpForm: document.getElementById('requestOtpForm'),
    resetPassForm: document.getElementById('resetPassForm'),
    tabLogin: document.getElementById('tabLogin'),
    tabRegister: document.getElementById('tabRegister'),
    showForgotBtn: document.getElementById('showForgotBtn'),
    backToLoginBtn: document.getElementById('backToLoginBtn'),

    // Inputs
    loginEmail: document.getElementById('loginEmail'),
    loginPassword: document.getElementById('loginPassword'),
    regName: document.getElementById('regName'),
    regEmail: document.getElementById('regEmail'),
    regPassword: document.getElementById('regPassword'),
    otpEmail: document.getElementById('otpEmail'),
    otpCodeInput: document.getElementById('otpCodeInput'),
    newPasswordInput: document.getElementById('newPasswordInput'),

    // Spinners & Buttons
    submitLoginBtn: document.getElementById('submitLoginBtn'),
    loginSpinner: document.getElementById('loginSpinner'),
    submitRegBtn: document.getElementById('submitRegBtn'),
    regSpinner: document.getElementById('regSpinner'),
    requestOtpBtn: document.getElementById('requestOtpBtn'),
    otpSpinner: document.getElementById('otpSpinner'),
    confirmResetBtn: document.getElementById('confirmResetBtn'),
    resetSpinner: document.getElementById('resetSpinner'),
    logoutBtn: document.getElementById('logoutBtn'),
    refreshSyncBtn: document.getElementById('refreshSyncBtn'),
    syncDot: document.getElementById('syncDot'),
    syncStatus: document.getElementById('syncStatus'),

    // User Profile
    userAvatar: document.getElementById('userAvatar'),
    userNameDisplay: document.getElementById('userNameDisplay'),
    userEmailDisplay: document.getElementById('userEmailDisplay'),

    // Modals
    noteModal: document.getElementById('noteModal'),
    noteForm: document.getElementById('noteForm'),
    modalTitle: document.getElementById('modalTitle'),
    modalColorIndicator: document.getElementById('modalColorIndicator'),
    noteEditId: document.getElementById('noteEditId'),
    noteTitleInput: document.getElementById('noteTitleInput'),
    noteCategoryInput: document.getElementById('noteCategoryInput'),
    notePinCheckbox: document.getElementById('notePinCheckbox'),
    noteDescriptionInput: document.getElementById('noteDescriptionInput'),
    editorStats: document.getElementById('editorStats'),
    closeNoteModalBtn: document.getElementById('closeNoteModalBtn'),
    cancelNoteModalBtn: document.getElementById('cancelNoteModalBtn'),
    saveNoteBtn: document.getElementById('saveNoteBtn'),
    saveNoteSpinner: document.getElementById('saveNoteSpinner'),
    saveNoteText: document.getElementById('saveNoteText'),

    deleteModal: document.getElementById('deleteModal'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    deleteSpinner: document.getElementById('deleteSpinner'),

    // Views & Controls
    notesContainer: document.getElementById('notesContainer'),
    emptyState: document.getElementById('emptyState'),
    emptyStateSubtext: document.getElementById('emptyStateSubtext'),
    emptyCreateBtn: document.getElementById('emptyCreateBtn'),
    sidebarNewNoteBtn: document.getElementById('sidebarNewNoteBtn'),
    headerNewNoteBtn: document.getElementById('headerNewNoteBtn'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    sortSelect: document.getElementById('sortSelect'),
    sectionTitle: document.getElementById('sectionTitle'),
    filteredCountBadge: document.getElementById('filteredCountBadge'),
    gridViewBtn: document.getElementById('gridViewBtn'),
    listViewBtn: document.getElementById('listViewBtn'),
    openMobileDrawerBtn: document.getElementById('openMobileDrawerBtn'),
    mobileDrawerOverlay: document.getElementById('mobileDrawerOverlay'),
    sidebar: document.getElementById('sidebar'),

    // Metrics
    metricTotalNotes: document.getElementById('metricTotalNotes'),
    metricPinnedNotes: document.getElementById('metricPinnedNotes'),
    metricTotalWords: document.getElementById('metricTotalWords'),
    currentFilterLabel: document.getElementById('currentFilterLabel'),
    statAllNotes: document.getElementById('statAllNotes'),
    statPinnedNotes: document.getElementById('statPinnedNotes'),
    statWorkNotes: document.getElementById('statWorkNotes'),
    statPersonalNotes: document.getElementById('statPersonalNotes'),
    statIdeasNotes: document.getElementById('statIdeasNotes')
  };

  // Local Offline Business Logic & Calculations
  const Calculations = {
    countWords: function (text) {
      if (!text || typeof text !== 'string') return 0;
      const clean = text.trim();
      return clean === '' ? 0 : clean.split(/\s+/).length;
    },
    countCharacters: function (text) {
      return text ? text.length : 0;
    },
    calculateTotalWords: function (notesList) {
      return notesList.reduce((acc, note) => {
        const text = (note.data && note.data.description) || '';
        return acc + Calculations.countWords(text);
      }, 0);
    },
    filterAndSortNotes: function (notesList, filter, query, sortBy) {
      let filtered = [...notesList];

      // Tag & Pinned Filter
      if (filter === 'pinned') {
        filtered = filtered.filter(n => n.data && n.data.is_pinned === true);
      } else if (filter !== 'all') {
        filtered = filtered.filter(n => n.data && (n.data.category || '').toLowerCase() === filter.toLowerCase());
      }

      // Search Filter
      if (query && query.trim() !== '') {
        const q = query.toLowerCase().trim();
        filtered = filtered.filter(n => {
          const title = (n.data && n.data.title || '').toLowerCase();
          const desc = (n.data && n.data.description || '').toLowerCase();
          const cat = (n.data && n.data.category || '').toLowerCase();
          return title.includes(q) || desc.includes(q) || cat.includes(q);
        });
      }

      // Sorting
      filtered.sort((a, b) => {
        // Pinned notes always surface to top first
        const pinA = a.data && a.data.is_pinned ? 1 : 0;
        const pinB = b.data && b.data.is_pinned ? 1 : 0;
        if (pinA !== pinB) return pinB - pinA;

        if (sortBy === 'title') {
          const tA = (a.data && a.data.title || '').toLowerCase();
          const tB = (b.data && b.data.title || '').toLowerCase();
          return tA.localeCompare(tB);
        } else if (sortBy === 'oldest') {
          return new Date(a.created_at || 0) - new Date(b.created_at || 0);
        } else {
          // Newest
          return new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0);
        }
      });

      return filtered;
    }
  };

  // Toast System
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    const colors = {
      success: 'bg-emerald-600/90 text-white border-emerald-500/50',
      error: 'bg-rose-600/90 text-white border-rose-500/50',
      info: 'bg-slate-800/95 text-slate-100 border-slate-700'
    };
    toast.className = `p-3.5 px-4 rounded-xl text-xs font-medium border shadow-xl backdrop-blur-md flex items-center justify-between gap-3 pointer-events-auto transition-all duration-300 transform translate-y-2 opacity-0 ${colors[type] || colors.info}`;
    
    toast.innerHTML = `
      <div class="flex items-center gap-2">
        <span>${message}</span>
      </div>
      <button class="text-white/70 hover:text-white">&times;</button>
    `;

    el.toastContainer.appendChild(toast);
    requestAnimationFrame(() => {
      toast.classList.remove('translate-y-2', 'opacity-0');
    });

    const close = () => {
      toast.classList.add('opacity-0', 'translate-x-4');
      setTimeout(() => toast.remove(), 250);
    };

    toast.querySelector('button').addEventListener('click', close);
    setTimeout(close, 4000);
  }

  // Network API Engine
  const Api = {
    async getAppId() {
      if (state.appId) return state.appId;
      try {
        const res = await fetch('app-meta.json');
        if (res.ok) {
          const meta = await res.json();
          state.appId = meta.app_id || meta.app_name || 'cloudnotes';
          return state.appId;
        }
      } catch (err) {
        console.warn('Could not read app-meta.json, falling back:', err);
      }
      state.appId = 'cloudnotes';
      return state.appId;
    },

    async register(email, password, name) {
      const appId = await this.getAppId();
      const res = await fetch(`${state.apiBaseUrl}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: appId, email, password, name })
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || data.error || 'Registration failed');
      }
      return data;
    },

    async login(email, password) {
      const appId = await this.getAppId();
      const res = await fetch(`${state.apiBaseUrl}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: appId, email, password })
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || data.error || 'Invalid credentials');
      }
      return data;
    },

    async logout() {
      if (!state.token) return;
      try {
        await fetch(`${state.apiBaseUrl}/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${state.token}`
          }
        });
      } catch (e) {
        console.warn('Logout network error ignored:', e);
      }
    },

    async requestOtp(email) {
      const appId = await this.getAppId();
      const res = await fetch(`${state.apiBaseUrl}/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: appId, email })
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || data.error || 'Failed to dispatch OTP');
      }
      return data;
    },

    async resetPassword(email, otp, newPassword) {
      const appId = await this.getAppId();
      const res = await fetch(`${state.apiBaseUrl}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_id: appId, email, otp, new_password: newPassword })
      });
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || data.error || 'Password reset failed');
      }
      return data;
    },

    async fetchNotes() {
      if (!state.token) return [];
      const res = await fetch(`${state.apiBaseUrl}/data?collection=notes`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${state.token}`
        }
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        if (res.status === 401) {
          handleSessionExpired();
        }
        throw new Error(json.message || json.error || 'Failed to load notes');
      }
      return json.records || [];
    },

    async createNote(notePayload) {
      const res = await fetch(`${state.apiBaseUrl}/data`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${state.token}`
        },
        body: JSON.stringify({
          collection: 'notes',
          data: notePayload
        })
      });
      const json = await res.json();
      if (!res.ok || json.success === false || !json.record) {
        throw new Error(json.message || json.error || 'Failed to save note');
      }
      return json.record;
    },

    async updateNote(id, updatedFields) {
      const res = await fetch(`${state.apiBaseUrl}/data`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${state.token}`
        },
        body: JSON.stringify({
          id: id,
          data: updatedFields
        })
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        throw new Error(json.message || json.error || 'Failed to update note');
      }
      return json;
    },

    async deleteNote(id) {
      const res = await fetch(`${state.apiBaseUrl}/data?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${state.token}`
        }
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        throw new Error(json.message || json.error || 'Failed to delete note');
      }
      return json;
    }
  };

  // Session Management
  function setSession(token, user) {
    state.token = token;
    state.user = user;
    if (token) {
      localStorage.setItem('cloudnotes_token', token);
    } else {
      localStorage.removeItem('cloudnotes_token');
    }
    if (user) {
      localStorage.setItem('cloudnotes_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('cloudnotes_user');
    }
    updateProfileUI();
  }

  function handleSessionExpired() {
    setSession(null, null);
    el.authModal.classList.remove('hidden');
    showToast('Your session has expired. Please sign in again.', 'info');
  }

  function updateProfileUI() {
    if (state.user) {
      const displayName = state.user.name || (state.user.email ? state.user.email.split('@')[0] : 'User');
      el.userNameDisplay.textContent = displayName;
      el.userEmailDisplay.textContent = state.user.email || '';
      el.userAvatar.textContent = displayName.charAt(0).toUpperCase();
    } else {
      el.userNameDisplay.textContent = 'Guest User';
      el.userEmailDisplay.textContent = 'Not authenticated';
      el.userAvatar.textContent = '?';
    }
  }

  // Sync Notes from Cloud
  async function syncNotes(silent = false) {
    if (!state.token) return;
    try {
      el.syncDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-ping';
      el.syncStatus.textContent = 'Syncing...';

      const remoteNotes = await Api.fetchNotes();
      state.notes = remoteNotes;
      renderApp();

      el.syncDot.className = 'w-2 h-2 rounded-full bg-emerald-500';
      el.syncStatus.textContent = 'Cloud Synchronized';
      if (!silent) showToast('Notebook synchronized with cloud database', 'success');
    } catch (err) {
      el.syncDot.className = 'w-2 h-2 rounded-full bg-rose-500';
      el.syncStatus.textContent = 'Sync Error';
      if (!silent) showToast(err.message, 'error');
    }
  }

  // Render Engine
  function renderApp() {
    // 1. Recalculate deterministic statistics locally
    const totalCount = state.notes.length;
    const pinnedCount = state.notes.filter(n => n.data && n.data.is_pinned).length;
    const workCount = state.notes.filter(n => n.data && (n.data.category || '').toLowerCase() === 'work').length;
    const personalCount = state.notes.filter(n => n.data && (n.data.category || '').toLowerCase() === 'personal').length;
    const ideasCount = state.notes.filter(n => n.data && (n.data.category || '').toLowerCase() === 'ideas').length;
    const totalWords = Calculations.calculateTotalWords(state.notes);

    // Update badges & metrics
    el.statAllNotes.textContent = totalCount;
    el.statPinnedNotes.textContent = pinnedCount;
    el.statWorkNotes.textContent = workCount;
    el.statPersonalNotes.textContent = personalCount;
    el.statIdeasNotes.textContent = ideasCount;

    el.metricTotalNotes.textContent = totalCount;
    el.metricPinnedNotes.textContent = pinnedCount;
    el.metricTotalWords.textContent = totalWords.toLocaleString();

    // 2. Filter & Sort
    const visibleNotes = Calculations.filterAndSortNotes(
      state.notes,
      state.activeFilter,
      state.searchQuery,
      state.sortBy
    );

    el.filteredCountBadge.textContent = `${visibleNotes.length} item${visibleNotes.length === 1 ? '' : 's'}`;
    el.currentFilterLabel.textContent = state.activeFilter === 'all' ? 'All Notes' : state.activeFilter;

    // 3. Render Cards or Empty State
    el.notesContainer.innerHTML = '';
    if (visibleNotes.length === 0) {
      el.emptyState.classList.remove('hidden');
      el.emptyState.classList.add('flex');
      if (state.searchQuery) {
        el.emptyStateSubtext.textContent = `No notes matching "${state.searchQuery}". Try a different search term.`;
      } else {
        el.emptyStateSubtext.textContent = `No notes found in "${state.activeFilter}". Tap below to create one!`;
      }
    } else {
      el.emptyState.classList.add('hidden');
      el.emptyState.classList.remove('flex');

      // Grid or List styling
      if (state.viewMode === 'list') {
        el.notesContainer.className = 'flex flex-col gap-3';
      } else {
        el.notesContainer.className = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4';
      }

      visibleNotes.forEach(note => {
        const card = createNoteCard(note);
        el.notesContainer.appendChild(card);
      });
    }
  }

  function createNoteCard(note) {
    const data = note.data || {};
    const title = escapeHtml(data.title || 'Untitled Note');
    const desc = escapeHtml(data.description || '');
    const category = escapeHtml(data.category || 'personal');
    const color = data.color || 'indigo';
    const isPinned = data.is_pinned === true;

    const words = Calculations.countWords(data.description || '');
    const createdDate = note.created_at ? new Date(note.created_at).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }) : 'Today';

    const card = document.createElement('div');
    card.className = `note-card-item note-card-${color} bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative group shadow-sm`;

    card.innerHTML = `
      <div>
        <!-- Top bar of card -->
        <div class="flex items-start justify-between gap-2 mb-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-slate-900/90 text-slate-300 border border-slate-700">
              ${category}
            </span>
            ${isPinned ? `<span class="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">📌 Pinned</span>` : ''}
          </div>
          <div class="flex items-center gap-1 opacity-90 sm:opacity-0 group-hover:opacity-100 transition-opacity">
            <button class="pin-toggle-btn p-1 text-slate-400 hover:text-amber-400 rounded-lg hover:bg-slate-700 transition-colors" title="${isPinned ? 'Unpin' : 'Pin note'}">
              <svg class="w-4 h-4" fill="${isPinned ? 'currentColor' : 'none'}" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"/></svg>
            </button>
            <button class="edit-note-btn p-1 text-slate-400 hover:text-indigo-400 rounded-lg hover:bg-slate-700 transition-colors" title="Edit note">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
            </button>
            <button class="delete-note-btn p-1 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-700 transition-colors" title="Delete note">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </div>

        <!-- Note Title -->
        <h4 class="font-bold text-slate-100 text-base leading-snug tracking-tight mb-2 group-hover:text-white">${title}</h4>

        <!-- Note Content Preview -->
        <p class="text-xs text-slate-400 font-normal leading-relaxed line-clamp-4 whitespace-pre-wrap">${desc}</p>
      </div>

      <!-- Card Metadata Footer -->
      <div class="pt-4 mt-4 border-t border-slate-700/60 flex items-center justify-between text-[11px] text-slate-400 font-mono">
        <span>${createdDate}</span>
        <span>${words} word${words === 1 ? '' : 's'}</span>
      </div>
    `;

    // Event Bindings
    card.querySelector('.pin-toggle-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      togglePin(note);
    });

    card.querySelector('.edit-note-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      openEditorModal(note);
    });

    card.querySelector('.delete-note-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      promptDelete(note.id);
    });

    card.addEventListener('click', () => {
      openEditorModal(note);
    });

    return card;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Pin Toggle Action
  async function togglePin(note) {
    const isPinned = !note.data.is_pinned;
    try {
      // Local optimistic update
      note.data.is_pinned = isPinned;
      renderApp();

      await Api.updateNote(note.id, {
        is_pinned: isPinned
      });
      showToast(isPinned ? 'Note pinned to top' : 'Note unpinned', 'success');
    } catch (err) {
      // Rollback
      note.data.is_pinned = !isPinned;
      renderApp();
      showToast(err.message, 'error');
    }
  }

  // Open Create / Edit Modal
  function openEditorModal(noteToEdit = null) {
    el.noteForm.reset();
    if (noteToEdit) {
      el.modalTitle.textContent = 'Edit Note';
      el.noteEditId.value = noteToEdit.id;
      el.noteTitleInput.value = noteToEdit.data.title || '';
      el.noteCategoryInput.value = (noteToEdit.data.category || 'work').toLowerCase();
      el.noteDescriptionInput.value = noteToEdit.data.description || '';
      el.notePinCheckbox.checked = !!noteToEdit.data.is_pinned;
      el.saveNoteText.textContent = 'Save Changes';

      const colorVal = noteToEdit.data.color || 'indigo';
      const radio = el.noteForm.querySelector(`input[name="noteColor"][value="${colorVal}"]`);
      if (radio) radio.checked = true;
    } else {
      el.modalTitle.textContent = 'Create New Note';
      el.noteEditId.value = '';
      el.noteCategoryInput.value = state.activeFilter !== 'all' && state.activeFilter !== 'pinned' ? state.activeFilter : 'work';
      el.notePinCheckbox.checked = state.activeFilter === 'pinned';
      el.saveNoteText.textContent = 'Save to Cloud';
      const defaultRadio = el.noteForm.querySelector('input[name="noteColor"][value="indigo"]');
      if (defaultRadio) defaultRadio.checked = true;
    }

    updateEditorStats();
    el.noteModal.classList.remove('hidden');
    el.noteTitleInput.focus();
  }

  function closeEditorModal() {
    el.noteModal.classList.add('hidden');
    el.noteForm.reset();
    el.noteEditId.value = '';
  }

  function updateEditorStats() {
    const text = el.noteDescriptionInput.value;
    const words = Calculations.countWords(text);
    const chars = Calculations.countCharacters(text);
    el.editorStats.textContent = `${words} words | ${chars} chars`;
  }

  // Save Note (Create or Update)
  async function handleSaveNote(e) {
    e.preventDefault();
    const id = el.noteEditId.value;
    const title = el.noteTitleInput.value.trim();
    const description = el.noteDescriptionInput.value.trim();
    const category = el.noteCategoryInput.value;
    const is_pinned = el.notePinCheckbox.checked;
    const colorRadio = el.noteForm.querySelector('input[name="noteColor"]:checked');
    const color = colorRadio ? colorRadio.value : 'indigo';

    if (!title || !description) {
      showToast('Please provide both note title and description', 'error');
      return;
    }

    el.saveNoteSpinner.classList.remove('hidden');
    el.saveNoteBtn.disabled = true;

    try {
      if (id) {
        // Update existing note
        await Api.updateNote(id, {
          title,
          description,
          category,
          color,
          is_pinned
        });
        // Update in-memory state
        const target = state.notes.find(n => n.id === id);
        if (target) {
          target.data = { ...target.data, title, description, category, color, is_pinned };
          target.updated_at = new Date().toISOString();
        }
        showToast('Note updated successfully', 'success');
      } else {
        // Create new note
        const createdRecord = await Api.createNote({
          title,
          description,
          category,
          color,
          is_pinned
        });
        state.notes.unshift(createdRecord);
        showToast('New note saved to cloud', 'success');
      }

      closeEditorModal();
      renderApp();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.saveNoteSpinner.classList.add('hidden');
      el.saveNoteBtn.disabled = false;
    }
  }

  // Delete Note Handling
  function promptDelete(noteId) {
    state.pendingDeleteId = noteId;
    el.deleteModal.classList.remove('hidden');
  }

  function closeDeleteModal() {
    state.pendingDeleteId = null;
    el.deleteModal.classList.add('hidden');
  }

  async function handleConfirmDelete() {
    if (!state.pendingDeleteId) return;
    el.deleteSpinner.classList.remove('hidden');
    el.confirmDeleteBtn.disabled = true;

    try {
      const deleteId = state.pendingDeleteId;
      await Api.deleteNote(deleteId);
      state.notes = state.notes.filter(n => n.id !== deleteId);
      closeDeleteModal();
      renderApp();
      showToast('Note permanently removed', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.deleteSpinner.classList.add('hidden');
      el.confirmDeleteBtn.disabled = false;
    }
  }

  // Authentication Handlers
  async function handleLogin(e) {
    e.preventDefault();
    const email = el.loginEmail.value.trim();
    const password = el.loginPassword.value;

    el.loginSpinner.classList.remove('hidden');
    el.submitLoginBtn.disabled = true;

    try {
      const res = await Api.login(email, password);
      if (!res.token) {
        throw new Error('Authentication response did not return a valid session token.');
      }
      setSession(res.token, res.user || { email });
      el.authModal.classList.add('hidden');
      showToast('Welcome back to Cloud Notes!', 'success');
      await syncNotes(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.loginSpinner.classList.add('hidden');
      el.submitLoginBtn.disabled = false;
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    const name = el.regName.value.trim();
    const email = el.regEmail.value.trim();
    const password = el.regPassword.value;

    el.regSpinner.classList.remove('hidden');
    el.submitRegBtn.disabled = true;

    try {
      // Step 1: Register Account
      await Api.register(email, password, name);
      showToast('Account registered! Signing you in...', 'info');

      // Step 2: Automatic Login to acquire Token
      const loginRes = await Api.login(email, password);
      setSession(loginRes.token, loginRes.user || { name, email });
      el.authModal.classList.add('hidden');
      showToast(`Welcome ${name}! Your cloud notebook is ready.`, 'success');
      await syncNotes(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.regSpinner.classList.add('hidden');
      el.submitRegBtn.disabled = false;
    }
  }

  async function handleRequestOtp(e) {
    e.preventDefault();
    const email = el.otpEmail.value.trim();
    el.otpSpinner.classList.remove('hidden');
    el.requestOtpBtn.disabled = true;

    try {
      await Api.requestOtp(email);
      showToast('OTP sent to your email address.', 'success');
      el.resetPassForm.classList.remove('hidden');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.otpSpinner.classList.add('hidden');
      el.requestOtpBtn.disabled = false;
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    const email = el.otpEmail.value.trim();
    const otp = el.otpCodeInput.value.trim();
    const newPassword = el.newPasswordInput.value;

    el.resetSpinner.classList.remove('hidden');
    el.confirmResetBtn.disabled = true;

    try {
      await Api.resetPassword(email, otp, newPassword);
      showToast('Password reset successful! Logging you in...', 'success');

      // Log in with new credentials
      const loginRes = await Api.login(email, newPassword);
      setSession(loginRes.token, loginRes.user || { email });
      el.authModal.classList.add('hidden');
      await syncNotes(true);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      el.resetSpinner.classList.add('hidden');
      el.confirmResetBtn.disabled = false;
    }
  }

  async function handleLogout() {
    await Api.logout();
    setSession(null, null);
    state.notes = [];
    renderApp();
    el.authModal.classList.remove('hidden');
    showToast('Signed out securely', 'info');
  }

  // Setup Event Listeners
  function setupEvents() {
    // Auth Tab Switchers
    el.tabLogin.addEventListener('click', () => {
      el.tabLogin.className = 'py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white shadow-sm transition-all';
      el.tabRegister.className = 'py-2 text-xs font-semibold rounded-lg text-slate-400 hover:text-white transition-all';
      el.loginForm.classList.remove('hidden');
      el.registerForm.classList.add('hidden');
      el.forgotPasswordContainer.classList.add('hidden');
    });

    el.tabRegister.addEventListener('click', () => {
      el.tabRegister.className = 'py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white shadow-sm transition-all';
      el.tabLogin.className = 'py-2 text-xs font-semibold rounded-lg text-slate-400 hover:text-white transition-all';
      el.registerForm.classList.remove('hidden');
      el.loginForm.classList.add('hidden');
      el.forgotPasswordContainer.classList.add('hidden');
    });

    el.showForgotBtn.addEventListener('click', () => {
      el.loginForm.classList.add('hidden');
      el.registerForm.classList.add('hidden');
      el.forgotPasswordContainer.classList.remove('hidden');
    });

    el.backToLoginBtn.addEventListener('click', () => {
      el.forgotPasswordContainer.classList.add('hidden');
      el.loginForm.classList.remove('hidden');
    });

    // Forms
    el.loginForm.addEventListener('submit', handleLogin);
    el.registerForm.addEventListener('submit', handleRegister);
    el.requestOtpForm.addEventListener('submit', handleRequestOtp);
    el.resetPassForm.addEventListener('submit', handleResetPassword);
    el.logoutBtn.addEventListener('click', handleLogout);

    // Note Modal
    el.sidebarNewNoteBtn.addEventListener('click', () => openEditorModal());
    el.headerNewNoteBtn.addEventListener('click', () => openEditorModal());
    el.emptyCreateBtn.addEventListener('click', () => openEditorModal());
    el.closeNoteModalBtn.addEventListener('click', closeEditorModal);
    el.cancelNoteModalBtn.addEventListener('click', closeEditorModal);
    el.noteForm.addEventListener('submit', handleSaveNote);
    el.noteDescriptionInput.addEventListener('input', updateEditorStats);

    // Delete Modal
    el.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    el.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);

    // Sync button
    el.refreshSyncBtn.addEventListener('click', () => syncNotes(false));

    // Search and Clear
    el.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      if (state.searchQuery) {
        el.clearSearchBtn.classList.remove('hidden');
      } else {
        el.clearSearchBtn.classList.add('hidden');
      }
      renderApp();
    });

    el.clearSearchBtn.addEventListener('click', () => {
      el.searchInput.value = '';
      state.searchQuery = '';
      el.clearSearchBtn.classList.add('hidden');
      renderApp();
    });

    // Sort
    el.sortSelect.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderApp();
    });

    // View toggles
    el.gridViewBtn.addEventListener('click', () => {
      state.viewMode = 'grid';
      el.gridViewBtn.className = 'p-1.5 rounded-md text-white bg-indigo-600 shadow-sm transition-all';
      el.listViewBtn.className = 'p-1.5 rounded-md text-slate-400 hover:text-slate-200 transition-all';
      renderApp();
    });

    el.listViewBtn.addEventListener('click', () => {
      state.viewMode = 'list';
      el.listViewBtn.className = 'p-1.5 rounded-md text-white bg-indigo-600 shadow-sm transition-all';
      el.gridViewBtn.className = 'p-1.5 rounded-md text-slate-400 hover:text-slate-200 transition-all';
      renderApp();
    });

    // Category / Tag navigation buttons
    document.querySelectorAll('.nav-filter-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        document.querySelectorAll('.nav-filter-btn').forEach(b => b.classList.remove('active'));
        const targetBtn = e.currentTarget;
        targetBtn.classList.add('active');
        state.activeFilter = targetBtn.dataset.filter || 'all';

        // Close mobile drawer if open
        closeMobileDrawer();
        renderApp();
      });
    });

    // Mobile Drawer
    el.openMobileDrawerBtn.addEventListener('click', openMobileDrawer);
    el.mobileDrawerOverlay.addEventListener('click', closeMobileDrawer);
  }

  function openMobileDrawer() {
    el.sidebar.classList.remove('hidden');
    el.sidebar.classList.add('fixed', 'inset-y-0', 'left-0', 'flex', 'z-50', 'w-72', 'bg-slate-950');
    el.mobileDrawerOverlay.classList.remove('hidden');
  }

  function closeMobileDrawer() {
    el.sidebar.classList.add('hidden');
    el.sidebar.classList.remove('fixed', 'inset-y-0', 'left-0', 'z-50', 'w-72');
    el.mobileDrawerOverlay.classList.add('hidden');
  }

  // Application Startup
  async function init() {
    await Api.getAppId();
    setupEvents();
    updateProfileUI();

    if (!state.token) {
      el.authModal.classList.remove('hidden');
    } else {
      el.authModal.classList.add('hidden');
      await syncNotes(true);
    }
  }

  // Bootstrap when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();