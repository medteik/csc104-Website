// QueueLess — Student Queue Management System
// Client-side Navigation, Validation, Sanitization, Mock API & Queue Logic

// --------------------------------------------------------------------------
// 1. CONFIGURATION, CONSTANTS & LOCAL STORAGE KEYS
// --------------------------------------------------------------------------
const API_BASE_URL = 'http://localhost:8080/api';

const STORAGE_KEYS = {
  SESSION: 'ql_session_user'
};

const TICKET_STATUS = {
  WAITING: 'WAITING',
  CALLED: 'CALLED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED'
};

const OFFICE_STATUS = {
  ACTIVE: 'ACTIVE',
  CLOSED: 'CLOSED',
  UNAVAILABLE: 'UNAVAILABLE'
};

const ACCOUNT_STATUS = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  SUSPENDED: 'SUSPENDED'
};

// --------------------------------------------------------------------------
// 2. SECURITY, SANITIZATION & ANTI-TROLLING VALIDATION
// --------------------------------------------------------------------------
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function collapseSpaces(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function containsUrlOrLink(value) {
  const str = String(value ?? '');
  return /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|edu|ph|io|gov|xyz|info|co)\b)/i.test(str);
}

const PROFANITY_BLOCKLIST = [
  'fuck', 'fucker', 'fucking', 'motherfucker', 'fuk', 'fck',
  'shit', 'bullshit', 'shitty',
  'bitch', 'bitches', 'btch',
  'asshole', 'jackass', 'dumbass',
  'bastard', 'cunt', 'whore', 'slut',
  'dickhead', 'cocksucker', 'pussy',
  'nigger', 'nigga', 'faggot', 'fag', 'retard',
  'porn', 'hentai', 'penis', 'vagina',
  'putangina', 'tangina', 'gago', 'tarantado', 'ulol', 'bobo', 'tanga', 'pakyu', 'kantot', 'kupal', 'hayop',
  'kys', 'killyourself'
];

const RESERVED_USERNAMES = new Set([
  'admin', 'admin01', 'administrator',
  'staff', 'staff01', 'moderator',
  'registrar', 'cashier', 'clinic',
  'system', 'queueless', 'support',
  'root', 'test', 'null', 'undefined',
  'anonymous', 'guest', 'official',
  'superuser', 'sysadmin', 'helpdesk'
]);

const STRICT_CORE_RESERVED = new Set([
  'system', 'queueless', 'root', 'test', 'null', 'undefined', 'anonymous', 'guest', 'official'
]);

function mapLeetspeak(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[4@]/g, 'a')
    .replace(/[$5]/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b');
}

function squeezeRepeats(str) {
  return str.replace(/(.)\1+/g, '$1');
}

function containsProfanity(rawValue) {
  const raw = String(rawValue ?? '').trim();
  if (!raw) return false;

  const mapped = mapLeetspeak(raw);

  // Check each whitespace-separated token with punctuation stripped (catches f.u.c.k, b!tch, a$$hole)
  const rawTokens = mapped.split(/\s+/);
  for (const token of rawTokens) {
    const clean = token.replace(/[^a-z]/g, '');
    const squeezed = squeezeRepeats(clean);
    for (const bad of PROFANITY_BLOCKLIST) {
      if (clean === bad || squeezed === squeezeRepeats(bad)) {
        return true;
      }
      if (bad.length >= 4 && (clean.includes(bad) || squeezed.includes(squeezeRepeats(bad)))) {
        return true;
      }
    }
  }

  // Collapse separated single-character runs (catches "f u c k", "g a g o")
  const spacedRuns = mapped.replace(/\b([a-z])(?:\s+([a-z])){2,}\b/g, m => m.replace(/\s+/g, ''));
  const compactSpaced = spacedRuns.replace(/[^a-z\s]/g, '').split(/\s+/);
  for (const token of compactSpaced) {
    const squeezed = squeezeRepeats(token);
    for (const bad of PROFANITY_BLOCKLIST) {
      if (token === bad || squeezed === squeezeRepeats(bad) || (bad.length >= 4 && token.includes(bad))) {
        return true;
      }
    }
  }

  // Strong substring check across full stripped text (only long unambiguous terms to avoid false positives)
  const fullyStripped = mapped.replace(/[^a-z]/g, '');
  const fullySqueezed = squeezeRepeats(fullyStripped);
  const strongSubstrings = ['fuck', 'bitch', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'asshole', 'motherfucker', 'putangina', 'tangina', 'tarantado', 'killyourself'];
  for (const bad of strongSubstrings) {
    if (fullyStripped.includes(bad) || fullySqueezed.includes(squeezeRepeats(bad))) {
      return true;
    }
  }

  return false;
}

function isReservedUsername(username, { allowStaffPrefixes = false } = {}) {
  const lower = String(username ?? '').trim().toLowerCase();
  if (!lower) return false;
  if (allowStaffPrefixes) {
    return STRICT_CORE_RESERVED.has(lower);
  }
  if (RESERVED_USERNAMES.has(lower)) return true;
  return /^(admin|staff|sys)/.test(lower);
}

function validateUniversityId(raw) {
  const val = String(raw ?? '').trim();
  if (!val) return { ok: false, error: 'University / Student ID is required.' };
  if (val.length < 5 || val.length > 30) {
    return { ok: false, error: 'University / Student ID must be between 5 and 30 characters.' };
  }
  if (!/^[A-Za-z0-9-]+$/.test(val)) {
    return { ok: false, error: 'University / Student ID may only contain letters, numbers, and hyphens.' };
  }
  if (containsProfanity(val)) {
    return { ok: false, error: 'Please use your real University / Student ID and appropriate wording.' };
  }
  return { ok: true, value: val };
}

function validateUsername(raw, options = {}) {
  const val = String(raw ?? '').trim().toLowerCase();
  if (!val) return { ok: false, error: 'Username is required.' };
  if (val.length < 3 || val.length > 30) {
    return { ok: false, error: 'Username must be between 3 and 30 characters.' };
  }
  if (!/^[a-z0-9._]{3,30}$/.test(val)) {
    return { ok: false, error: 'Username may only contain lowercase letters, digits, dots, and underscores.' };
  }
  if (/^[._]|[._]$/.test(val) || val.includes('..')) {
    return { ok: false, error: 'Username cannot start or end with a dot/underscore or contain "..".' };
  }
  if (isReservedUsername(val, options)) {
    return { ok: false, error: 'This username is reserved and cannot be used.' };
  }
  if (containsProfanity(val)) {
    return { ok: false, error: 'Please use your real name and appropriate wording.' };
  }
  return { ok: true, value: val };
}

function validatePersonName(raw, label = 'Name') {
  const val = collapseSpaces(raw);
  if (!val) return { ok: false, error: `${label} is required.` };
  if (val.length < 2 || val.length > 100) {
    return { ok: false, error: `${label} must be between 2 and 100 characters.` };
  }
  if (containsUrlOrLink(val)) {
    return { ok: false, error: 'Please use your real name and appropriate wording.' };
  }
  if (!/^[\p{L}\s'.-]+$/u.test(val) || !/\p{L}/u.test(val)) {
    return { ok: false, error: `${label} may only contain letters, spaces, hyphens, apostrophes, and periods.` };
  }
  if (containsProfanity(val)) {
    return { ok: false, error: 'Please use your real name and appropriate wording.' };
  }
  return { ok: true, value: val };
}

function validateEmail(raw) {
  const val = String(raw ?? '').trim().toLowerCase();
  if (!val) return { ok: false, error: 'Email address is required.' };
  if (val.length > 255) {
    return { ok: false, error: 'Email address must not exceed 255 characters.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true, value: val };
}

function validatePhoneNumber(raw) {
  const val = collapseSpaces(raw);
  if (!val) return { ok: true, value: '' };
  if (val.length > 20 || !/^[+0-9 -]{7,20}$/.test(val)) {
    return { ok: false, error: 'Phone number must be 7–20 characters using digits, spaces, "+", or hyphens only.' };
  }
  const digitCount = (val.match(/\d/g) || []).length;
  if (digitCount < 7) {
    return { ok: false, error: 'Please enter a valid phone number with at least 7 digits.' };
  }
  return { ok: true, value: val };
}

function validatePassword(raw, label = 'Password') {
  const val = String(raw ?? '');
  if (!val) return { ok: false, error: `${label} is required.` };
  if (val.length < 8 || val.length > 72) {
    return { ok: false, error: `${label} must be between 8 and 72 characters.` };
  }
  return { ok: true, value: val };
}

function validateServicePurpose(raw) {
  const val = collapseSpaces(raw);
  if (!val) return { ok: true, value: 'General Service' };
  if (val.length > 120) {
    return { ok: false, error: 'Service purpose must not exceed 120 characters.' };
  }
  if (containsUrlOrLink(val)) {
    return { ok: false, error: 'Links and URLs are not allowed in the service purpose field.' };
  }
  if (containsProfanity(val)) {
    return { ok: false, error: 'Please use appropriate wording for your service purpose.' };
  }
  return { ok: true, value: val };
}

function validateCancellationRemarks(raw) {
  const val = collapseSpaces(raw);
  if (!val) return { ok: true, value: '' };
  if (val.length > 200) {
    return { ok: false, error: 'Cancellation remarks must not exceed 200 characters.' };
  }
  if (containsUrlOrLink(val)) {
    return { ok: false, error: 'Links and URLs are not allowed in cancellation remarks.' };
  }
  if (containsProfanity(val)) {
    return { ok: false, error: 'Please use appropriate wording in your cancellation remarks.' };
  }
  return { ok: true, value: val };
}

function validateOfficePrefix(raw, existingOffices = [], ignoreOfficeId = null) {
  const val = String(raw ?? '').trim().toUpperCase();
  if (!val) return { ok: false, error: 'Ticket Prefix is required.' };
  if (!/^[A-Z]{2,5}$/.test(val)) {
    return { ok: false, error: 'Ticket Prefix must be 2–5 uppercase letters (e.g., REG, SCH).' };
  }
  const duplicate = existingOffices.find(o => o.id !== ignoreOfficeId && (o.ticketPrefix || o.prefix || '').toUpperCase() === val);
  if (duplicate) {
    return { ok: false, error: `Ticket Prefix "${val}" is already used by ${duplicate.name}.` };
  }
  return { ok: true, value: val };
}

function validateOfficeText(raw, label, minLen = 2, maxLen = 100) {
  const val = collapseSpaces(raw);
  if (!val) return { ok: false, error: `${label} is required.` };
  if (val.length < minLen || val.length > maxLen) {
    return { ok: false, error: `${label} must be between ${minLen} and ${maxLen} characters.` };
  }
  if (containsUrlOrLink(val)) {
    return { ok: false, error: `Links and URLs are not allowed in ${label}.` };
  }
  if (containsProfanity(val)) {
    return { ok: false, error: `Please use appropriate wording for ${label}.` };
  }
  return { ok: true, value: val };
}

// --------------------------------------------------------------------------
// 3. POPUP SYSTEM (qlPopup)
// Replaces all native alert() and confirm() dialogs with styled UI.
// --------------------------------------------------------------------------
const qlPopup = (() => {
  const ICONS = {
    info:        'i',
    success:     '✓',
    warning:     '!',
    error:       '✕',
    confirm:     '?',
    destructive: '!'
  };

  let _onConfirm   = null;
  let _onCancel    = null;
  let _inputConfig = null;
  let _focusBefore = null;
  let _closeTimer  = null;
  let _busy        = false;
  let _initialized = false;

  function _el(id) { return document.getElementById(id); }

  function _prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function _getFocusable(container) {
    return Array.from(container.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(el => el.offsetParent !== null);
  }

  function _syncScrollLock() {
    const popupOverlay = _el('ql-popup-overlay');
    const joinModal = _el('join-queue-modal');
    const editUserModal = _el('edit-user-modal');
    const anyOpen = (popupOverlay && !popupOverlay.hidden)
      || (joinModal && !joinModal.hidden)
      || (editUserModal && !editUserModal.hidden);
    document.body.style.overflow = anyOpen ? 'hidden' : '';
  }

  function show({
    type = 'info',
    title,
    message,
    details = null,
    input = null,
    confirmLabel = 'OK',
    cancelLabel = null,
    onConfirm = null,
    onCancel = null
  }) {
    const overlay    = _el('ql-popup-overlay');
    const iconWrap   = _el('ql-popup-icon-wrap');
    const iconEl     = _el('ql-popup-icon');
    const titleEl    = _el('ql-popup-title');
    const msgEl      = _el('ql-popup-message');
    const detailsEl  = _el('ql-popup-details');
    const inputWrap  = _el('ql-popup-input-wrap');
    const inputLabel = _el('ql-popup-input-label');
    const inputEl    = _el('ql-popup-input');
    const inputErr   = _el('ql-popup-input-error');
    const footerEl   = _el('ql-popup-footer');

    if (!overlay) return;

    if (_closeTimer) {
      clearTimeout(_closeTimer);
      _closeTimer = null;
      overlay.classList.remove('ql-popup-overlay--closing');
    }

    _busy        = false;
    _onConfirm   = onConfirm;
    _onCancel    = onCancel;
    _inputConfig = input;
    if (overlay.hidden) {
      _focusBefore = document.activeElement;
    }

    iconWrap.className  = `ql-popup-icon-wrap ql-popup-icon-wrap--${type}`;
    iconEl.textContent  = ICONS[type] || 'i';

    titleEl.textContent = title   || '';
    msgEl.textContent   = message || '';

    // Detail rows (escaped safely)
    if (details && details.length > 0) {
      detailsEl.innerHTML = `<dl class="ql-popup-dl">${details.map(d =>
        `<dt>${escapeHtml(d.label)}</dt><dd>${escapeHtml(d.value)}</dd>`
      ).join('')}</dl>`;
      detailsEl.hidden = false;
    } else {
      detailsEl.innerHTML = '';
      detailsEl.hidden = true;
    }

    // Optional remarks input inside dialog
    if (inputWrap && inputLabel && inputEl && inputErr) {
      if (input) {
        inputLabel.textContent = input.label || 'Remarks (Optional)';
        inputEl.value = '';
        inputEl.maxLength = input.maxLength || 200;
        inputEl.placeholder = input.placeholder || '';
        inputErr.textContent = '';
        inputErr.hidden = true;
        inputWrap.hidden = false;
      } else {
        inputEl.value = '';
        inputErr.textContent = '';
        inputErr.hidden = true;
        inputWrap.hidden = true;
      }
    }

    // Footer buttons built via DOM nodes to avoid raw HTML injection
    footerEl.innerHTML = '';
    const confirmClass = type === 'destructive' ? 'ql-popup-btn--destructive' : 'ql-popup-btn--primary';

    let cancelBtn = null;
    if (cancelLabel) {
      cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'ql-popup-btn ql-popup-btn--secondary';
      cancelBtn.id = 'ql-popup-cancel-btn';
      cancelBtn.textContent = cancelLabel;
      cancelBtn.addEventListener('click', _handleCancel);
      footerEl.appendChild(cancelBtn);
    }

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = `ql-popup-btn ${confirmClass}`;
    confirmBtn.id = 'ql-popup-confirm-btn';
    confirmBtn.textContent = confirmLabel;
    confirmBtn.addEventListener('click', _handleConfirm);
    footerEl.appendChild(confirmBtn);

    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');
    _syncScrollLock();

    const initialFocus = (type === 'destructive' && cancelBtn) ? cancelBtn : confirmBtn;
    requestAnimationFrame(() => { if (initialFocus) initialFocus.focus(); });
  }

  async function _handleConfirm() {
    if (_busy) return;

    const inputEl  = _el('ql-popup-input');
    const inputErr = _el('ql-popup-input-error');
    let inputValue = '';

    if (_inputConfig && inputEl) {
      inputValue = inputEl.value;
      if (typeof _inputConfig.validate === 'function') {
        const res = _inputConfig.validate(inputValue);
        if (!res.ok) {
          if (inputErr) {
            inputErr.textContent = res.error;
            inputErr.hidden = false;
          }
          inputEl.focus();
          return;
        }
        inputValue = res.value;
      }
      if (inputErr) {
        inputErr.textContent = '';
        inputErr.hidden = true;
      }
    }

    const cb = _onConfirm;
    if (!cb) {
      close();
      return;
    }

    _busy = true;
    const confirmBtn = _el('ql-popup-confirm-btn');
    const cancelBtn  = _el('ql-popup-cancel-btn');
    if (confirmBtn) confirmBtn.disabled = true;
    if (cancelBtn) cancelBtn.disabled = true;

    try {
      await cb(inputValue);
      close();
    } catch (err) {
      _busy = false;
      if (confirmBtn) confirmBtn.disabled = false;
      if (cancelBtn) cancelBtn.disabled = false;
      if (inputErr && err && err.message) {
        inputErr.textContent = err.message;
        inputErr.hidden = false;
      }
    }
  }

  function _handleCancel() {
    if (_busy) return;
    const cb = _onCancel;
    close();
    if (cb) cb();
  }

  function close() {
    const overlay = _el('ql-popup-overlay');
    if (!overlay || overlay.hidden || _closeTimer) return;

    _busy        = false;
    _onConfirm   = null;
    _onCancel    = null;
    _inputConfig = null;

    const finishClose = () => {
      _closeTimer = null;
      overlay.classList.remove('ql-popup-overlay--closing');
      overlay.hidden = true;
      overlay.setAttribute('aria-hidden', 'true');
      _syncScrollLock();
      if (_focusBefore && typeof _focusBefore.focus === 'function') {
        _focusBefore.focus();
      }
      _focusBefore = null;
    };

    if (_prefersReducedMotion()) {
      finishClose();
    } else {
      overlay.classList.add('ql-popup-overlay--closing');
      _closeTimer = setTimeout(finishClose, 160);
    }
  }

  function alert(type, title, message, details = null) {
    show({ type, title, message, details, confirmLabel: 'Got It' });
  }

  function confirm({ type = 'confirm', title, message, details = null, input = null, confirmLabel = 'Confirm', cancelLabel = 'Cancel', onConfirm, onCancel }) {
    show({ type, title, message, details, input, confirmLabel, cancelLabel, onConfirm, onCancel });
  }

  function toast(type, message) {
    const container = _el('ql-toast-container');
    if (!container) return;
    const icons = { success: '✓', error: '✕', info: 'i', warning: '!' };

    const el = document.createElement('div');
    el.className = `ql-toast ql-toast--${type}`;

    const iconSpan = document.createElement('span');
    iconSpan.className = 'ql-toast-icon';
    iconSpan.setAttribute('aria-hidden', 'true');
    iconSpan.textContent = icons[type] || 'i';

    const msgSpan = document.createElement('span');
    msgSpan.className = 'ql-toast-msg';
    msgSpan.textContent = String(message ?? '');

    el.appendChild(iconSpan);
    el.appendChild(msgSpan);
    container.appendChild(el);

    setTimeout(() => {
      el.classList.add('ql-toast--exit');
      setTimeout(() => el.remove(), 350);
    }, 3500);
  }

  function init() {
    if (_initialized) return;
    _initialized = true;

    const overlay = _el('ql-popup-overlay');
    const closeBtn = _el('ql-popup-close-btn');
    if (!overlay) return;

    overlay.addEventListener('click', e => {
      if (e.target === overlay && !_busy) close();
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        if (!_busy) close();
      });
    }

    document.addEventListener('keydown', e => {
      if (overlay.hidden) return;
      if (e.key === 'Escape') {
        if (!_busy) {
          e.preventDefault();
          close();
        }
        return;
      }
      if (e.key === 'Tab') {
        const focusable = _getFocusable(overlay);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }

  return { show, alert, confirm, toast, close, init, _syncScrollLock };
})();

// --------------------------------------------------------------------------
// 4. CLIENT CACHE & SESSION STORAGE
// --------------------------------------------------------------------------

function normalizeUserRecord(u) {
  let firstName = u.firstName || '';
  let lastName = u.lastName || '';
  if (!firstName && u.name) {
    const parts = collapseSpaces(u.name).split(' ');
    firstName = parts[0] || 'User';
    lastName = parts.slice(1).join(' ') || 'Account';
  }
  const rawStatus = (u.accountStatus || u.status || ACCOUNT_STATUS.ACTIVE).toUpperCase();
  const accountStatus = Object.values(ACCOUNT_STATUS).includes(rawStatus) ? rawStatus : ACCOUNT_STATUS.ACTIVE;
  const resolvedId = u.userId != null ? u.userId : u.id;
  return {
    id: resolvedId,
    userId: u.userId != null ? Number(u.userId) : null,
    universityId: u.universityId || String(resolvedId || ''),
    username: (u.username || String(resolvedId || '')).toLowerCase(),
    password: u.password,
    firstName,
    lastName,
    email: (u.email || '').toLowerCase(),
    phoneNumber: u.phoneNumber || '',
    role: (u.role || 'STUDENT').toUpperCase(),
    assignedOffice: u.assignedOffice ?? null,
    accountStatus
  };
}

function normalizeOfficeRecord(o) {
  const prefixMap = { 'OFF-001': 'REG', 'OFF-002': 'CSH', 'OFF-003': 'CLN', 'OFF-004': 'ITO' };
  const resolvedId = o.officeId != null ? o.officeId : o.id;
  let status = (o.status || OFFICE_STATUS.ACTIVE).toUpperCase();
  if (status === 'OPEN') status = OFFICE_STATUS.ACTIVE;
  if (!Object.values(OFFICE_STATUS).includes(status)) status = OFFICE_STATUS.ACTIVE;
  let ticketPrefix = (o.ticketPrefix || o.prefix || prefixMap[resolvedId] || '').toUpperCase();
  if (ticketPrefix.length === 1 && prefixMap[resolvedId]) {
    ticketPrefix = prefixMap[resolvedId];
  }
  return {
    id: resolvedId,
    officeId: resolvedId,
    name: o.name,
    desc: o.desc || '',
    hours: o.hours || 'Schedule not set',
    location: o.location || 'Campus Building',
    avgDuration: Number(o.avgDuration) || 10,
    status,
    ticketPrefix: ticketPrefix || 'TKT',
    waitingCount: o.waitingCount != null ? Number(o.waitingCount) : null
  };
}

function normalizeTicketRecord(t) {
  const numMap = { 'R-': 'REG-', 'C-': 'CSH-', 'H-': 'CLN-', 'I-': 'ITO-' };
  let ticketNumber = t.ticketNumber || '';
  for (const [oldPre, newPre] of Object.entries(numMap)) {
    if (ticketNumber.startsWith(oldPre)) {
      ticketNumber = newPre + ticketNumber.slice(oldPre.length);
      break;
    }
  }
  const resolvedId = t.ticketId != null ? t.ticketId : t.id;
  return {
    ...t,
    id: resolvedId,
    ticketId: resolvedId,
    studentId: t.studentId || (t.studentUserId != null ? String(t.studentUserId) : ''),
    serviceType: t.serviceType || 'General Service',
    ticketNumber,
    remarks: t.remarks || ''
  };
}

function sanitizeSessionUser(user) {
  if (!user) return null;
  const normalized = normalizeUserRecord(user);
  const { password, ...safeUser } = normalized;
  if (user.token) {
    safeUser.token = user.token;
  }
  return safeUser;
}

function loadSessionUser() {
  try {
    const sessionRaw = sessionStorage.getItem(STORAGE_KEYS.SESSION);
    if (sessionRaw) {
      const parsed = sanitizeSessionUser(JSON.parse(sessionRaw));
      if (parsed && parsed.userId) return parsed;
    }
    const localRaw = localStorage.getItem(STORAGE_KEYS.SESSION);
    if (localRaw) {
      const parsed = sanitizeSessionUser(JSON.parse(localRaw));
      if (parsed && parsed.userId) return parsed;
    }
  } catch (e) {
    console.error('Error loading session:', e);
  }
  return null;
}

function saveSessionUser(user, rememberMe) {
  const safeUser = sanitizeSessionUser(user);
  if (!safeUser) {
    clearSessionUser();
    return;
  }
  const serialized = JSON.stringify(safeUser);
  if (rememberMe) {
    localStorage.setItem(STORAGE_KEYS.SESSION, serialized);
    sessionStorage.removeItem(STORAGE_KEYS.SESSION);
  } else {
    sessionStorage.setItem(STORAGE_KEYS.SESSION, serialized);
    localStorage.removeItem(STORAGE_KEYS.SESSION);
  }
}

function clearSessionUser() {
  localStorage.removeItem(STORAGE_KEYS.SESSION);
  sessionStorage.removeItem(STORAGE_KEYS.SESSION);
}

let users = [];
let offices = [];
let tickets = [];
let notifications = [];
let currentUser = loadSessionUser();

// Temporary state for the Join Queue modal
let pendingQueueOfficeId = null;

function getUserFullName(user) {
  if (!user) return '';
  return collapseSpaces(`${user.firstName || ''} ${user.lastName || ''}`) || user.username || '';
}

function getTicketSequence(ticket) {
  if (!ticket || !ticket.ticketNumber) return Number.MAX_SAFE_INTEGER;
  const match = String(ticket.ticketNumber).match(/(\d+)$/);
  if (match) return parseInt(match[1], 10);
  return new Date(ticket.issuedAt || 0).getTime();
}

function getOfficeWaitingTickets(officeId) {
  return tickets
    .filter(t => t.officeId === officeId && t.status === TICKET_STATUS.WAITING)
    .sort((a, b) => {
      const seqDiff = getTicketSequence(a) - getTicketSequence(b);
      return seqDiff !== 0 ? seqDiff : new Date(a.issuedAt) - new Date(b.issuedAt);
    });
}

function getOfficeCalledTicket(officeId) {
  return tickets.find(t => t.officeId === officeId && t.status === TICKET_STATUS.CALLED) || null;
}

function getStudentActiveTicketFromCache(officeId = null) {
  if (!currentUser) return null;
  return tickets.find(t => {
    const isStudent = t.studentUserId === currentUser.userId ||
      t.studentId === currentUser.id ||
      t.studentId === currentUser.universityId;
    const isActive = t.status === TICKET_STATUS.WAITING || t.status === TICKET_STATUS.CALLED;
    return officeId ? isStudent && isActive && Number(t.officeId) === Number(officeId) : isStudent && isActive;
  }) || null;
}

function getStudentQueueMetrics(ticket) {
  if (!ticket) return { peopleAhead: 0, position: 0, estimatedWaitMinutes: 0 };
  if (ticket.status === TICKET_STATUS.CALLED) {
    return { peopleAhead: 0, position: 1, estimatedWaitMinutes: 0 };
  }
  if (ticket.peopleAhead != null && ticket.position != null && ticket.estimatedWaitMinutes != null) {
    return {
      peopleAhead: Number(ticket.peopleAhead),
      position: Number(ticket.position),
      estimatedWaitMinutes: Number(ticket.estimatedWaitMinutes)
    };
  }
  const office = offices.find(o => o.id === ticket.officeId);
  const avgDuration = office ? office.avgDuration : 10;

  const targetSeq = getTicketSequence(ticket);
  const aheadCount = tickets.filter(t =>
    t.officeId === ticket.officeId &&
    (t.status === TICKET_STATUS.WAITING || t.status === TICKET_STATUS.CALLED) &&
    t.id !== ticket.id &&
    getTicketSequence(t) < targetSeq
  ).length;

  return {
    peopleAhead: aheadCount,
    position: aheadCount + 1,
    estimatedWaitMinutes: aheadCount * avgDuration
  };
}

// --------------------------------------------------------------------------
// 6. BACKEND HTTP API LAYER (http://localhost:8080/api)
// --------------------------------------------------------------------------
const SERVICE_UNAVAILABLE_TITLE = 'Queue Service Temporarily Unavailable';
const SERVICE_UNAVAILABLE_MESSAGE = "We're having trouble connecting to the campus queue server right now. Please check your connection and try again in a moment.";

function createConnectionError(diagnosticMessage, status = 0) {
  console.error(`[QueueLess API] ${diagnosticMessage}`);
  const err = new Error(SERVICE_UNAVAILABLE_MESSAGE);
  err.isConnectionError = true;
  err.userTitle = SERVICE_UNAVAILABLE_TITLE;
  err.userMessage = SERVICE_UNAVAILABLE_MESSAGE;
  if (status) err.status = status;
  return err;
}

async function requestJson(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  const targetUrl = `${API_BASE_URL}${path}`;
  let res;
  try {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (currentUser && currentUser.token && !headers.Authorization) {
      headers.Authorization = `Bearer ${currentUser.token}`;
    }
    res = await fetch(targetUrl, {
      ...options,
      headers,
      signal: controller.signal
    });
  } catch (networkErr) {
    if (networkErr && networkErr.name === 'AbortError') {
      throw createConnectionError(
        `Request timed out for ${targetUrl}. Make sure ApiServer is running and responding.`
      );
    }
    throw createConnectionError(
      `Cannot reach QueueLess backend at ${targetUrl}. Make sure ApiServer is running. (${networkErr && networkErr.message ? networkErr.message : 'Network error'})`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw createConnectionError(
        `Gateway/service error (${res.status}) from ${targetUrl}.`,
        res.status
      );
    }
    const err = new Error((data && (data.message || data.error)) || `Request failed (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const serviceTypeMemory = {};

const api = {
  async login({ identifier, password, rememberMe }) {
    const user = await requestJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password })
    });
    const safeUser = sanitizeSessionUser(user);
    currentUser = safeUser;
    saveSessionUser(safeUser, Boolean(rememberMe));
    return safeUser;
  },

  async registerStudent({ universityId, username, firstName, lastName, email, phoneNumber, password }) {
    const created = await requestJson('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ universityId, username, firstName, lastName, email, phoneNumber, password })
    });
    return sanitizeSessionUser(created);
  },

  async logout() {
    if (currentUser && currentUser.token) {
      try {
        await requestJson('/auth/logout', { method: 'POST' });
      } catch {
        // Ignore network errors during logout cleanup
      }
    }
    currentUser = null;
    tickets = [];
    notifications = [];
    clearSessionUser();
  },

  async getOffices() {
    const list = await requestJson('/offices');
    return (list || []).map(normalizeOfficeRecord);
  },

  async getActiveTickets() {
    if (!currentUser || !currentUser.userId) return [];
    const list = await requestJson(`/tickets/active?studentId=${encodeURIComponent(currentUser.userId)}`);
    return (list || []).map(t => {
      const norm = normalizeTicketRecord(t);
      if (serviceTypeMemory[norm.ticketId]) {
        norm.serviceType = serviceTypeMemory[norm.ticketId];
      }
      return norm;
    });
  },

  async getActiveTicket() {
    const list = await api.getActiveTickets();
    return list[0] || null;
  },

  async getStudentHistory() {
    if (!currentUser || !currentUser.userId) return [];
    const list = await requestJson(`/tickets/history?studentId=${encodeURIComponent(currentUser.userId)}`);
    return (list || []).map(t => {
      const norm = normalizeTicketRecord(t);
      if (serviceTypeMemory[norm.ticketId]) {
        norm.serviceType = serviceTypeMemory[norm.ticketId];
      }
      return norm;
    });
  },

  async joinQueue({ officeId, serviceType }) {
    if (!currentUser || currentUser.role !== 'STUDENT') {
      throw new Error('Only signed-in students can join a queue.');
    }
    const created = await requestJson('/queue/join', {
      method: 'POST',
      body: JSON.stringify({
        studentId: currentUser.userId,
        officeId,
        serviceType: serviceType || 'General Service'
      })
    });
    const norm = normalizeTicketRecord(created);
    if (serviceType) {
      serviceTypeMemory[norm.ticketId] = serviceType;
      norm.serviceType = serviceType;
    }
    return norm;
  },

  async getNotifications() {
    if (!currentUser || !currentUser.userId) return [];
    return await requestJson(`/notifications?userId=${encodeURIComponent(currentUser.userId)}`);
  },

  async markAllNotificationsRead() {
    if (!currentUser || !currentUser.userId) return;
    await requestJson('/notifications/mark-read', {
      method: 'POST',
      body: JSON.stringify({ userId: currentUser.userId })
    });
  },

  async getStaffQueue(officeId) {
    const data = await requestJson(`/staff/queue?officeId=${encodeURIComponent(officeId)}`);
    return {
      called: data.called ? normalizeTicketRecord(data.called) : null,
      waiting: (data.waiting || []).map(normalizeTicketRecord),
      history: (data.history || []).map(normalizeTicketRecord)
    };
  },

  async callNext(officeId) {
    if (!currentUser || currentUser.role !== 'STAFF') {
      throw new Error('Unauthorized action.');
    }
    try {
      const data = await requestJson('/queue/call-next', {
        method: 'POST',
        body: JSON.stringify({ staffId: currentUser.userId, officeId })
      });
      if (!data || !data.ticket) {
        const err = new Error((data && data.message) || 'There are no students currently waiting in the queue.');
        err.code = 'QUEUE_EMPTY';
        throw err;
      }
      return normalizeTicketRecord(data.ticket);
    } catch (err) {
      if (err.status === 409) {
        err.code = 'ALREADY_CALLED';
      }
      throw err;
    }
  },

  async completeTicket(officeId) {
    if (!currentUser || currentUser.role !== 'STAFF') {
      throw new Error('Unauthorized action.');
    }
    await requestJson('/tickets/complete', {
      method: 'POST',
      body: JSON.stringify({ staffId: currentUser.userId, officeId })
    });
    return { ok: true };
  },

  async cancelTicket({ ticketId, remarks = '' }) {
    if (!currentUser || !currentUser.userId) throw new Error('Not signed in.');
    await requestJson('/tickets/cancel', {
      method: 'POST',
      body: JSON.stringify({
        ticketId,
        userId: currentUser.userId,
        remarks: remarks || ''
      })
    });
    return { ok: true };
  },

  async getAdminUsers() {
    const list = await requestJson('/admin/users');
    return (list || []).map(normalizeUserRecord);
  },

  async toggleOfficeStatus(officeId) {
    if (!currentUser || currentUser.role !== 'ADMIN') {
      throw new Error('Unauthorized action.');
    }
    return await requestJson('/admin/offices/toggle', {
      method: 'POST',
      body: JSON.stringify({ officeId: Number(officeId) })
    });
  },

  async createOffice({ name, ticketPrefix, desc, hours, avgDuration, status }) {
    if (!currentUser || currentUser.role !== 'ADMIN') {
      throw new Error('Unauthorized action.');
    }
    return await requestJson('/admin/offices', {
      method: 'POST',
      body: JSON.stringify({ name, ticketPrefix, desc, avgDuration, status })
    });
  },

  async deleteOffice(officeId) {
    if (!currentUser || currentUser.role !== 'ADMIN') {
      throw new Error('Unauthorized action.');
    }
    const targetId = Number(officeId);
    // Check for active tickets client-side first for a better error message.
    const activeTickets = tickets.filter(t =>
      Number(t.officeId) === targetId &&
      (t.status === TICKET_STATUS.WAITING || t.status === TICKET_STATUS.CALLED)
    );
    if (activeTickets.length > 0) {
      const office = offices.find(o => Number(o.id) === targetId || Number(o.officeId) === targetId);
      const name = office ? office.name : 'This office';
      const err = new Error(`${name} still has active tickets in its queue and cannot be deleted until all active tickets are completed or cancelled.`);
      err.code = 'HAS_ACTIVE_TICKETS';
      err.activeCount = activeTickets.length;
      throw err;
    }
    return await requestJson('/admin/offices/delete', {
      method: 'POST',
      body: JSON.stringify({ officeId: targetId })
    });
  },

  async toggleUserStatus(userId) {
    if (!currentUser || currentUser.role !== 'ADMIN') {
      throw new Error('Unauthorized action.');
    }
    const targetId = Number(userId);
    if (targetId === Number(currentUser.userId || currentUser.id)) {
      throw new Error('You cannot deactivate your own administrator account while you are signed in.');
    }
    const updated = await requestJson('/admin/users/toggle', {
      method: 'POST',
      body: JSON.stringify({ userId: targetId, requesterId: currentUser.userId })
    });
    return sanitizeSessionUser(updated);
  },

  async updateUser(userId, { firstName, lastName, role }) {
    if (!currentUser || currentUser.role !== 'ADMIN') {
      throw new Error('Unauthorized action.');
    }
    const targetId = Number(userId);
    const res = await requestJson(`/admin/users/${encodeURIComponent(targetId)}`, {
      method: 'PUT',
      body: JSON.stringify({ firstName, lastName, role })
    });
    return {
      success: Boolean(res && res.success),
      message: (res && res.message) || 'User updated successfully.',
      user: res && res.user ? sanitizeSessionUser(res.user) : null
    };
  },

  async createUser({ universityId, username, firstName, lastName, email, phoneNumber, password, role, assignedOffice }) {
    if (!currentUser || currentUser.role !== 'ADMIN') {
      throw new Error('Unauthorized action.');
    }
    const created = await requestJson('/admin/users', {
      method: 'POST',
      body: JSON.stringify({ universityId, username, firstName, lastName, email, phoneNumber, password, role, assignedOffice: String(assignedOffice || '') })
    });
    return sanitizeSessionUser(created);
  },

  async getAllTransactions() {
    const list = await requestJson('/admin/transactions');
    return (list || []).map(normalizeTicketRecord);
  }
};

// --------------------------------------------------------------------------
// 7. ACTION LOCK HELPER & ROLE ACCESS GUARD
// --------------------------------------------------------------------------
async function withButtonLock(buttons, fn, loadingText = null) {
  const list = (Array.isArray(buttons) ? buttons : [buttons]).filter(Boolean);
  if (list.some(b => b.disabled)) return;
  const originalLabels = list.map(b => b.textContent);
  list.forEach(b => {
    b.disabled = true;
    if (loadingText) b.textContent = loadingText;
  });
  try {
    return await fn();
  } finally {
    list.forEach((b, idx) => {
      b.disabled = false;
      if (loadingText) b.textContent = originalLabels[idx];
    });
  }
}

function guardRoleAccess(requiredRole) {
  if (!currentUser) {
    showScreen('screen-login');
    return false;
  }
  if (currentUser.role.toLowerCase() !== String(requiredRole || '').toLowerCase()) {
    qlPopup.toast('warning', 'Access restricted to your signed-in role.');
    routeUserToDashboard(currentUser);
    return false;
  }
  return true;
}

// --------------------------------------------------------------------------
// 8. SCREEN, AUTH TAB & SECTION NAVIGATION
// --------------------------------------------------------------------------
function showScreen(screenId) {
  const screens = ['screen-login', 'screen-student', 'screen-staff', 'screen-admin'];
  screens.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === screenId) {
      el.classList.remove('screen--hidden');
      el.classList.add('screen--active');
    } else {
      el.classList.remove('screen--active');
      el.classList.add('screen--hidden');
    }
  });

  document.querySelectorAll('.sidebar').forEach(s => s.classList.remove('sidebar--open'));
  setSidebarOverlay(false);
  closeJoinQueueModal(true);
  closeEditUserModal(true);
}

function resetPasswordFieldVisibility(inputId, toggleBtnId) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(toggleBtnId);
  if (input) input.type = 'password';
  if (btn) {
    btn.textContent = 'Show';
    btn.setAttribute('aria-label', 'Show password');
  }
}

function updateSignupPasswordRules() {
  const pwInput = document.getElementById('signup-password');
  const confirmInput = document.getElementById('signup-confirm-password');
  const lenRule = document.getElementById('rule-pw-length');
  const matchRule = document.getElementById('rule-pw-match');
  if (!pwInput || !confirmInput || !lenRule || !matchRule) return;

  const pw = pwInput.value;
  const confirm = confirmInput.value;

  lenRule.classList.remove('password-rule--valid', 'password-rule--invalid');
  matchRule.classList.remove('password-rule--valid', 'password-rule--invalid');

  if (pw.length > 0) {
    const lenValid = pw.length >= 8 && pw.length <= 72;
    lenRule.classList.add(lenValid ? 'password-rule--valid' : 'password-rule--invalid');
  }

  if (confirm.length > 0) {
    const matchValid = pw === confirm;
    matchRule.classList.add(matchValid ? 'password-rule--valid' : 'password-rule--invalid');
  }
}

function switchAuthTab(mode) {
  const signinTab = document.getElementById('tab-signin');
  const signupTab = document.getElementById('tab-signup');
  const signinPanel = document.getElementById('panel-signin');
  const signupPanel = document.getElementById('panel-signup');

  const isSignup = mode === 'signup';
  if (signinTab) {
    signinTab.classList.toggle('auth-tab--active', !isSignup);
    signinTab.setAttribute('aria-selected', String(!isSignup));
  }
  if (signupTab) {
    signupTab.classList.toggle('auth-tab--active', isSignup);
    signupTab.setAttribute('aria-selected', String(isSignup));
  }
  if (signinPanel) signinPanel.hidden = isSignup;
  if (signupPanel) signupPanel.hidden = !isSignup;

  const loginPw = document.getElementById('login-password');
  const signupPw = document.getElementById('signup-password');
  const signupConfirmPw = document.getElementById('signup-confirm-password');
  if (loginPw) loginPw.value = '';
  if (signupPw) signupPw.value = '';
  if (signupConfirmPw) signupConfirmPw.value = '';

  resetPasswordFieldVisibility('login-password', 'toggle-password');
  resetPasswordFieldVisibility('signup-password', 'toggle-signup-password');
  resetPasswordFieldVisibility('signup-confirm-password', 'toggle-signup-confirm-password');
  updateSignupPasswordRules();

  hideAuthError('login-error');
  hideAuthError('signup-error');
}

function setSidebarOverlay(show) {
  const overlay = document.getElementById('sidebar-overlay');
  if (!overlay) return;
  if (show) {
    overlay.hidden = false;
    overlay.offsetHeight; // eslint-disable-line no-unused-expressions
    overlay.classList.add('overlay--active');
  } else {
    overlay.classList.remove('overlay--active');
    overlay.hidden = true;
  }
}

function navigateToSection(role, targetSectionId) {
  if (!guardRoleAccess(role)) return;

  const mainId = `${role}-main`;
  const mainEl = document.getElementById(mainId);
  if (!mainEl) return;

  const targetSec = document.getElementById(targetSectionId);
  if (!targetSec || !mainEl.contains(targetSec)) return;

  const sections = mainEl.querySelectorAll('.dashboard-section');
  sections.forEach(sec => {
    if (sec.id === targetSectionId) {
      sec.classList.remove('section--hidden');
      sec.classList.add('section--active');
    } else {
      sec.classList.remove('section--active');
      sec.classList.add('section--hidden');
    }
  });

  let selectedTitle = 'Dashboard';
  const sidebarNav = document.getElementById(`sidebar-${role}`);
  if (sidebarNav) {
    const buttons = sidebarNav.querySelectorAll('.sidebar-nav-btn');
    buttons.forEach(btn => {
      if (btn.dataset.target === targetSectionId) {
        btn.classList.add('sidebar-nav-btn--active');
        btn.setAttribute('aria-current', 'page');
        const rawText = Array.from(btn.childNodes)
          .filter(n => n.nodeType === Node.TEXT_NODE)
          .map(n => n.textContent.trim())
          .filter(t => t.length > 0)
          .join(' ');
        if (rawText) selectedTitle = rawText;
      } else {
        btn.classList.remove('sidebar-nav-btn--active');
        btn.removeAttribute('aria-current');
      }
    });
  }

  const titleEl = document.getElementById(`${role}-section-title`);
  if (titleEl) titleEl.textContent = selectedTitle;

  if (sidebarNav) sidebarNav.classList.remove('sidebar--open');
  setSidebarOverlay(false);

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// --------------------------------------------------------------------------
// 9. AUTHENTICATION & SESSION HANDLERS
// --------------------------------------------------------------------------
function showAuthError(elId, errorOrMsg, onRetry = null) {
  const errorEl = document.getElementById(elId);
  if (!errorEl) return;

  const isConnection = Boolean(errorOrMsg && typeof errorOrMsg === 'object' && errorOrMsg.isConnectionError);
  errorEl.classList.toggle('login-error--connection', isConnection);

  if (isConnection) {
    const title = errorOrMsg.userTitle || SERVICE_UNAVAILABLE_TITLE;
    const message = errorOrMsg.userMessage || SERVICE_UNAVAILABLE_MESSAGE;
    errorEl.innerHTML = `
      <svg class="login-error-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <line x1="2" y1="2" x2="22" y2="22"></line>
        <path d="M8.5 16.5a5 5 0 0 1 7 0"></path>
        <path d="M2 8.82a15 15 0 0 1 4.17-2.65"></path>
        <path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"></path>
        <path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"></path>
        <path d="M5 13a10 10 0 0 1 5.24-2.76"></path>
        <line x1="12" y1="20" x2="12.01" y2="20"></line>
      </svg>
      <div class="login-error-content">
        <div class="login-error-title">${escapeHtml(title)}</div>
        <div class="login-error-message">${escapeHtml(message)}</div>
      </div>
      ${typeof onRetry === 'function' ? '<button type="button" class="login-error-retry">Retry</button>' : ''}
    `;

    const retryBtn = errorEl.querySelector('.login-error-retry');
    if (retryBtn && typeof onRetry === 'function') {
      retryBtn.addEventListener('click', () => {
        retryBtn.disabled = true;
        onRetry();
      });
    }
  } else {
    const text = typeof errorOrMsg === 'string'
      ? errorOrMsg
      : (errorOrMsg && errorOrMsg.message) || 'An error occurred.';
    errorEl.textContent = text;
  }

  // Re-trigger entrance animation cleanly when shown again
  errorEl.hidden = true;
  void errorEl.offsetWidth;
  errorEl.hidden = false;
}

function hideAuthError(elId) {
  const errorEl = document.getElementById(elId);
  if (!errorEl) return;
  errorEl.classList.remove('login-error--connection');
  errorEl.textContent = '';
  errorEl.hidden = true;
}

async function handleLogin(e) {
  e.preventDefault();
  const loginBtn = document.getElementById('btn-login');
  const usernameInput = document.getElementById('login-username');
  const passwordInput = document.getElementById('login-password');
  const rememberInput = document.getElementById('remember-me');

  const identifier = usernameInput.value.trim();
  const password = passwordInput.value;
  const rememberMe = rememberInput ? rememberInput.checked : false;

  if (!identifier || !password.trim()) {
    showAuthError('login-error', 'Please enter both your University ID / Username and password.');
    return;
  }

  await withButtonLock(loginBtn, async () => {
    try {
      const user = await api.login({ identifier, password, rememberMe });
      hideAuthError('login-error');
      document.getElementById('login-form').reset();
      routeUserToDashboard(user);
    } catch (err) {
      if (err && err.isConnectionError) {
        showAuthError('login-error', err, () => handleLogin({ preventDefault() {} }));
      } else {
        showAuthError('login-error', (err && err.message) || 'Invalid University ID / Username or Password.');
      }
    }
  }, 'Signing in...');
}

async function handleSignup(e) {
  e.preventDefault();
  const signupBtn = document.getElementById('btn-signup');

  const universityIdCheck = validateUniversityId(document.getElementById('signup-university-id').value);
  if (!universityIdCheck.ok) {
    showAuthError('signup-error', universityIdCheck.error);
    return;
  }

  const usernameCheck = validateUsername(document.getElementById('signup-username').value, { allowStaffPrefixes: false });
  if (!usernameCheck.ok) {
    showAuthError('signup-error', usernameCheck.error);
    return;
  }

  const firstNameCheck = validatePersonName(document.getElementById('signup-first-name').value, 'First Name');
  if (!firstNameCheck.ok) {
    showAuthError('signup-error', firstNameCheck.error);
    return;
  }

  const lastNameCheck = validatePersonName(document.getElementById('signup-last-name').value, 'Last Name');
  if (!lastNameCheck.ok) {
    showAuthError('signup-error', lastNameCheck.error);
    return;
  }

  const emailCheck = validateEmail(document.getElementById('signup-email').value);
  if (!emailCheck.ok) {
    showAuthError('signup-error', emailCheck.error);
    return;
  }

  const phoneCheck = validatePhoneNumber(document.getElementById('signup-phone').value);
  if (!phoneCheck.ok) {
    showAuthError('signup-error', phoneCheck.error);
    return;
  }

  const passwordVal = document.getElementById('signup-password').value;
  const confirmVal = document.getElementById('signup-confirm-password').value;
  const passwordCheck = validatePassword(passwordVal, 'Password');
  if (!passwordCheck.ok) {
    showAuthError('signup-error', passwordCheck.error);
    return;
  }
  if (passwordVal !== confirmVal) {
    showAuthError('signup-error', 'Password and Confirm Password do not match.');
    return;
  }

  await withButtonLock(signupBtn, async () => {
    try {
      const created = await api.registerStudent({
        universityId: universityIdCheck.value,
        username: usernameCheck.value,
        firstName: firstNameCheck.value,
        lastName: lastNameCheck.value,
        email: emailCheck.value,
        phoneNumber: phoneCheck.value,
        password: passwordCheck.value
      });

      hideAuthError('signup-error');
      document.getElementById('signup-form').reset();
      updateSignupPasswordRules();
      switchAuthTab('signin');
      const loginUserInput = document.getElementById('login-username');
      if (loginUserInput) loginUserInput.value = created.username;

      qlPopup.alert('success', 'Student Account Created',
        `Welcome to QueueLess, ${getUserFullName(created)}! You can now sign in with your Student ID or username.`,
        [
          { label: 'Student ID', value: created.universityId },
          { label: 'Username',   value: created.username },
          { label: 'Email',      value: created.email }
        ]);
    } catch (err) {
      if (err && err.isConnectionError) {
        showAuthError('signup-error', err, () => handleSignup({ preventDefault() {} }));
      } else {
        showAuthError('signup-error', (err && err.message) || 'Unable to create student account.');
      }
    }
  }, 'Creating account...');
}

function handleLogout() {
  const userName = getUserFullName(currentUser) || 'your account';
  const userRole = currentUser ? currentUser.role : '';
  qlPopup.confirm({
    type: 'confirm',
    title: 'Sign Out of QueueLess?',
    message: 'Are you sure you want to end your current session and return to the login screen?',
    details: currentUser ? [
      { label: 'Signed In As', value: userName },
      { label: 'Role',         value: userRole }
    ] : null,
    confirmLabel: 'Yes, Sign Out',
    cancelLabel: 'Stay Signed In',
    onConfirm: async () => {
      await api.logout();
      const loginForm = document.getElementById('login-form');
      const signupForm = document.getElementById('signup-form');
      if (loginForm) loginForm.reset();
      if (signupForm) signupForm.reset();
      showScreen('screen-login');
      switchAuthTab('signin');
      qlPopup.toast('info', 'You have signed out of QueueLess.');
    }
  });
}

function routeUserToDashboard(user) {
  if (!user) {
    showScreen('screen-login');
    return;
  }

  if (user.role === 'STUDENT') {
    setupStudentDashboard(user);
    showScreen('screen-student');
    navigateToSection('student', 'section-student-home');
  } else if (user.role === 'STAFF') {
    setupStaffDashboard(user);
    showScreen('screen-staff');
    navigateToSection('staff', 'section-staff-home');
  } else if (user.role === 'ADMIN') {
    setupAdminDashboard(user);
    showScreen('screen-admin');
    navigateToSection('admin', 'section-admin-home');
  } else {
    showScreen('screen-login');
  }
}

// --------------------------------------------------------------------------
// 10. STUDENT DASHBOARD LOGIC
// --------------------------------------------------------------------------
function setupStudentDashboard(user) {
  const fullName = getUserFullName(user);
  const nameEl = document.getElementById('student-display-name');
  const welcomeEl = document.getElementById('student-welcome-name');
  const headerIdEl = document.getElementById('header-student-id');

  if (nameEl) nameEl.textContent = fullName;
  if (welcomeEl) welcomeEl.textContent = fullName;
  if (headerIdEl) headerIdEl.textContent = `ID: ${user.universityId || user.id}`;

  const profId = document.getElementById('profile-student-id');
  const profUsername = document.getElementById('profile-username');
  const profName = document.getElementById('profile-full-name');
  const profEmail = document.getElementById('profile-email');
  const profPhone = document.getElementById('profile-phone');

  if (profId) profId.textContent = user.universityId || user.id;
  if (profUsername) profUsername.textContent = user.username || '—';
  if (profName) profName.textContent = fullName;
  if (profEmail) profEmail.textContent = user.email;
  if (profPhone) profPhone.textContent = user.phoneNumber || '—';

  refreshStudentData();
}

async function refreshStudentData() {
  if (!currentUser || currentUser.role !== 'STUDENT') return;
  try {
    const [freshOffices, activeList, historyList, notifList] = await Promise.all([
      api.getOffices(),
      api.getActiveTickets(),
      api.getStudentHistory(),
      api.getNotifications()
    ]);
    offices = freshOffices;
    tickets = [...activeList, ...historyList];
    notifications = notifList;
    renderStudentViews();
  } catch (err) {
    qlPopup.toast('error', err.message || 'Failed to load data from server.');
  }
}

function renderStudentViews() {
  if (!currentUser || currentUser.role !== 'STUDENT') return;

  renderStudentOverviewStats();
  renderStudentHomeTicketCard();
  renderStudentOffices();
  renderStudentActiveTicket();
  renderStudentHistory();
  renderStudentNotifications();
}

function renderStudentOverviewStats() {
  const activeOffices = offices.filter(o => o.status === OFFICE_STATUS.ACTIVE).length;
  const activeTicket = getStudentActiveTicketFromCache();
  const completedCount = tickets.filter(t =>
    (t.studentUserId === currentUser.userId || t.studentId === currentUser.id || t.studentId === currentUser.universityId) &&
    t.status === TICKET_STATUS.COMPLETED
  ).length;

  const statOffices = document.getElementById('student-stat-offices');
  const statActive = document.getElementById('student-stat-active');
  const statCompleted = document.getElementById('student-stat-completed');

  if (statOffices) statOffices.textContent = activeOffices;
  if (statActive) statActive.textContent = activeTicket ? 1 : 0;
  if (statCompleted) statCompleted.textContent = completedCount;
}

function renderStudentHomeTicketCard() {
  const noTicketBox = document.getElementById('student-home-no-ticket');
  const ticketCard = document.getElementById('student-home-ticket-card');
  const activeTicket = getStudentActiveTicketFromCache();

  if (!activeTicket) {
    if (noTicketBox) noTicketBox.hidden = false;
    if (ticketCard) ticketCard.hidden = true;
    return;
  }

  if (noTicketBox) noTicketBox.hidden = true;
  if (ticketCard) ticketCard.hidden = false;

  const numEl = document.getElementById('home-ticket-number');
  const offEl = document.getElementById('home-ticket-office');
  const statusEl = document.getElementById('home-ticket-status');
  const posEl = document.getElementById('home-ticket-position');
  const waitEl = document.getElementById('home-ticket-wait');

  if (numEl) numEl.textContent = activeTicket.ticketNumber;
  if (offEl) offEl.textContent = activeTicket.officeName;

  if (statusEl) {
    statusEl.textContent = activeTicket.status;
    statusEl.className = `ticket-status ticket-status--${activeTicket.status.toLowerCase()}`;
  }

  const metrics = getStudentQueueMetrics(activeTicket);
  if (posEl) posEl.textContent = activeTicket.status === TICKET_STATUS.CALLED ? 'Serving Now' : metrics.position;
  if (waitEl) waitEl.textContent = activeTicket.status === TICKET_STATUS.CALLED ? 'Proceed to Counter' : `~${metrics.estimatedWaitMinutes} min`;
}

function formatOfficeStatusLabel(status) {
  if (status === OFFICE_STATUS.ACTIVE) return 'Active';
  if (status === OFFICE_STATUS.UNAVAILABLE) return 'Unavailable';
  return 'Closed';
}

function renderStudentOffices() {
  const grid = document.getElementById('student-office-grid');
  if (!grid) return;

  grid.innerHTML = offices.map(office => {
    const waitingCount = office.waitingCount != null
      ? office.waitingCount
      : getOfficeWaitingTickets(office.id).length;
    const isActive = office.status === OFFICE_STATUS.ACTIVE;
    const activeForOffice = getStudentActiveTicketFromCache(office.id);
    const statusLabel = formatOfficeStatusLabel(office.status);

    return `
      <article class="office-card" role="listitem" data-office-id="${escapeHtml(office.id)}">
        <div class="office-card-icon" aria-hidden="true">&#127970;</div>
        <div class="office-card-body">
          <h4 class="office-card-name">${escapeHtml(office.name)}</h4>
          <p class="office-card-desc">${escapeHtml(office.desc)}</p>
          <dl class="office-card-meta">
            <dt>Hours</dt>
            <dd>${escapeHtml(office.hours)}</dd>
            <dt>Status</dt>
            <dd>
              <span class="office-status office-status--${escapeHtml(office.status.toLowerCase())}">
                ${escapeHtml(statusLabel)}
              </span>
            </dd>
            <dt>Waiting</dt>
            <dd id="waiting-${escapeHtml(office.id)}">${waitingCount} student${waitingCount === 1 ? '' : 's'}</dd>
          </dl>
        </div>
        <button
          type="button"
          class="btn-join-queue-card btn-primary"
          data-office-id="${escapeHtml(office.id)}"
          data-office-name="${escapeHtml(office.name)}"
          ${!isActive || activeForOffice ? 'disabled' : ''}
          aria-label="Join queue for ${escapeHtml(office.name)}"
        >
          ${!isActive ? escapeHtml(statusLabel) : activeForOffice ? 'Already in Queue' : 'Join Queue'}
        </button>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('.btn-join-queue-card').forEach(btn => {
    btn.addEventListener('click', () => {
      openJoinQueueModal(btn.dataset.officeId, btn.dataset.officeName);
    });
  });
}

let joinModalFocusBefore = null;
let joinModalCloseTimer = null;

function openJoinQueueModal(officeId, officeName) {
  const office = offices.find(o => o.id != null && String(o.id) === String(officeId));
  if (!office || office.status !== OFFICE_STATUS.ACTIVE) {
    const statusText = office ? formatOfficeStatusLabel(office.status).toLowerCase() : 'closed';
    qlPopup.alert('warning', 'Office Not Accepting Queues',
      `${office ? office.name : officeName} is currently ${statusText} and not accepting queue requests at this time.`);
    return;
  }

  if (getStudentActiveTicketFromCache(office.id)) {
    qlPopup.alert('warning', 'Already in Queue',
      `You already have an active ticket for ${office.name}. You cannot join the same office queue while your ticket is still active.`);
    return;
  }

  pendingQueueOfficeId = office.id;
  const modal = document.getElementById('join-queue-modal');
  const nameEl = document.getElementById('modal-office-name');
  const hoursEl = document.getElementById('modal-office-hours');
  const waitingEl = document.getElementById('modal-office-waiting');
  const avgEl = document.getElementById('modal-office-avg');
  const ack = document.getElementById('modal-acknowledge');
  const ackWarnEl = document.getElementById('modal-ack-warning');
  const svcWarnEl = document.getElementById('modal-service-warning');
  const serviceInput = document.getElementById('modal-service-type');

  if (joinModalCloseTimer) {
    clearTimeout(joinModalCloseTimer);
    joinModalCloseTimer = null;
    if (modal) modal.classList.remove('modal-overlay--closing');
  }

  const waitingCount = office.waitingCount != null
    ? office.waitingCount
    : getOfficeWaitingTickets(office.id).length;

  if (nameEl) nameEl.textContent = office.name || officeName;
  if (hoursEl) hoursEl.textContent = office.hours || '8:00 AM – 5:00 PM';
  if (waitingEl) waitingEl.textContent = `${waitingCount} student${waitingCount === 1 ? '' : 's'}`;
  if (avgEl) avgEl.textContent = `~${office.avgDuration || 10} min / ticket`;
  if (ack) ack.checked = false;
  if (ackWarnEl) { ackWarnEl.textContent = ''; ackWarnEl.hidden = true; }
  if (svcWarnEl) { svcWarnEl.textContent = ''; svcWarnEl.hidden = true; }
  if (serviceInput) serviceInput.value = '';

  if (modal) {
    joinModalFocusBefore = document.activeElement;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    qlPopup._syncScrollLock();
    requestAnimationFrame(() => {
      if (serviceInput) serviceInput.focus();
    });
  }
}

function closeJoinQueueModal(immediate = false) {
  pendingQueueOfficeId = null;
  const modal = document.getElementById('join-queue-modal');
  if (!modal || modal.hidden || joinModalCloseTimer) return;

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = () => {
    joinModalCloseTimer = null;
    modal.classList.remove('modal-overlay--closing');
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    qlPopup._syncScrollLock();
    if (joinModalFocusBefore && typeof joinModalFocusBefore.focus === 'function') {
      joinModalFocusBefore.focus();
    }
    joinModalFocusBefore = null;
  };

  if (immediate || reduced) {
    finish();
  } else {
    modal.classList.add('modal-overlay--closing');
    joinModalCloseTimer = setTimeout(finish, 160);
  }
}

async function handleConfirmJoinQueue() {
  if (!pendingQueueOfficeId || !guardRoleAccess('student')) return;

  const confirmBtn = document.getElementById('btn-confirm-join');
  const office = offices.find(o => o.id != null && String(o.id) === String(pendingQueueOfficeId));
  if (!office || office.status !== OFFICE_STATUS.ACTIVE) {
    closeJoinQueueModal(true);
    qlPopup.alert('warning', 'Office Not Accepting Queues',
      `${office ? office.name : 'This office'} is currently closed or unavailable and not accepting queue requests.`);
    return;
  }

  if (getStudentActiveTicketFromCache(office.id)) {
    closeJoinQueueModal(true);
    qlPopup.alert('warning', 'Already in Queue',
      `You already have an active ticket for ${office.name}. You cannot join the same office queue while your ticket is still active.`);
    return;
  }

  const serviceTypeInput = document.getElementById('modal-service-type');
  const svcWarnEl = document.getElementById('modal-service-warning');
  const serviceCheck = validateServicePurpose(serviceTypeInput ? serviceTypeInput.value : '');
  if (!serviceCheck.ok) {
    if (svcWarnEl) {
      svcWarnEl.textContent = serviceCheck.error;
      svcWarnEl.hidden = false;
    }
    if (serviceTypeInput) serviceTypeInput.focus();
    return;
  }
  if (svcWarnEl) {
    svcWarnEl.textContent = '';
    svcWarnEl.hidden = true;
  }

  const ack = document.getElementById('modal-acknowledge');
  const ackWarnEl = document.getElementById('modal-ack-warning');
  if (ack && !ack.checked) {
    if (ackWarnEl) {
      ackWarnEl.textContent = 'Warning: Please confirm that you understand the estimated waiting time is approximate before joining.';
      ackWarnEl.hidden = false;
    }
    ack.focus();
    return;
  }
  if (ackWarnEl) {
    ackWarnEl.textContent = '';
    ackWarnEl.hidden = true;
  }

  await withButtonLock(confirmBtn, async () => {
    try {
      const newTicket = await api.joinQueue({
        officeId: office.id,
        serviceType: serviceCheck.value
      });
      closeJoinQueueModal();
      await refreshStudentData();
      navigateToSection('student', 'section-student-active-ticket');
      qlPopup.toast('success', `Ticket ${newTicket.ticketNumber} issued for ${office.name}.`);
    } catch (err) {
      closeJoinQueueModal(true);
      qlPopup.alert('warning', 'Unable to Join Queue', err.message || 'Could not join the queue.');
    }
  });
}

function renderStudentActiveTicket() {
  const emptyBox = document.getElementById('active-ticket-empty');
  const cardBox = document.getElementById('active-ticket-card');
  const active = getStudentActiveTicketFromCache();

  if (!active) {
    if (emptyBox) emptyBox.hidden = false;
    if (cardBox) cardBox.hidden = true;
    return;
  }

  if (emptyBox) emptyBox.hidden = true;
  if (cardBox) cardBox.hidden = false;

  const numEl = document.getElementById('active-ticket-number');
  const statusEl = document.getElementById('active-ticket-status');
  const officeEl = document.getElementById('active-ticket-office');
  const serviceEl = document.getElementById('active-ticket-service');
  const issuedEl = document.getElementById('active-ticket-issued');
  const posEl = document.getElementById('active-ticket-position');
  const aheadEl = document.getElementById('active-ticket-ahead');
  const waitEl = document.getElementById('active-ticket-wait');
  const servingEl = document.getElementById('active-ticket-serving');

  if (numEl) numEl.textContent = active.ticketNumber;
  if (statusEl) {
    statusEl.textContent = active.status;
    statusEl.className = `ticket-status ticket-status--${active.status.toLowerCase()}`;
  }
  if (officeEl) officeEl.textContent = active.officeName;
  if (serviceEl) serviceEl.textContent = active.serviceType;
  if (issuedEl) {
    issuedEl.textContent = formatDateTime(active.issuedAt);
    issuedEl.setAttribute('datetime', active.issuedAt);
  }

  const metrics = getStudentQueueMetrics(active);
  const currentlyCalled = getOfficeCalledTicket(active.officeId);
  const nowServingText = active.nowServing || (currentlyCalled ? currentlyCalled.ticketNumber : 'None');

  if (posEl) posEl.textContent = active.status === TICKET_STATUS.CALLED ? 'Your turn!' : `Position ${metrics.position} in queue`;
  if (aheadEl) aheadEl.textContent = `${metrics.peopleAhead} student${metrics.peopleAhead === 1 ? '' : 's'} ahead`;
  if (waitEl) waitEl.textContent = active.status === TICKET_STATUS.CALLED ? 'Proceed to Counter immediately' : `Approximately ${metrics.estimatedWaitMinutes} minutes`;
  if (servingEl) servingEl.textContent = nowServingText;

  const cancelBtn = document.getElementById('btn-cancel-active-ticket');
  if (cancelBtn) {
    const canCancel = active.status === TICKET_STATUS.WAITING || active.status === TICKET_STATUS.CALLED;
    cancelBtn.disabled = !canCancel;
    cancelBtn.onclick = () => handleStudentCancelTicket(active.id);
  }
}

function handleStudentCancelTicket(ticketId) {
  if (!guardRoleAccess('student')) return;
  const ticket = tickets.find(t => t.id === ticketId);
  if (!ticket || (ticket.status !== TICKET_STATUS.WAITING && ticket.status !== TICKET_STATUS.CALLED)) return;

  const cancelBtn = document.getElementById('btn-cancel-active-ticket');

  qlPopup.confirm({
    type:    'destructive',
    title:   'Cancel Your Queue Ticket?',
    message: 'Are you sure you want to cancel this ticket? Cancelling it will remove your current position in the queue. If you still need this service, you will have to join the queue again.',
    details: [
      { label: 'Ticket No.',   value: ticket.ticketNumber },
      { label: 'Office',       value: ticket.officeName },
      { label: 'Service Type', value: ticket.serviceType },
      { label: 'Status',       value: ticket.status },
      { label: 'Issued',       value: formatDateTime(ticket.issuedAt) }
    ],
    input: {
      label: 'Cancellation Remarks (Optional)',
      placeholder: 'e.g., Schedule conflict or issue resolved',
      maxLength: 200,
      validate: validateCancellationRemarks
    },
    confirmLabel: 'Yes, Cancel Ticket',
    cancelLabel:  'Keep My Ticket',
    onConfirm: async (remarks) => {
      await withButtonLock(cancelBtn, async () => {
        await api.cancelTicket({ ticketId: ticket.id, remarks });
        await refreshStudentData();
        qlPopup.toast('info', `Ticket ${ticket.ticketNumber} has been cancelled.`);
      });
    }
  });
}

function renderStudentHistory() {
  const tbody = document.getElementById('student-history-tbody');
  const emptyEl = document.getElementById('student-history-empty');
  const tableContainer = document.getElementById('student-history-table-container');
  if (!tbody) return;

  const history = tickets
    .filter(t =>
      (t.studentUserId === currentUser.userId || t.studentId === currentUser.id || t.studentId === currentUser.universityId) &&
      (t.status === TICKET_STATUS.COMPLETED || t.status === TICKET_STATUS.CANCELLED)
    )
    .sort((a, b) => new Date(b.issuedAt) - new Date(a.issuedAt));

  if (history.length === 0) {
    tbody.innerHTML = '';
    if (tableContainer) tableContainer.hidden = true;
    if (emptyEl) emptyEl.hidden = false;
    return;
  }

  if (tableContainer) tableContainer.hidden = false;
  if (emptyEl) emptyEl.hidden = true;

  tbody.innerHTML = history.map(t => `
    <tr>
      <td><strong>${escapeHtml(t.ticketNumber)}</strong></td>
      <td>${escapeHtml(t.officeName)}</td>
      <td><time datetime="${escapeHtml(t.issuedAt)}">${escapeHtml(formatDate(t.issuedAt))}</time></td>
      <td><time datetime="${escapeHtml(t.completedAt || t.issuedAt)}">${escapeHtml(formatDate(t.completedAt || t.issuedAt))}</time></td>
      <td><span class="ticket-status ticket-status--${escapeHtml(t.status.toLowerCase())}">${escapeHtml(t.status)}</span></td>
    </tr>
  `).join('');
}

function renderStudentNotifications() {
  const list = document.getElementById('student-notification-list');
  const badge = document.getElementById('student-notif-badge');
  if (!list) return;

  const userNotifs = notifications
    .filter(n => n.userId === currentUser.userId || n.userId === currentUser.id || n.userId === currentUser.universityId)
    .sort((a, b) => new Date(b.time) - new Date(a.time));

  const unreadCount = userNotifs.filter(n => !n.read).length;
  if (badge) {
    badge.textContent = unreadCount;
    badge.style.display = unreadCount > 0 ? 'inline-block' : 'none';
    badge.setAttribute('aria-label', `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`);
  }

  if (userNotifs.length === 0) {
    list.innerHTML = '<li class="empty-state"><p>No notifications yet.</p></li>';
    return;
  }

  list.innerHTML = userNotifs.map(n => `
    <li class="notification-item ${n.read ? 'notification-item--read' : 'notification-item--unread'} notification-item--${escapeHtml(n.type)}">
      <article>
        <div class="notification-item-header">
          <h4 class="notification-title">${escapeHtml(n.title)}</h4>
          ${!n.read ? '<span class="unread-dot" aria-label="Unread"></span>' : ''}
        </div>
        <p class="notification-body">${escapeHtml(n.body)}</p>
        <time class="notification-time" datetime="${escapeHtml(n.time)}">${escapeHtml(formatDateTime(n.time))}</time>
      </article>
    </li>
  `).join('');
}

async function handleMarkAllNotificationsRead() {
  if (!guardRoleAccess('student')) return;
  await api.markAllNotificationsRead();
  await refreshStudentData();
}

// --------------------------------------------------------------------------
// 11. STAFF DASHBOARD LOGIC (STRICT FIFO)
// --------------------------------------------------------------------------
function setupStaffDashboard(user) {
  const fullName = getUserFullName(user);
  const nameEl = document.getElementById('staff-display-name');
  const welcomeName = document.getElementById('staff-welcome-name');

  if (nameEl) nameEl.textContent = fullName;
  if (welcomeName) welcomeName.textContent = fullName;

  refreshStaffData();
}

async function refreshStaffData() {
  if (!currentUser || currentUser.role !== 'STAFF') return;
  try {
    const freshOffices = await api.getOffices();
    offices = freshOffices;
    const currentOffice = offices.find(o => Number(o.id) === Number(currentUser.assignedOffice)) || offices[0];
    if (!currentOffice) return;

    const welcomeOffice = document.getElementById('staff-welcome-office');
    const headerOffice = document.getElementById('staff-header-office');
    if (welcomeOffice) welcomeOffice.textContent = currentOffice.name;
    if (headerOffice) headerOffice.textContent = currentOffice.name;

    const q = await api.getStaffQueue(currentOffice.id);
    const list = [];
    if (q.called) list.push(q.called);
    list.push(...q.waiting, ...q.history);
    tickets = list;

    renderStaffViews(currentOffice);
  } catch (err) {
    qlPopup.toast('error', err.message || 'Failed to load staff queue.');
  }
}

function renderStaffViews(office) {
  if (!currentUser || currentUser.role !== 'STAFF') return;
  const currentOffice = office || offices.find(o => o.id != null && String(o.id) === String(currentUser.assignedOffice)) || offices[0];
  if (!currentOffice) return;

  const waitingTickets = getOfficeWaitingTickets(currentOffice.id);
  const calledTicket = getOfficeCalledTicket(currentOffice.id);
  const completedToday = tickets.filter(t => t.officeId === currentOffice.id && t.status === TICKET_STATUS.COMPLETED).length;

  const statWaiting = document.getElementById('staff-stat-waiting');
  const statServing = document.getElementById('staff-stat-serving');
  const statCompleted = document.getElementById('staff-stat-completed');

  if (statWaiting) statWaiting.textContent = waitingTickets.length;
  if (statServing) statServing.textContent = calledTicket ? calledTicket.ticketNumber : 'None';
  if (statCompleted) statCompleted.textContent = completedToday;

  // Update table captions cleanly for assigned office
  const queueCaption = document.querySelector('#staff-queue-table caption');
  if (queueCaption) queueCaption.textContent = `Current Queue — ${currentOffice.name}`;
  const histCaption = document.querySelector('#staff-history-table caption');
  if (histCaption) histCaption.textContent = `Queue History — ${currentOffice.name}`;

  // Manage Queue Table (Strict FIFO: no per-row Call button on WAITING rows)
  const queueTbody = document.getElementById('staff-queue-tbody');
  if (queueTbody) {
    const queueList = [];
    if (calledTicket) queueList.push(calledTicket);
    queueList.push(...waitingTickets);

    if (queueList.length === 0) {
      queueTbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#647587;">No active tickets in this queue.</td></tr>';
    } else {
      queueTbody.innerHTML = queueList.map(t => {
        const isCalled = t.status === TICKET_STATUS.CALLED;
        return `
          <tr>
            <td><strong>${escapeHtml(t.ticketNumber)}</strong></td>
            <td>${escapeHtml(t.studentId)}</td>
            <td>${escapeHtml(t.serviceType)}</td>
            <td><time datetime="${escapeHtml(t.issuedAt)}">${escapeHtml(formatTime(t.issuedAt))}</time></td>
            <td><span class="ticket-status ticket-status--${escapeHtml(t.status.toLowerCase())}">${escapeHtml(t.status)}</span></td>
            <td class="table-actions">
              ${isCalled ? `
                <button type="button" class="btn-table-action btn-success-sm" data-action="complete" data-ticket-id="${escapeHtml(t.id)}">
                  Complete
                </button>
              ` : ''}
              <button type="button" class="btn-table-action btn-danger-sm" data-action="cancel-ticket" data-ticket-id="${escapeHtml(t.id)}">
                Cancel
              </button>
            </td>
          </tr>
        `;
      }).join('');

      queueTbody.querySelectorAll('.btn-table-action').forEach(btn => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.action;
          const tid = btn.dataset.ticketId;
          if (action === 'complete') {
            handleStaffCompleteTicket(currentOffice.id);
          } else if (action === 'cancel-ticket') {
            promptStaffCancelTicket(tid);
          }
        });
      });
    }
  }

  // Staff History Table
  const historyTbody = document.getElementById('staff-history-tbody');
  if (historyTbody) {
    const staffHistory = tickets
      .filter(t => t.officeId === currentOffice.id && (t.status === TICKET_STATUS.COMPLETED || t.status === TICKET_STATUS.CANCELLED))
      .sort((a, b) => new Date(b.issuedAt) - new Date(a.issuedAt));

    if (staffHistory.length === 0) {
      historyTbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#647587;">No completed transactions today.</td></tr>';
    } else {
      historyTbody.innerHTML = staffHistory.map(t => `
        <tr>
          <td><strong>${escapeHtml(t.ticketNumber)}</strong></td>
          <td>${escapeHtml(t.studentId)}</td>
          <td>${escapeHtml(t.serviceType)}</td>
          <td><time datetime="${escapeHtml(t.issuedAt)}">${escapeHtml(formatDate(t.issuedAt))}</time></td>
          <td><span class="ticket-status ticket-status--${escapeHtml(t.status.toLowerCase())}">${escapeHtml(t.status)}</span></td>
        </tr>
      `).join('');
    }
  }

  // Office Info tab
  const nameEl = document.getElementById('office-info-name');
  const descEl = document.getElementById('office-info-desc');
  const hoursEl = document.getElementById('office-info-hours');
  const locEl = document.getElementById('office-info-location');
  const avgEl = document.getElementById('office-info-avg');
  const statusEl = document.getElementById('office-info-status');

  if (nameEl) nameEl.textContent = currentOffice.name;
  if (descEl) descEl.textContent = currentOffice.desc;
  if (hoursEl) hoursEl.textContent = currentOffice.hours;
  if (locEl) locEl.textContent = currentOffice.location;
  if (avgEl) avgEl.textContent = `Approximately ${currentOffice.avgDuration} minutes per transaction`;
  if (statusEl) {
    statusEl.textContent = formatOfficeStatusLabel(currentOffice.status);
    statusEl.className = `office-status office-status--${currentOffice.status.toLowerCase()}`;
  }
}

async function handleStaffCallNext(officeId) {
  if (!guardRoleAccess('staff')) return;
  const buttons = [
    document.getElementById('btn-call-next'),
    document.getElementById('btn-staff-call-next-home')
  ];

  await withButtonLock(buttons, async () => {
    try {
      const nextTicket = await api.callNext(officeId);
      await refreshStaffData();
      qlPopup.toast('success', `Ticket ${nextTicket.ticketNumber} has been called.`);
    } catch (err) {
      if (err.code === 'ALREADY_CALLED') {
        qlPopup.alert('warning', 'Ticket Already Being Served', err.message);
      } else {
        qlPopup.alert('info', 'Queue is Empty', err.message);
      }
    }
  });
}

async function handleStaffCompleteTicket(officeId) {
  if (!guardRoleAccess('staff')) return;
  const buttons = [
    document.getElementById('btn-mark-completed'),
    document.getElementById('btn-staff-complete-home')
  ];

  await withButtonLock(buttons, async () => {
    try {
      await api.completeTicket(officeId);
      await refreshStaffData();
      qlPopup.toast('success', 'Ticket marked as completed.');
    } catch (err) {
      qlPopup.alert('info', 'No Active Ticket', err.message);
    }
  });
}

function promptStaffCancelTicket(ticketId) {
  if (!guardRoleAccess('staff')) return;
  const ticket = tickets.find(t => t.id != null && String(t.id) === String(ticketId));
  if (!ticket || (ticket.status !== TICKET_STATUS.WAITING && ticket.status !== TICKET_STATUS.CALLED)) {
    qlPopup.alert('info', 'Ticket Not Cancellable', 'Only WAITING or CALLED tickets can be cancelled.');
    return;
  }

  const buttons = [
    document.getElementById('btn-skip-ticket'),
    document.getElementById('btn-staff-skip-home')
  ];

  qlPopup.confirm({
    type:    'destructive',
    title:   'Skip This Ticket?',
    message: "Are you sure you want to skip this ticket? This action will cancel the student's current queue ticket.",
    details: [
      { label: 'Ticket No.', value: ticket.ticketNumber },
      { label: 'Student ID', value: ticket.studentId },
      { label: 'Office',     value: ticket.officeName },
      { label: 'Status',     value: ticket.status }
    ],
    input: {
      label: 'Cancellation Remarks (Optional)',
      placeholder: 'e.g., Student did not respond when called',
      maxLength: 200,
      validate: validateCancellationRemarks
    },
    confirmLabel: 'Yes, Skip Ticket',
    cancelLabel:  'Go Back',
    onConfirm: async (remarks) => {
      await withButtonLock(buttons, async () => {
        await api.cancelTicket({ ticketId: ticket.id, remarks });
        await refreshStaffData();
        qlPopup.toast('info', `Ticket ${ticket.ticketNumber} has been cancelled.`);
      });
    }
  });
}

function handleStaffSkipTicket(officeId) {
  if (!guardRoleAccess('staff')) return;
  const called = getOfficeCalledTicket(officeId);
  if (!called) {
    qlPopup.alert('info', 'No Active Ticket',
      'There is no ticket currently being called. Use "Call Next Ticket" first, or cancel a waiting ticket from the Manage Queue table.');
    return;
  }
  promptStaffCancelTicket(called.id);
}

// --------------------------------------------------------------------------
// 12. ADMINISTRATOR DASHBOARD LOGIC
// --------------------------------------------------------------------------
function setupAdminDashboard(user) {
  const nameEl = document.getElementById('admin-display-name');
  if (nameEl) nameEl.textContent = getUserFullName(user);
  refreshAdminData();
}

async function refreshAdminData() {
  if (!currentUser || currentUser.role !== 'ADMIN') return;
  try {
    const [freshUsers, freshOffices, freshTx] = await Promise.all([
      api.getAdminUsers(),
      api.getOffices(),
      api.getAllTransactions()
    ]);
    users = freshUsers;
    offices = freshOffices;
    tickets = freshTx;
    renderAdminViews();
  } catch (err) {
    qlPopup.toast('error', err.message || 'Failed to load admin data from server.');
  }
}

function renderAdminViews() {
  if (!currentUser || currentUser.role !== 'ADMIN') return;
  renderAdminOverviewStats();
  renderAdminOfficeSummaryTable();
  renderAdminOfficeTable();
  renderAdminUserOfficeSelect();
  renderAdminUserTable();
  renderAdminTransactionsTable();
  renderAdminReports();
}

function renderAdminOverviewStats() {
  const activeTicketsCount = tickets.filter(t => t.status === TICKET_STATUS.WAITING || t.status === TICKET_STATUS.CALLED).length;
  const completedCount = tickets.filter(t => t.status === TICKET_STATUS.COMPLETED).length;

  const statUsers = document.getElementById('admin-stat-users');
  const statOffices = document.getElementById('admin-stat-offices');
  const statActive = document.getElementById('admin-stat-active');
  const statCompleted = document.getElementById('admin-stat-completed');

  if (statUsers) statUsers.textContent = users.length;
  if (statOffices) statOffices.textContent = offices.length;
  if (statActive) statActive.textContent = activeTicketsCount;
  if (statCompleted) statCompleted.textContent = completedCount;
}

function renderAdminOfficeSummaryTable() {
  const tbody = document.getElementById('admin-office-summary-tbody');
  if (!tbody) return;

  tbody.innerHTML = offices.map(o => {
    const waiting = tickets.filter(t => Number(t.officeId) === Number(o.id) && t.status === TICKET_STATUS.WAITING).length;
    const completed = tickets.filter(t => Number(t.officeId) === Number(o.id) && t.status === TICKET_STATUS.COMPLETED).length;
    const label = formatOfficeStatusLabel(o.status);

    return `
      <tr>
        <td>${escapeHtml(o.name)}</td>
        <td><span class="office-status office-status--${escapeHtml(o.status.toLowerCase())}">${escapeHtml(label)}</span></td>
        <td>${waiting}</td>
        <td>${completed}</td>
      </tr>
    `;
  }).join('');
}

function renderAdminUserOfficeSelect() {
  const select = document.getElementById('new-user-office');
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML = '<option value="">-- None / N/A --</option>' + offices.map(o =>
    `<option value="${escapeHtml(o.id)}">${escapeHtml(o.name)}</option>`
  ).join('');
  if (currentVal) select.value = currentVal;
}

function renderAdminOfficeTable() {
  const tbody = document.getElementById('admin-offices-tbody');
  if (!tbody) return;

  tbody.innerHTML = offices.map(o => {
    const label = formatOfficeStatusLabel(o.status);
    const nextBtnLabel = o.status === OFFICE_STATUS.ACTIVE
      ? 'Set Closed'
      : o.status === OFFICE_STATUS.CLOSED
        ? 'Set Unavailable'
        : 'Set Active';

    return `
      <tr>
        <td><strong>${escapeHtml(o.id)}</strong> <span class="form-hint">(${escapeHtml(o.ticketPrefix)})</span></td>
        <td>${escapeHtml(o.name)}</td>
        <td>${escapeHtml(o.desc)}</td>
        <td>${escapeHtml(o.hours)}</td>
        <td>
          <span class="office-status office-status--${escapeHtml(o.status.toLowerCase())}">
            ${escapeHtml(label)}
          </span>
        </td>
        <td class="table-actions">
          <button type="button" class="btn-table-action btn-primary-sm" data-action="toggle-office" data-id="${escapeHtml(o.id)}">
            ${escapeHtml(nextBtnLabel)}
          </button>
          <button type="button" class="btn-table-action btn-danger-sm" data-action="delete-office" data-id="${escapeHtml(o.id)}">
            Delete
          </button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.btn-table-action').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      const officeId = btn.dataset.id;
      if (action === 'toggle-office') {
        toggleOfficeStatus(officeId);
      } else if (action === 'delete-office') {
        deleteOffice(officeId);
      }
    });
  });
}

async function toggleOfficeStatus(officeId) {
  if (!guardRoleAccess('admin')) return;
  try {
    const office = await api.toggleOfficeStatus(officeId);
    await refreshAdminData();
    qlPopup.toast('info', `${office.name} status set to ${formatOfficeStatusLabel(office.status)}.`);
  } catch (err) {
    qlPopup.alert('warning', 'Unable to Update Office', err.message || 'Could not update office status.');
  }
}

function deleteOffice(officeId) {
  if (!guardRoleAccess('admin')) return;
  const targetId = Number(officeId);
  const office = offices.find(o => Number(o.id) === targetId);
  if (!office) return;

  const activeTickets = tickets.filter(t => Number(t.officeId) === targetId && (t.status === TICKET_STATUS.WAITING || t.status === TICKET_STATUS.CALLED));
  if (activeTickets.length > 0) {
    qlPopup.alert('warning', 'Cannot Delete Office',
      `${office.name} still has active tickets in its queue and cannot be deleted until all active tickets are completed or cancelled.`,
      [
        { label: 'Office Name',    value: office.name },
        { label: 'Office ID',      value: office.id },
        { label: 'Active Tickets', value: `${activeTickets.length} active ticket${activeTickets.length === 1 ? '' : 's'}` }
      ]);
    return;
  }

  qlPopup.confirm({
    type:    'destructive',
    title:   'Delete This Office?',
    message: 'Are you sure you want to delete this office? This action cannot be easily reversed.',
    details: [
      { label: 'Office Name', value: office.name },
      { label: 'Office ID',   value: office.id },
      { label: 'Action Note', value: 'Permanent administrative deletion' }
    ],
    confirmLabel: 'Yes, Delete Office',
    cancelLabel:  'Keep Office',
    onConfirm: async () => {
      await api.deleteOffice(targetId);
      await refreshAdminData();
      qlPopup.toast('info', `Office "${office.name}" has been deleted.`);
    }
  });
}

async function handleAddOffice(e) {
  e.preventDefault();
  if (!guardRoleAccess('admin')) return;
  const submitBtn = document.getElementById('btn-submit-add-office');

  const nameCheck = validateOfficeText(document.getElementById('new-office-name').value, 'Office Name', 3, 100);
  if (!nameCheck.ok) {
    qlPopup.alert('warning', 'Invalid Office Details', nameCheck.error);
    return;
  }

  const prefixCheck = validateOfficePrefix(document.getElementById('new-office-prefix').value, offices);
  if (!prefixCheck.ok) {
    qlPopup.alert('warning', 'Invalid Ticket Prefix', prefixCheck.error);
    return;
  }

  const descCheck = validateOfficeText(document.getElementById('new-office-desc').value, 'Description', 5, 255);
  if (!descCheck.ok) {
    qlPopup.alert('warning', 'Invalid Office Details', descCheck.error);
    return;
  }

  const hoursCheck = validateOfficeText(document.getElementById('new-office-hours').value, 'Operating Hours', 3, 100);
  if (!hoursCheck.ok) {
    qlPopup.alert('warning', 'Invalid Office Details', hoursCheck.error);
    return;
  }

  const avg = parseInt(document.getElementById('new-office-avg').value, 10);
  if (isNaN(avg) || avg < 1 || avg > 240) {
    qlPopup.alert('warning', 'Invalid Service Duration', 'Average service duration must be between 1 and 240 minutes.');
    return;
  }

  const status = document.getElementById('new-office-status').value;
  if (!Object.values(OFFICE_STATUS).includes(status)) {
    qlPopup.alert('warning', 'Invalid Office Status', 'Please select a valid initial status (Active, Closed, or Unavailable).');
    return;
  }

  await withButtonLock(submitBtn, async () => {
    try {
      const created = await api.createOffice({
        name: nameCheck.value,
        ticketPrefix: prefixCheck.value,
        desc: descCheck.value,
        hours: hoursCheck.value,
        avgDuration: avg,
        status
      });
      document.getElementById('add-office-form').reset();
      document.getElementById('add-office-form-container').hidden = true;
      await refreshAdminData();
      qlPopup.toast('success', `Office "${created.name}" (${created.ticketPrefix}) has been added.`);
    } catch (err) {
      qlPopup.alert('warning', 'Unable to Add Office', err.message || 'Could not create office.');
    }
  });
}

function createAdminLockIcon() {
  const badge = document.createElement('span');
  badge.className = 'admin-lock-badge';
  badge.title = 'Admin accounts cannot be managed here';
  badge.setAttribute('aria-label', 'Admin accounts cannot be managed here');
  badge.setAttribute('role', 'img');

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const rect = document.createElementNS(svgNS, 'rect');
  rect.setAttribute('x', '3');
  rect.setAttribute('y', '11');
  rect.setAttribute('width', '18');
  rect.setAttribute('height', '11');
  rect.setAttribute('rx', '2');
  rect.setAttribute('ry', '2');

  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'M7 11V7a5 5 0 0 1 10 0v4');

  svg.appendChild(rect);
  svg.appendChild(path);
  badge.appendChild(svg);
  return badge;
}

function renderAdminUserTable() {
  const tbody = document.getElementById('admin-users-tbody');
  if (!tbody) return;

  const tableContainer = tbody.closest('.table-container');
  const prevWinY = window.scrollY;
  const prevScrollLeft = tableContainer ? tableContainer.scrollLeft : 0;
  const prevScrollTop = tableContainer ? tableContainer.scrollTop : 0;

  tbody.textContent = '';

  users.forEach(u => {
    const tr = document.createElement('tr');
    tr.dataset.userId = String(u.id);

    const tdId = document.createElement('td');
    const strongId = document.createElement('strong');
    strongId.textContent = String(u.universityId || u.id || '');
    tdId.appendChild(strongId);

    const tdName = document.createElement('td');
    tdName.textContent = getUserFullName(u);

    const tdEmail = document.createElement('td');
    tdEmail.textContent = String(u.email || '');

    const roleUpper = String(u.role || 'STUDENT').toUpperCase();
    const roleLower = roleUpper.toLowerCase();
    const tdRole = document.createElement('td');
    const roleBadge = document.createElement('span');
    roleBadge.className = `role-badge role-badge--${roleLower}`;
    roleBadge.textContent = roleUpper;
    tdRole.appendChild(roleBadge);

    const statusUpper = String(u.accountStatus || ACCOUNT_STATUS.ACTIVE).toUpperCase();
    const statusLower = statusUpper.toLowerCase();
    const isActive = statusUpper === ACCOUNT_STATUS.ACTIVE;
    const tdStatus = document.createElement('td');
    const statusBadge = document.createElement('span');
    statusBadge.className = `account-status account-status--${statusLower}`;
    statusBadge.textContent = statusUpper;
    tdStatus.appendChild(statusBadge);

    const tdActions = document.createElement('td');
    tdActions.className = 'table-actions';

    if (roleUpper === 'ADMIN') {
      tdActions.appendChild(createAdminLockIcon());
    } else {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-table-action btn-indigo-outline-sm';
      editBtn.textContent = 'Edit';
      editBtn.dataset.action = 'edit-user';
      editBtn.dataset.id = String(u.id);
      editBtn.addEventListener('click', () => openEditUserModal(u.id, editBtn));

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = `btn-table-action ${isActive ? 'btn-danger-sm' : 'btn-success-sm'}`;
      toggleBtn.textContent = isActive ? 'Deactivate' : 'Activate';
      toggleBtn.dataset.action = 'toggle-user';
      toggleBtn.dataset.id = String(u.id);
      toggleBtn.addEventListener('click', () => toggleUserStatus(u.id));

      tdActions.appendChild(editBtn);
      tdActions.appendChild(toggleBtn);
    }

    tr.appendChild(tdId);
    tr.appendChild(tdName);
    tr.appendChild(tdEmail);
    tr.appendChild(tdRole);
    tr.appendChild(tdStatus);
    tr.appendChild(tdActions);
    tbody.appendChild(tr);
  });

  if (tableContainer) {
    tableContainer.scrollLeft = prevScrollLeft;
    tableContainer.scrollTop = prevScrollTop;
  }
  if (window.scrollY !== prevWinY) {
    window.scrollTo({ top: prevWinY, behavior: 'auto' });
  }
}

// Edit User modal state & handlers
let editUserTarget = null;
let editUserFocusBefore = null;
let editUserCloseTimer = null;
let editUserSaving = false;
let editUserRoleConfirmed = false;

const EDIT_NAME_ALLOWED_RE = /^[\p{L} '\-.]+$/u;
const EDIT_NAME_HAS_LETTER_RE = /\p{L}/u;

function validateEditUserNameField(raw, label) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: `${label} is required.` };
  }
  if (trimmed.length > 100) {
    return { ok: false, error: `${label} must be 100 characters or fewer.` };
  }
  if (!EDIT_NAME_ALLOWED_RE.test(trimmed) || !EDIT_NAME_HAS_LETTER_RE.test(trimmed)) {
    return { ok: false, error: `${label} can only contain letters, spaces, hyphens, apostrophes, and periods.` };
  }
  return { ok: true, value: trimmed };
}

function setEditUserServerError(message) {
  const errEl = document.getElementById('edit-user-server-error');
  if (!errEl) return;
  if (message) {
    errEl.textContent = message;
    errEl.hidden = false;
  } else {
    errEl.textContent = '';
    errEl.hidden = true;
  }
}

function setEditUserSavingState(saving) {
  editUserSaving = saving;
  const firstInput = document.getElementById('edit-user-first-name');
  const lastInput = document.getElementById('edit-user-last-name');
  const roleSelect = document.getElementById('edit-user-role');
  const cancelBtn = document.getElementById('btn-cancel-edit-user');
  const closeBtn = document.getElementById('btn-close-edit-user-modal');
  const saveBtn = document.getElementById('btn-save-edit-user');
  const spinner = document.getElementById('edit-user-save-spinner');
  const label = document.getElementById('edit-user-save-label');

  [firstInput, lastInput, roleSelect, cancelBtn, closeBtn].forEach(el => {
    if (el) el.disabled = saving;
  });
  if (spinner) spinner.hidden = !saving;
  if (saving) {
    if (saveBtn) saveBtn.disabled = true;
    if (label) label.textContent = 'Saving...';
  } else {
    syncEditUserFormState();
  }
}

function syncEditUserFormState({ showFieldErrors = false } = {}) {
  if (!editUserTarget) return false;

  const firstInput = document.getElementById('edit-user-first-name');
  const lastInput = document.getElementById('edit-user-last-name');
  const roleSelect = document.getElementById('edit-user-role');
  const firstErr = document.getElementById('edit-user-first-name-error');
  const lastErr = document.getElementById('edit-user-last-name-error');
  const roleNote = document.getElementById('edit-user-role-note');
  const confirmBox = document.getElementById('edit-user-confirm-box');
  const confirmText = document.getElementById('edit-user-confirm-text');
  const saveBtn = document.getElementById('btn-save-edit-user');
  const saveLabel = document.getElementById('edit-user-save-label');

  const firstCheck = validateEditUserNameField(firstInput ? firstInput.value : '', 'First name');
  const lastCheck = validateEditUserNameField(lastInput ? lastInput.value : '', 'Last name');
  const selectedRole = roleSelect ? roleSelect.value : editUserTarget.role;

  if (firstErr && firstInput) {
    const showFirst = !firstCheck.ok && (showFieldErrors || firstInput.value.trim() !== editUserTarget.firstName);
    firstErr.textContent = showFirst ? firstCheck.error : '';
    firstErr.hidden = !showFirst;
    firstInput.classList.toggle('input-invalid', showFirst);
  }
  if (lastErr && lastInput) {
    const showLast = !lastCheck.ok && (showFieldErrors || lastInput.value.trim() !== editUserTarget.lastName);
    lastErr.textContent = showLast ? lastCheck.error : '';
    lastErr.hidden = !showLast;
    lastInput.classList.toggle('input-invalid', showLast);
  }

  const nameChanged = (firstCheck.ok ? firstCheck.value : (firstInput ? firstInput.value.trim() : '')) !== editUserTarget.firstName
    || (lastCheck.ok ? lastCheck.value : (lastInput ? lastInput.value.trim() : '')) !== editUserTarget.lastName;
  const roleChanged = selectedRole !== editUserTarget.role;
  const hasChanges = nameChanged || roleChanged;
  const isValid = firstCheck.ok && lastCheck.ok && (selectedRole === 'STUDENT' || selectedRole === 'STAFF');

  if (roleNote) {
    if (roleChanged && selectedRole === 'STUDENT') {
      roleNote.textContent = 'Changing this user from Staff to Student will set all of their active office assignments to Inactive. They must have no currently called tickets.';
      roleNote.hidden = false;
    } else if (roleChanged && selectedRole === 'STAFF') {
      roleNote.textContent = 'Changing this user from Student to Staff requires that they have no active (Waiting or Called) tickets. Past ticket history stays as it is.';
      roleNote.hidden = false;
    } else {
      roleNote.textContent = '';
      roleNote.hidden = true;
    }
  }

  if (!roleChanged) {
    editUserRoleConfirmed = false;
  }

  if (confirmBox && confirmText) {
    if (roleChanged && editUserRoleConfirmed) {
      confirmText.textContent = `Confirm role change: switch ${editUserTarget.universityId || editUserTarget.id} from ${editUserTarget.role} to ${selectedRole}? Click "Confirm Role Change" below to save.`;
      confirmBox.hidden = false;
    } else {
      confirmText.textContent = '';
      confirmBox.hidden = true;
    }
  }

  if (!editUserSaving) {
    if (saveLabel) {
      saveLabel.textContent = (roleChanged && editUserRoleConfirmed) ? 'Confirm Role Change' : 'Save Changes';
    }
    if (saveBtn) {
      saveBtn.disabled = !hasChanges || !isValid;
    }
  }

  return hasChanges && isValid;
}

function openEditUserModal(userId, triggerEl = null) {
  if (!guardRoleAccess('admin')) return;
  const targetId = Number(userId);
  const user = users.find(u => Number(u.id) === targetId);
  if (!user) return;
  if (String(user.role || '').toUpperCase() === 'ADMIN') {
    qlPopup.alert('warning', 'Action Not Permitted', 'Admin accounts cannot be managed here.');
    return;
  }

  editUserTarget = {
    id: user.id,
    universityId: user.universityId || String(user.id),
    email: user.email || '',
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    role: String(user.role || 'STUDENT').toUpperCase()
  };
  editUserRoleConfirmed = false;
  editUserSaving = false;

  const modal = document.getElementById('edit-user-modal');
  const chipId = document.getElementById('edit-user-chip-id');
  const chipEmail = document.getElementById('edit-user-chip-email');
  const firstInput = document.getElementById('edit-user-first-name');
  const lastInput = document.getElementById('edit-user-last-name');
  const roleSelect = document.getElementById('edit-user-role');

  if (editUserCloseTimer) {
    clearTimeout(editUserCloseTimer);
    editUserCloseTimer = null;
    if (modal) modal.classList.remove('modal-overlay--closing');
  }

  if (chipId) chipId.textContent = editUserTarget.universityId;
  if (chipEmail) chipEmail.textContent = editUserTarget.email;
  if (firstInput) {
    firstInput.value = editUserTarget.firstName;
    firstInput.classList.remove('input-invalid');
  }
  if (lastInput) {
    lastInput.value = editUserTarget.lastName;
    lastInput.classList.remove('input-invalid');
  }
  if (roleSelect) {
    roleSelect.value = editUserTarget.role === 'STAFF' ? 'STAFF' : 'STUDENT';
  }

  setEditUserServerError('');
  setEditUserSavingState(false);

  if (modal) {
    editUserFocusBefore = triggerEl || document.activeElement;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    qlPopup._syncScrollLock();
    requestAnimationFrame(() => {
      if (firstInput) firstInput.focus();
    });
  }
}

function closeEditUserModal(immediate = false) {
  if (editUserSaving && !immediate) return;
  const modal = document.getElementById('edit-user-modal');
  if (!modal || modal.hidden || editUserCloseTimer) {
    editUserTarget = null;
    editUserRoleConfirmed = false;
    return;
  }

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = () => {
    editUserCloseTimer = null;
    editUserTarget = null;
    editUserRoleConfirmed = false;
    modal.classList.remove('modal-overlay--closing');
    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    qlPopup._syncScrollLock();
    if (editUserFocusBefore && typeof editUserFocusBefore.focus === 'function') {
      editUserFocusBefore.focus();
    }
    editUserFocusBefore = null;
  };

  if (immediate || reduced) {
    finish();
  } else {
    modal.classList.add('modal-overlay--closing');
    editUserCloseTimer = setTimeout(finish, 160);
  }
}

async function handleSaveEditUser(e) {
  e.preventDefault();
  if (!editUserTarget || editUserSaving || !guardRoleAccess('admin')) return;

  setEditUserServerError('');
  const ok = syncEditUserFormState({ showFieldErrors: true });
  if (!ok) return;

  const firstInput = document.getElementById('edit-user-first-name');
  const lastInput = document.getElementById('edit-user-last-name');
  const roleSelect = document.getElementById('edit-user-role');

  const firstName = firstInput.value.trim();
  const lastName = lastInput.value.trim();
  const role = roleSelect.value;
  const roleChanged = role !== editUserTarget.role;

  // Second confirm step whenever the role is changing
  if (roleChanged && !editUserRoleConfirmed) {
    editUserRoleConfirmed = true;
    syncEditUserFormState({ showFieldErrors: true });
    return;
  }

  setEditUserSavingState(true);
  try {
    const res = await api.updateUser(editUserTarget.id, { firstName, lastName, role });
    if (res.user) {
      const idx = users.findIndex(u => Number(u.id) === Number(res.user.id));
      if (idx !== -1) {
        users[idx] = res.user;
      }
      renderAdminUserTable();
      renderAdminOverviewStats();
    }
    editUserSaving = false;
    closeEditUserModal();
    qlPopup.toast('success', res.message || 'User updated successfully.');
  } catch (err) {
    editUserRoleConfirmed = false;
    setEditUserSavingState(false);
    const msg = (err && err.isConnectionError)
      ? "Could not reach the server right now. Please check your connection and try again."
      : ((err && err.message) || 'Unable to update user. Please try again.');
    setEditUserServerError(msg);
  }
}

function toggleUserStatus(userId) {
  if (!guardRoleAccess('admin')) return;
  const targetId = Number(userId);
  const user = users.find(u => Number(u.id) === targetId);
  if (!user) return;
  if (Number(user.id) === Number(currentUser.userId || currentUser.id)) {
    qlPopup.alert('warning', 'Action Not Permitted',
      'You cannot deactivate your own administrator account while you are signed in.');
    return;
  }

  const isDeactivating = user.accountStatus === ACCOUNT_STATUS.ACTIVE;
  const fullName = getUserFullName(user);

  qlPopup.confirm({
    type: isDeactivating ? 'destructive' : 'confirm',
    title: isDeactivating ? 'Deactivate User Account?' : 'Activate User Account?',
    message: isDeactivating
      ? 'Deactivating this user will prevent them from signing into QueueLess until reactivated.'
      : 'Activating this user will restore their access to QueueLess.',
    details: [
      { label: 'User ID',        value: user.universityId || user.id },
      { label: 'Full Name',      value: fullName },
      { label: 'Role',           value: user.role },
      { label: 'Current Status', value: user.accountStatus }
    ],
    confirmLabel: isDeactivating ? 'Yes, Deactivate' : 'Yes, Activate',
    cancelLabel: 'Cancel',
    onConfirm: async () => {
      const updated = await api.toggleUserStatus(targetId);
      await refreshAdminData();
      qlPopup.toast('success', `${getUserFullName(updated)} is now ${updated.accountStatus}.`);
    }
  });
}

async function handleAddUser(e) {
  e.preventDefault();
  if (!guardRoleAccess('admin')) return;
  const submitBtn = document.getElementById('btn-submit-add-user');

  const firstNameCheck = validatePersonName(document.getElementById('new-user-first-name').value, 'First Name');
  if (!firstNameCheck.ok) {
    qlPopup.alert('warning', 'Invalid User Details', firstNameCheck.error);
    return;
  }

  const lastNameCheck = validatePersonName(document.getElementById('new-user-last-name').value, 'Last Name');
  if (!lastNameCheck.ok) {
    qlPopup.alert('warning', 'Invalid User Details', lastNameCheck.error);
    return;
  }

  const idCheck = validateUniversityId(document.getElementById('new-user-university-id').value);
  if (!idCheck.ok) {
    qlPopup.alert('warning', 'Invalid User ID', idCheck.error);
    return;
  }

  const role = document.getElementById('new-user-role').value;
  if (!['STUDENT', 'STAFF', 'ADMIN'].includes(role)) {
    qlPopup.alert('warning', 'Incomplete User Details', 'Please select a valid user role.');
    return;
  }

  const usernameCheck = validateUsername(document.getElementById('new-user-username').value, {
    allowStaffPrefixes: role !== 'STUDENT'
  });
  if (!usernameCheck.ok) {
    qlPopup.alert('warning', 'Invalid Username', usernameCheck.error);
    return;
  }

  const emailCheck = validateEmail(document.getElementById('new-user-email').value);
  if (!emailCheck.ok) {
    qlPopup.alert('warning', 'Invalid Email Address', emailCheck.error);
    return;
  }

  const phoneCheck = validatePhoneNumber(document.getElementById('new-user-phone').value);
  if (!phoneCheck.ok) {
    qlPopup.alert('warning', 'Invalid Phone Number', phoneCheck.error);
    return;
  }

  const passCheck = validatePassword(document.getElementById('new-user-password').value, 'Initial Password');
  if (!passCheck.ok) {
    qlPopup.alert('warning', 'Invalid Password', passCheck.error);
    return;
  }

  const assignedOffice = document.getElementById('new-user-office').value;

  await withButtonLock(submitBtn, async () => {
    try {
      const created = await api.createUser({
        universityId: idCheck.value,
        username: usernameCheck.value,
        firstName: firstNameCheck.value,
        lastName: lastNameCheck.value,
        email: emailCheck.value,
        phoneNumber: phoneCheck.value,
        password: passCheck.value,
        role,
        assignedOffice
      });
      document.getElementById('add-user-form').reset();
      document.getElementById('add-user-form-container').hidden = true;
      await refreshAdminData();
      qlPopup.toast('success', `User "${getUserFullName(created)}" (${created.universityId}) has been created.`);
    } catch (err) {
      qlPopup.alert('warning', 'Unable to Create User', err.message || 'Could not create user.');
    }
  });
}

function renderAdminTransactionsTable() {
  const tbody = document.getElementById('admin-transactions-tbody');
  if (!tbody) return;

  const allSorted = [...tickets].sort((a, b) => new Date(b.issuedAt) - new Date(a.issuedAt));

  tbody.innerHTML = allSorted.map(t => `
    <tr>
      <td><strong>${escapeHtml(t.ticketNumber)}</strong></td>
      <td>${escapeHtml(t.studentId)}</td>
      <td>${escapeHtml(t.officeName)}</td>
      <td>${escapeHtml(t.serviceType)}</td>
      <td><time datetime="${escapeHtml(t.issuedAt)}">${escapeHtml(formatDate(t.issuedAt))}</time></td>
      <td><span class="ticket-status ticket-status--${escapeHtml(t.status.toLowerCase())}">${escapeHtml(t.status)}</span></td>
    </tr>
  `).join('');
}

function renderAdminReports() {
  const total = tickets.length;
  const completed = tickets.filter(t => t.status === TICKET_STATUS.COMPLETED).length;
  const cancelled = tickets.filter(t => t.status === TICKET_STATUS.CANCELLED).length;

  const officeUsage = {};
  tickets.forEach(t => {
    officeUsage[t.officeName] = (officeUsage[t.officeName] || 0) + 1;
  });
  let mostUsed = 'N/A';
  let maxCount = 0;
  for (const [name, count] of Object.entries(officeUsage)) {
    if (count > maxCount) {
      maxCount = count;
      mostUsed = name.replace('Office', '').trim();
    }
  }

  const statTotal = document.getElementById('report-stat-total');
  const statComp = document.getElementById('report-stat-completed');
  const statCanc = document.getElementById('report-stat-cancelled');
  const topOffice = document.getElementById('report-top-office');

  if (statTotal) statTotal.textContent = total;
  if (statComp) statComp.textContent = completed;
  if (statCanc) statCanc.textContent = cancelled;
  if (topOffice) topOffice.textContent = mostUsed;

  const tbody = document.querySelector('#report-activity-table tbody');
  if (!tbody) return;

  tbody.innerHTML = offices.map(o => {
    const issued = tickets.filter(t => Number(t.officeId) === Number(o.id)).length;
    const comp = tickets.filter(t => Number(t.officeId) === Number(o.id) && t.status === TICKET_STATUS.COMPLETED).length;
    const canc = tickets.filter(t => Number(t.officeId) === Number(o.id) && t.status === TICKET_STATUS.CANCELLED).length;
    const wait = tickets.filter(t => Number(t.officeId) === Number(o.id) && t.status === TICKET_STATUS.WAITING).length;

    return `
      <tr>
        <td><strong>${escapeHtml(o.name)}</strong></td>
        <td>${issued}</td>
        <td>${comp}</td>
        <td>${canc}</td>
        <td>${wait}</td>
      </tr>
    `;
  }).join('');
}

// --------------------------------------------------------------------------
// 13. DATE / TIME FORMATTING HELPERS
// --------------------------------------------------------------------------
function formatDate(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric'
  });
}

function formatTime(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', hour12: true
  });
}

function formatDateTime(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true
  });
}

// --------------------------------------------------------------------------
// 14. EVENT LISTENERS INITIALIZATION
// --------------------------------------------------------------------------
function wirePasswordToggle(buttonId, inputId) {
  const btn = document.getElementById(buttonId);
  const input = document.getElementById(inputId);
  if (!btn || !input) return;
  btn.addEventListener('click', () => {
    const isPass = input.type === 'password';
    input.type = isPass ? 'text' : 'password';
    btn.textContent = isPass ? 'Hide' : 'Show';
    btn.setAttribute('aria-label', isPass ? 'Hide password' : 'Show password');
  });
}

function initEventListeners() {
  // Auth mode tabs
  document.querySelectorAll('[data-auth-tab]').forEach(tab => {
    tab.addEventListener('click', () => switchAuthTab(tab.dataset.authTab));
  });

  // Login & Sign-Up forms
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', handleLogin);
    ['login-username', 'login-password'].forEach(id => {
      const input = document.getElementById(id);
      if (input) input.addEventListener('input', () => hideAuthError('login-error'));
    });
  }

  const signupForm = document.getElementById('signup-form');
  if (signupForm) {
    signupForm.addEventListener('submit', handleSignup);
    signupForm.querySelectorAll('input').forEach(input => {
      input.addEventListener('input', () => hideAuthError('signup-error'));
    });
  }

  const forgotPasswordBtn = document.getElementById('btn-forgot-password');
  if (forgotPasswordBtn) {
    forgotPasswordBtn.addEventListener('click', () => {
      qlPopup.alert('info', 'Password Reset',
        'For account recovery or password resets, please contact the University IT Support Desk or your QueueLess System Administrator with your University / Staff ID.');
    });
  }

  const signupPwInput = document.getElementById('signup-password');
  const signupConfirmPwInput = document.getElementById('signup-confirm-password');
  if (signupPwInput) signupPwInput.addEventListener('input', updateSignupPasswordRules);
  if (signupConfirmPwInput) signupConfirmPwInput.addEventListener('input', updateSignupPasswordRules);

  // Password visibility toggles
  wirePasswordToggle('toggle-password', 'login-password');
  wirePasswordToggle('toggle-signup-password', 'signup-password');
  wirePasswordToggle('toggle-signup-confirm-password', 'signup-confirm-password');
  wirePasswordToggle('toggle-new-user-password', 'new-user-password');

  // Logout buttons across all dashboards
  ['btn-logout-student', 'btn-logout-staff', 'btn-logout-admin'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', handleLogout);
  });

  // Global delegation for sidebar and quick action buttons with strict role guard
  document.addEventListener('click', e => {
    const targetBtn = e.target.closest('[data-target]');
    if (targetBtn && targetBtn.dataset.target) {
      if (!currentUser) {
        showScreen('screen-login');
        return;
      }
      const requestedRole = targetBtn.dataset.screen || currentUser.role.toLowerCase();
      if (requestedRole.toLowerCase() !== currentUser.role.toLowerCase()) {
        qlPopup.toast('warning', 'You do not have permission to access another role’s dashboard.');
        routeUserToDashboard(currentUser);
        return;
      }
      navigateToSection(requestedRole, targetBtn.dataset.target);
    }
  });

  // Mobile sidebar toggles with overlay backdrop
  ['student', 'staff', 'admin'].forEach(role => {
    const toggleBtn = document.getElementById(`btn-toggle-sidebar-${role}`);
    const sidebar = document.getElementById(`sidebar-${role}`);
    if (toggleBtn && sidebar) {
      toggleBtn.addEventListener('click', () => {
        const isOpen = sidebar.classList.toggle('sidebar--open');
        setSidebarOverlay(isOpen);
      });
    }
  });

  const overlay = document.getElementById('sidebar-overlay');
  if (overlay) {
    overlay.addEventListener('click', () => {
      document.querySelectorAll('.sidebar').forEach(s => s.classList.remove('sidebar--open'));
      setSidebarOverlay(false);
    });
  }

  // Join Queue Modal actions
  const confirmJoinBtn = document.getElementById('btn-confirm-join');
  if (confirmJoinBtn) confirmJoinBtn.addEventListener('click', handleConfirmJoinQueue);

  const cancelModalBtn = document.getElementById('btn-cancel-modal');
  if (cancelModalBtn) cancelModalBtn.addEventListener('click', () => closeJoinQueueModal());

  const closeJoinBtn = document.getElementById('btn-close-join-modal');
  if (closeJoinBtn) closeJoinBtn.addEventListener('click', () => closeJoinQueueModal());

  const joinModal = document.getElementById('join-queue-modal');
  if (joinModal) {
    joinModal.addEventListener('click', e => {
      if (e.target === joinModal) closeJoinQueueModal();
    });
    document.addEventListener('keydown', e => {
      if (joinModal.hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeJoinQueueModal();
        return;
      }
      if (e.key === 'Tab') {
        const focusable = Array.from(joinModal.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(el => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }

  const ackCheckbox = document.getElementById('modal-acknowledge');
  if (ackCheckbox) {
    ackCheckbox.addEventListener('change', () => {
      const warnEl = document.getElementById('modal-ack-warning');
      if (ackCheckbox.checked && warnEl) {
        warnEl.textContent = '';
        warnEl.hidden = true;
      }
    });
  }

  const editProfileBtn = document.getElementById('btn-edit-profile');
  if (editProfileBtn) {
    editProfileBtn.addEventListener('click', () => {
      qlPopup.alert('info', 'University Profile Records',
        'Student profile details are synced with university registrar records. Please contact the Registrar’s Office if your personal information needs updating.');
    });
  }

  const markReadBtn = document.getElementById('btn-mark-all-read');
  if (markReadBtn) markReadBtn.addEventListener('click', handleMarkAllNotificationsRead);

  // Staff Queue Action Buttons (Top & Home)
  const staffCallNext = () => {
    if (guardRoleAccess('staff')) handleStaffCallNext(currentUser.assignedOffice);
  };
  const staffComplete = () => {
    if (guardRoleAccess('staff')) handleStaffCompleteTicket(currentUser.assignedOffice);
  };
  const staffSkip = () => {
    if (guardRoleAccess('staff')) handleStaffSkipTicket(currentUser.assignedOffice);
  };

  const btnCallNext = document.getElementById('btn-call-next');
  const btnCallNextHome = document.getElementById('btn-staff-call-next-home');
  if (btnCallNext) btnCallNext.addEventListener('click', staffCallNext);
  if (btnCallNextHome) btnCallNextHome.addEventListener('click', staffCallNext);

  const btnComplete = document.getElementById('btn-mark-completed');
  const btnCompleteHome = document.getElementById('btn-staff-complete-home');
  if (btnComplete) btnComplete.addEventListener('click', staffComplete);
  if (btnCompleteHome) btnCompleteHome.addEventListener('click', staffComplete);

  const btnSkip = document.getElementById('btn-skip-ticket');
  const btnSkipHome = document.getElementById('btn-staff-skip-home');
  if (btnSkip) btnSkip.addEventListener('click', staffSkip);
  if (btnSkipHome) btnSkipHome.addEventListener('click', staffSkip);

  // Admin: Add Office Toggle & Form
  const btnAddOffice = document.getElementById('btn-add-office');
  const addOfficePanel = document.getElementById('add-office-form-container');
  const btnCancelAddOffice = document.getElementById('btn-cancel-add-office');
  const addOfficeForm = document.getElementById('add-office-form');

  if (btnAddOffice && addOfficePanel) {
    btnAddOffice.addEventListener('click', () => {
      addOfficePanel.hidden = !addOfficePanel.hidden;
    });
  }
  if (btnCancelAddOffice && addOfficePanel) {
    btnCancelAddOffice.addEventListener('click', () => {
      addOfficePanel.hidden = true;
    });
  }
  if (addOfficeForm) addOfficeForm.addEventListener('submit', handleAddOffice);

  // Admin: Add User Toggle & Form
  const btnAddUser = document.getElementById('btn-add-user');
  const addUserPanel = document.getElementById('add-user-form-container');
  const btnCancelAddUser = document.getElementById('btn-cancel-add-user');
  const addUserForm = document.getElementById('add-user-form');

  if (btnAddUser && addUserPanel) {
    btnAddUser.addEventListener('click', () => {
      addUserPanel.hidden = !addUserPanel.hidden;
    });
  }
  if (btnCancelAddUser && addUserPanel) {
    btnCancelAddUser.addEventListener('click', () => {
      addUserPanel.hidden = true;
    });
  }
  if (addUserForm) addUserForm.addEventListener('submit', handleAddUser);

  // Admin: Edit User Modal
  const editUserModal = document.getElementById('edit-user-modal');
  const editUserForm = document.getElementById('edit-user-form');
  const btnCloseEditUser = document.getElementById('btn-close-edit-user-modal');
  const btnCancelEditUser = document.getElementById('btn-cancel-edit-user');
  const editFirstInput = document.getElementById('edit-user-first-name');
  const editLastInput = document.getElementById('edit-user-last-name');
  const editRoleSelect = document.getElementById('edit-user-role');

  if (btnCloseEditUser) btnCloseEditUser.addEventListener('click', () => closeEditUserModal());
  if (btnCancelEditUser) btnCancelEditUser.addEventListener('click', () => closeEditUserModal());
  if (editUserForm) editUserForm.addEventListener('submit', handleSaveEditUser);

  const onEditFieldChange = () => {
    editUserRoleConfirmed = false;
    setEditUserServerError('');
    syncEditUserFormState();
  };
  if (editFirstInput) editFirstInput.addEventListener('input', onEditFieldChange);
  if (editLastInput) editLastInput.addEventListener('input', onEditFieldChange);
  if (editRoleSelect) editRoleSelect.addEventListener('change', onEditFieldChange);

  if (editUserModal) {
    editUserModal.addEventListener('click', e => {
      if (e.target === editUserModal) closeEditUserModal();
    });
    document.addEventListener('keydown', e => {
      if (editUserModal.hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeEditUserModal();
        return;
      }
      if (e.key === 'Tab') {
        const focusable = Array.from(editUserModal.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(el => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }
}

// --------------------------------------------------------------------------
// 15. APPLICATION BOOTSTRAP
// --------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  qlPopup.init();
  initEventListeners();

  if (currentUser) {
    routeUserToDashboard(currentUser);
  } else {
    showScreen('screen-login');
    switchAuthTab('signin');
  }
});
