// Backend API calls (http://localhost:8080/api)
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

