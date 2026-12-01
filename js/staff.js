// Staff dashboard (FIFO queue)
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

