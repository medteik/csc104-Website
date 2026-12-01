// QueueLess frontend logic

// App settings and status constants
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

