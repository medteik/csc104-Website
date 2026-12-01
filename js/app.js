// Date and time formatting helpers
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

// Wire up button clicks and form events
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

// Start the app when the page loads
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
