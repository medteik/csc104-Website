// Admin dashboard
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

