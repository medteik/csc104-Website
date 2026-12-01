// Button lock helper and role check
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

// Screen switching and sidebar navigation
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

// Login, registration, and logout handlers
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

