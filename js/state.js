// Local cache and saved login session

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

