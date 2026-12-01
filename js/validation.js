// Input validation and text cleanup helpers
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

