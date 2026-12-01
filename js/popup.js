// Custom popup dialogs and toast notifications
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

