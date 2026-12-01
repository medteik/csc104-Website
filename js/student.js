// Student dashboard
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

