/* Rollbook — front end (no build step, no dependencies) */

const LAST_CODE_KEY = 'rollbook:lastClassCode';
const MAX_STATUSES_CLIENT = 8;
const STATUS_NAMES_MAX = 24;
const STATUS_NAME_CHARACTERS = /^[\p{L}\p{N}\p{M} .,&'()\/#:+·–—_-]+$/u;
const DEFAULT_STATUSES = [
  { code: 'P', name: 'Present', weight: 0 },
  { code: 'L', name: 'Late', weight: 0 },
  { code: 'A', name: 'Absent', weight: 1 },
];
const KNOWN_TONES = { P: 'green', L: 'amber', A: 'red' };
const EXTRA_TONES = ['blue', 'violet', 'teal', 'brown', 'pink'];
const NAME_CHARACTERS = /^[\p{L}\p{M} .'’-]+$/u;
const HAS_LETTER = /\p{L}/u;
const PROFILE_CHARACTERS = /^[\p{L}\p{N}\p{M} .,&'()\/#:+·–—-]+$/u;
const STUDENT_NO_CHARACTERS = /^[\p{L}\p{N}._\/ -]+$/u;

const app = document.getElementById('app');
const headerActions = document.getElementById('header-actions');
const modalRoot = document.getElementById('modal-root');
const toastRegion = document.getElementById('toast-region');
const brandLink = document.getElementById('brand-link');

const state = {
  view: 'loading',
  loadError: '',
  authTab: 'create',
  data: null,
  tab: 'register',
  date: todayISO(),
  baseCounts: {},
  selections: {},
  savedSelections: {},
  drafts: {},
  focusAfterRender: null,
  studentView: null,
  studentToken: '',
  viewError: '',
};

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

const svg = (path, viewBox = '0 0 24 24') => `<svg viewBox="${viewBox}" fill="none" aria-hidden="true">${path}</svg>`;

const ICONS = {
  checkCircle: svg('<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M8 12.3l2.6 2.6L16.2 9" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'),
  copy: svg('<rect x="9" y="9" width="10" height="11" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M15 9V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  logout: svg('<path d="M10 5H6a2 2 0 00-2 2v10a2 2 0 002 2h4M14.5 8.5L18 12l-3.5 3.5M18 12H9" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'),
  users: svg('<circle cx="9" cy="8" r="3.2" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 19c.5-3 2.6-4.6 5.5-4.6s5 1.6 5.5 4.6M16 5.4a3.1 3.1 0 010 5.3M17.5 14.7c1.7.6 2.8 2 3 4.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  userPlus: svg('<circle cx="10" cy="8" r="3.3" stroke="currentColor" stroke-width="1.8"/><path d="M4 19.5c.5-3.2 2.8-5 6-5 1.2 0 2.3.3 3.2.8M18.5 13.5v6M15.5 16.5h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  calendar: svg('<rect x="3.5" y="5" width="17" height="15" rx="3" stroke="currentColor" stroke-width="1.8"/><path d="M8 3.5v3M16 3.5v3M3.5 10h17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  alert: svg('<path d="M10.3 4.6L2.8 17.5a2 2 0 001.7 3h15a2 2 0 001.7-3L13.7 4.6a2 2 0 00-3.4 0z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9v4.2M12 16.6v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  rate: svg('<path d="M4 18V6M4 18h16M7.5 14.5l3.5-4 3 2.5 4.5-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18.5" cy="7" r="1.6" fill="currentColor"/>'),
  clipboard: svg('<rect x="5" y="4.5" width="14" height="16" rx="3" stroke="currentColor" stroke-width="1.8"/><path d="M9 4.5v-.8A1.7 1.7 0 0110.7 2h2.6A1.7 1.7 0 0115 3.7v.8M8.5 10.5l2 2 4.5-4.5M8.5 16h7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
  sliders: svg('<path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="9" cy="7" r="2.1" fill="currentColor"/><circle cx="15" cy="12" r="2.1" fill="currentColor"/><circle cx="10.5" cy="17" r="2.1" fill="currentColor"/>'),
  plus: svg('<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  info: svg('<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v5M12 7.8v.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
  chevron: svg('<path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'),
  flag: svg('<path d="M6 21V4.5M6 4.5h10.5l-2 3.5 2 3.5H6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'),
  eye: svg('<path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.8" stroke="currentColor" stroke-width="1.8"/>'),
  external: svg('<path d="M13 5h6v6M19 5l-8 8M18 14v3.5a1.5 1.5 0 01-1.5 1.5h-10A1.5 1.5 0 015 17.5v-10A1.5 1.5 0 016.5 6H10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5" stroke="currentColor" stroke-width="1.8"/><path d="M8 10.5V8a4 4 0 018 0v2.5M12 14.5v2.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  download: svg('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'),
  trash: svg('<path d="M4.5 7h15M9.5 7V5.2A1.2 1.2 0 0110.7 4h2.6a1.2 1.2 0 011.2 1.2V7M6.5 7l.8 11.3a2 2 0 002 1.7h5.4a2 2 0 002-1.7L17.5 7M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
};

/* ------------------------------------------------------------------ */
/* Utilities                                                           */
/* ------------------------------------------------------------------ */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function cleanSpaces(value) {
  return String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').trim().replace(/\s+/g, ' ');
}

function charCount(value) {
  return [...value].length;
}

function displayName(student) {
  return `${student.firstName} ${student.lastName}`;
}

function statusList() {
  const list = state.data?.class?.statuses;
  return Array.isArray(list) && list.length ? list : DEFAULT_STATUSES;
}

function statusByCode(code, list = statusList()) {
  if (!code) return null;
  return list.find((item) => item.code === code) || null;
}

function statusTone(code, list = statusList()) {
  if (!code) return '';
  if (KNOWN_TONES[code]) return KNOWN_TONES[code];
  const customs = list.filter((item) => !KNOWN_TONES[item.code]);
  const index = customs.findIndex((item) => item.code === code);
  return EXTRA_TONES[(index < 0 ? 0 : index) % EXTRA_TONES.length];
}

function statusRuleShort(weight) {
  if (Number(weight) === 0) return 'No absence';
  if (Number(weight) === 0.5) return 'Half absence';
  return 'One absence';
}

function formatCount(value) {
  const rounded = Math.round(Number(value || 0) * 100) / 100;
  return String(rounded);
}

function emptyCounts() {
  const counts = {};
  for (const status of statusList()) counts[status.code] = 0;
  return counts;
}

function countsAbsence(counts) {
  let total = 0;
  for (const status of statusList()) total += (counts[status.code] || 0) * Number(status.weight || 0);
  return Math.round(total * 100) / 100;
}

function defaultPresentStatus() {
  const list = statusList();
  return list.find((item) => item.code === 'P')
    || list.find((item) => Number(item.weight) === 0)
    || list[0]
    || null;
}

function initials(student) {
  const first = Array.from(student.firstName || '')[0] || '';
  const last = Array.from(student.lastName || '')[0] || '';
  return `${first}${last}`.toUpperCase();
}

function avatarTone(id) {
  let sum = 0;
  for (const char of String(id)) sum = (sum + char.charCodeAt(0)) % 997;
  return sum % 6;
}

function toISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function todayISO() {
  return toISODate(new Date());
}

function parseISODate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function isValidISODateClient(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 2000 || year > 2100) return false;
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function formatLongDate(value) {
  return parseISODate(value).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatShortDate(value) {
  const date = parseISODate(value);
  const options = { month: 'short', day: 'numeric' };
  if (date.getFullYear() !== new Date().getFullYear()) options.year = 'numeric';
  return date.toLocaleDateString('en-US', options);
}

function getRememberedCode() {
  try {
    const value = localStorage.getItem(LAST_CODE_KEY) || '';
    return /^[A-Z0-9]{6}$/.test(value) ? value : '';
  } catch {
    return '';
  }
}

function rememberCode(code) {
  try {
    localStorage.setItem(LAST_CODE_KEY, code);
  } catch {
    /* Storage can be blocked; the class still works for this visit. */
  }
}

function forgetCode() {
  try {
    localStorage.removeItem(LAST_CODE_KEY);
  } catch {
    /* Storage can be blocked. */
  }
}

function resetToAuth(message) {
  state.view = 'auth';
  state.authTab = 'open';
  state.data = null;
  state.drafts = {};
  state.selections = {};
  state.savedSelections = {};
  state.baseCounts = {};
  state.tab = 'register';
  render();
  showToast(message || 'Your session ended. Open the class again with your password.', 'error');
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

class ApiError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields || {};
    this.handled = false;
  }
}

async function api(path, options = {}) {
  const headers = {};
  const init = {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0, {});
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const message = data.error || `The request failed (${response.status}). Try again.`;
    const error = new ApiError(message, response.status, data.fields || {});

    if (response.status === 401 && !options.authAttempt && state.view === 'dashboard') {
      resetToAuth(message);
      error.handled = true;
    }

    throw error;
  }

  return data;
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'is-error' : ''}`.trim();
  toast.textContent = message;
  toastRegion.appendChild(toast);
  while (toastRegion.children.length > 3) toastRegion.firstElementChild.remove();
  window.setTimeout(() => {
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 220);
  }, 4000);
}

/* ------------------------------------------------------------------ */
/* Clipboard                                                           */
/* ------------------------------------------------------------------ */

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* Fall back to a temporary text area. */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function copyClassCode() {
  if (!state.data) return;
  const code = state.data.class.code;
  const ok = await copyText(code);
  showToast(ok ? `Class code ${code} copied.` : `Class code: ${code}`, ok ? 'success' : 'error');
}

async function downloadCsv(url, fallbackName) {
  let response;
  try {
    response = await fetch(url, { credentials: 'same-origin' });
  } catch {
    showToast('Could not reach the server. Check your connection and try again.', 'error');
    return;
  }
  if (!response.ok) {
    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    const message = data.error || `The download failed (${response.status}). Try again.`;
    if (response.status === 401 && state.view === 'dashboard') resetToAuth(message);
    else showToast(message, 'error');
    return;
  }
  const blob = await response.blob();
  let filename = fallbackName;
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  if (match && match[1]) filename = match[1];
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 2000);
}

/* ------------------------------------------------------------------ */
/* Form helpers                                                        */
/* ------------------------------------------------------------------ */

function clearFormErrors(form) {
  if (!form) return;
  form.querySelectorAll('.field-error').forEach((el) => { el.textContent = ''; });
  form.querySelectorAll('.form-error').forEach((el) => { el.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((el) => { el.removeAttribute('aria-invalid'); });
}

function setFieldError(form, name, message) {
  const input = form.querySelector(`[data-field="${name}"]`);
  const error = form.querySelector(`[data-error-for="${name}"]`);
  if (error) error.textContent = message || '';
  if (input) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

function applyFieldErrors(form, fields) {
  let applied = false;
  for (const [name, message] of Object.entries(fields || {})) {
    if (form.querySelector(`[data-error-for="${name}"]`)) {
      setFieldError(form, name, message);
      applied = true;
    }
  }
  if (!applied && fields && Object.keys(fields).length) {
    const message = Object.values(fields)[0];
    const globalError = form.querySelector('.form-error');
    if (globalError) globalError.textContent = message;
  }
}

function showFormError(form, message) {
  const globalError = form.querySelector('.form-error');
  if (globalError) globalError.textContent = message;
}

function focusFirstInvalid(form) {
  const invalid = form.querySelector('[aria-invalid="true"]');
  if (invalid) invalid.focus();
}

function setBusy(button, busy, busyText, idleText) {
  if (!button || !button.isConnected) return;
  button.disabled = busy;
  button.textContent = busy ? busyText : idleText;
  if (busy) button.setAttribute('aria-busy', 'true');
  else button.removeAttribute('aria-busy');
}

function passwordProblemClient(password) {
  if (typeof password !== 'string' || password.length === 0) return 'Enter a password.';
  if (password.length < 8) return 'Use at least 8 characters.';
  if (password.length > 128) return 'Use 128 characters or fewer.';
  if (!HAS_LETTER.test(password) || !/\p{N}/u.test(password)) {
    return 'Include at least one letter and one number.';
  }
  return null;
}

function validateProfileFields(payload) {
  const fields = {};
  const className = cleanSpaces(payload.className);
  const teacher = cleanSpaces(payload.teacher);

  const classLength = charCount(className);
  if (classLength < 2 || classLength > 60) {
    fields.className = 'Enter a class name between 2 and 60 characters.';
  } else if (!PROFILE_CHARACTERS.test(className)) {
    fields.className = 'Use letters, numbers, and simple punctuation only.';
  }

  const teacherLength = charCount(teacher);
  if (teacherLength < 1 || teacherLength > 60) {
    fields.teacher = 'Enter the teacher’s name (60 characters or fewer).';
  } else if (/[\u0000-\u001F\u007F<>]/.test(teacher)) {
    fields.teacher = 'Use letters, numbers, and simple punctuation only.';
  }

  if (typeof payload.maxAbsences !== 'number' || !Number.isInteger(payload.maxAbsences)
    || payload.maxAbsences < 1 || payload.maxAbsences > 30) {
    fields.maxAbsences = 'Choose a whole-number limit from 1 to 30.';
  }

  return { fields, className, teacher };
}

function validateStudentFields(payload) {
  const fields = {};
  const firstName = cleanSpaces(payload.firstName);
  const lastName = cleanSpaces(payload.lastName);
  const studentNo = cleanSpaces(payload.studentNo);

  function checkName(value, label, key) {
    if (!value) {
      fields[key] = `Enter the student’s ${label}.`;
    } else if (charCount(value) > 40) {
      fields[key] = `Keep the ${label} to 40 characters or fewer.`;
    } else if (!NAME_CHARACTERS.test(value) || !HAS_LETTER.test(value)) {
      fields[key] = `Use letters, spaces, hyphens, or apostrophes in the ${label}.`;
    }
  }

  checkName(firstName, 'first name', 'firstName');
  checkName(lastName, 'last name', 'lastName');

  if (charCount(studentNo) > 20) {
    fields.studentNo = 'Keep the student number to 20 characters or fewer.';
  } else if (studentNo && !STUDENT_NO_CHARACTERS.test(studentNo)) {
    fields.studentNo = 'Use letters, numbers, dots, dashes, or slashes only.';
  }

  return { fields, firstName, lastName, studentNo };
}

function updatePasswordRules(form) {
  const main = form.querySelector('[data-password-main]');
  const list = form.querySelector('.password-rules');
  if (!main || !list) return;
  const confirm = form.querySelector('[data-password-confirm]');
  const value = main.value;
  const confirmValue = confirm ? confirm.value : '';
  const checks = {
    length: value.length >= 8,
    mix: HAS_LETTER.test(value) && /\p{N}/u.test(value),
    match: value.length > 0 && confirmValue === value,
  };
  list.querySelectorAll('[data-rule]').forEach((item) => {
    item.classList.toggle('met', Boolean(checks[item.dataset.rule]));
  });
}

function wirePasswordRules(form) {
  const main = form.querySelector('[data-password-main]');
  if (!main) return;
  const confirm = form.querySelector('[data-password-confirm]');
  [main, confirm].filter(Boolean).forEach((input) => {
    input.addEventListener('input', () => updatePasswordRules(form));
  });
  updatePasswordRules(form);
}

/* ------------------------------------------------------------------ */
/* Auth page                                                           */
/* ------------------------------------------------------------------ */

function heroPointsHtml() {
  const points = ['Present, late, or absent — plus your own marks', 'Absence limits that flag early', 'Private view-only links'];
  return points.map((point) => `<li>${ICONS.checkCircle}<span>${point}</span></li>`).join('');
}

function sampleRegisterHtml() {
  return `
    <div class="sample-register" aria-hidden="true">
      <div class="sample-head">
        <div>
          <span class="sample-kicker">Sample attendance</span>
          <strong>Grade 8 · Section B</strong>
        </div>
        <span class="sample-day">Today</span>
      </div>
      <div class="mini-row">
        <div class="mini-person">
          <span class="avatar avatar-0">AO</span>
          <div><strong>Amara Okafor</strong><small>1 of 5 absences</small></div>
        </div>
        <span class="mini-status status-p">P · Present</span>
      </div>
      <div class="mini-row">
        <div class="mini-person">
          <span class="avatar avatar-2">LM</span>
          <div><strong>Leo Martins</strong><small>0 of 5 absences</small></div>
        </div>
        <span class="mini-status status-l">L · Late</span>
      </div>
      <div class="mini-row">
        <div class="mini-person">
          <span class="avatar avatar-3">SC</span>
          <div><strong>Sofia Chen</strong><small>4 of 5 absences</small></div>
        </div>
        <span class="mini-status status-a">A · Absent</span>
      </div>
    </div>`;
}

function createFormHtml() {
  return `
    <div id="auth-panel-body" role="tabpanel" aria-labelledby="auth-tab-create">
      <form id="create-form" class="auth-form" novalidate>
        <div>
          <h2 class="form-heading" id="create-heading">Create your class profile</h2>
          <p class="form-intro">Set up class attendance in under a minute. You can add students next.</p>
        </div>
        <p class="form-error" id="create-form-error" role="alert"></p>

        <div class="field">
          <label for="create-class-name">Class name</label>
          <input class="input" id="create-class-name" name="className" type="text" maxlength="60" autocomplete="organization" placeholder="e.g. Grade 8 · Section B" data-field="className">
          <p class="field-error" data-error-for="className"></p>
        </div>

        <div class="field">
          <label for="create-code">Class code (optional)</label>
          <input class="input" id="create-code" name="code" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Leave blank for a random code" data-field="code">
          <p class="field-hint">Pick 6 letters or numbers (A–Z, 0–9), or leave it blank. You can change it later.</p>
          <p class="field-error" data-error-for="code"></p>
        </div>

        <div class="field-row">
          <div class="field">
            <label for="create-teacher">Teacher name</label>
            <input class="input" id="create-teacher" name="teacher" type="text" maxlength="60" autocomplete="name" placeholder="e.g. Ms. Rivera" data-field="teacher">
            <p class="field-error" data-error-for="teacher"></p>
          </div>
          <div class="field">
            <label for="create-limit">Absence limit</label>
            <input class="input" id="create-limit" name="maxAbsences" type="number" min="1" max="30" step="1" value="5" inputmode="numeric" data-field="maxAbsences">
            <p class="field-hint">Flag a student at this number.</p>
            <p class="field-error" data-error-for="maxAbsences"></p>
          </div>
        </div>

        <div class="field">
          <label for="create-password">Password</label>
          <div class="password-wrap">
            <input class="input" id="create-password" name="password" type="password" maxlength="128" autocomplete="new-password" placeholder="At least 8 characters" data-field="password" data-password-main>
            <button type="button" class="password-toggle" data-target="create-password" aria-label="Show password">Show</button>
          </div>
          <ul class="password-rules" aria-label="Password requirements">
            <li data-rule="length">8+ characters</li>
            <li data-rule="mix">A letter and a number</li>
            <li data-rule="match">Both passwords match</li>
          </ul>
          <p class="field-error" data-error-for="password"></p>
        </div>

        <div class="field">
          <label for="create-confirm">Confirm password</label>
          <div class="password-wrap">
            <input class="input" id="create-confirm" name="confirmPassword" type="password" maxlength="128" autocomplete="new-password" placeholder="Type it again" data-field="confirmPassword" data-password-confirm>
            <button type="button" class="password-toggle" data-target="create-confirm" aria-label="Show password">Show</button>
          </div>
          <p class="field-error" data-error-for="confirmPassword"></p>
        </div>

        <button type="submit" class="btn btn-primary btn-block" id="create-submit">Create class profile</button>
      </form>
    </div>`;
}

function openFormHtml() {
  const remembered = getRememberedCode();
  return `
    <div id="auth-panel-body" role="tabpanel" aria-labelledby="auth-tab-open">
      <form id="open-form" class="auth-form" novalidate>
        <div>
          <h2 class="form-heading" id="open-heading">Open your class attendance</h2>
          <p class="form-intro">Enter the class code and password to return to your roster.</p>
        </div>
        <p class="form-error" id="open-form-error" role="alert"></p>

        <div class="field">
          <label for="open-code">Class code</label>
          <input class="input" id="open-code" name="code" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="6-character code" value="${escapeHtml(remembered)}" data-field="code">
          <p class="field-hint">Ask the teacher who created the class for this code.</p>
          <p class="field-error" data-error-for="code"></p>
        </div>

        <div class="field">
          <label for="open-password">Password</label>
          <div class="password-wrap">
            <input class="input" id="open-password" name="password" type="password" maxlength="128" autocomplete="current-password" placeholder="Class password" data-field="password">
            <button type="button" class="password-toggle" data-target="open-password" aria-label="Show password">Show</button>
          </div>
          <p class="field-error" data-error-for="password"></p>
        </div>

        <button type="submit" class="btn btn-primary btn-block" id="open-submit">Open class</button>
      </form>
    </div>`;
}

function renderAuth() {
  const isCreate = state.authTab === 'create';
  app.innerHTML = `
    <main id="main" class="auth-page">
      <section class="auth-hero" aria-labelledby="hero-title">
        <div class="eyebrow"><span class="eyebrow-dot"></span>Attendance, without the spreadsheet</div>
        <h1 class="hero-title" id="hero-title">A simpler way to <em>take class attendance.</em></h1>
        <p class="hero-copy">Create a class, add your students, and mark attendance in seconds. Rollbook keeps count of absences, so you can step in early.</p>
        <ul class="hero-points">${heroPointsHtml()}</ul>
        ${sampleRegisterHtml()}
      </section>

      <section class="auth-panel" aria-label="Class access">
        <div class="auth-card">
          <div class="auth-tabs" role="tablist" aria-label="Class access options">
            <button type="button" role="tab" id="auth-tab-create" data-auth-tab="create" aria-selected="${isCreate}" aria-controls="auth-panel-body" tabindex="${isCreate ? '0' : '-1'}">Create a class</button>
            <button type="button" role="tab" id="auth-tab-open" data-auth-tab="open" aria-selected="${!isCreate}" aria-controls="auth-panel-body" tabindex="${!isCreate ? '0' : '-1'}">Open a class</button>
          </div>
          ${isCreate ? createFormHtml() : openFormHtml()}
        </div>
        <p class="auth-note">Your class attendance is stored online and protected by your class code and password. Each student can get a private view-only link.</p>
      </section>
    </main>`;
  bindAuthEvents();
}

function bindAuthEvents() {
  const tablist = app.querySelector('.auth-tabs');
  tablist.querySelectorAll('[data-auth-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      if (state.authTab === button.dataset.authTab) return;
      state.authTab = button.dataset.authTab;
      renderAuth();
      app.querySelector(`[data-auth-tab="${state.authTab}"]`)?.focus({ preventScroll: true });
    });
  });
  tablist.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    state.authTab = state.authTab === 'create' ? 'open' : 'create';
    renderAuth();
    app.querySelector(`[data-auth-tab="${state.authTab}"]`)?.focus({ preventScroll: true });
  });

  const createForm = document.getElementById('create-form');
  if (createForm) {
    wirePasswordRules(createForm);
    const createCode = createForm.querySelector('#create-code');
    createCode?.addEventListener('input', () => {
      createCode.value = createCode.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    });
    createForm.addEventListener('submit', handleCreateSubmit);
  }

  const openForm = document.getElementById('open-form');
  if (openForm) {
    const codeInput = openForm.querySelector('#open-code');
    codeInput.addEventListener('input', () => {
      codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    });
    openForm.addEventListener('submit', handleOpenSubmit);
  }
}

function enterDashboard(data, message) {
  state.data = data;
  state.view = 'dashboard';
  state.tab = 'register';
  state.date = todayISO();
  state.drafts = {};
  state.focusAfterRender = null;
  loadSelectionsForDate();
  render();
  showToast(message, 'success');
  window.scrollTo({ top: 0 });
}

async function handleCreateSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('#create-submit');
  clearFormErrors(form);

  const formData = new FormData(form);
  const raw = {
    className: String(formData.get('className') || ''),
    teacher: String(formData.get('teacher') || ''),
    maxAbsences: Number(formData.get('maxAbsences')),
    password: String(formData.get('password') || ''),
    confirmPassword: String(formData.get('confirmPassword') || ''),
    code: String(formData.get('code') || ''),
  };
  const customCode = raw.code.toUpperCase().replace(/[^A-Z0-9]/g, '');

  const { fields } = validateProfileFields(raw);
  const problem = passwordProblemClient(raw.password);
  if (problem) fields.password = problem;
  if (!raw.confirmPassword) fields.confirmPassword = 'Confirm your password.';
  else if (raw.password !== raw.confirmPassword) fields.confirmPassword = 'Passwords do not match.';
  if (customCode && customCode.length !== 6) fields.code = 'Use 6 letters or numbers (A–Z, 0–9).';

  if (Object.keys(fields).length) {
    for (const [name, message] of Object.entries(fields)) setFieldError(form, name, message);
    focusFirstInvalid(form);
    return;
  }

  const payload = {
    className: cleanSpaces(raw.className),
    teacher: cleanSpaces(raw.teacher),
    maxAbsences: raw.maxAbsences,
    password: raw.password,
    confirmPassword: raw.confirmPassword,
  };
  if (customCode) payload.code = customCode;

  setBusy(button, true, 'Creating class…', 'Create class profile');
  try {
    const data = await api('/classes', { method: 'POST', body: payload, authAttempt: true });
    rememberCode(data.class.code);
    enterDashboard(data, 'Class profile created. Add your students to begin.');
  } catch (error) {
    if (error.handled) return;
    if (error.fields && Object.keys(error.fields).length) applyFieldErrors(form, error.fields);
    else showFormError(form, error.message);
    focusFirstInvalid(form);
  } finally {
    setBusy(button, false, 'Creating class…', 'Create class profile');
  }
}

async function handleOpenSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('#open-submit');
  clearFormErrors(form);

  const formData = new FormData(form);
  const code = String(formData.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const password = String(formData.get('password') || '');
  const fields = {};
  if (code.length !== 6) fields.code = 'Enter the 6-character class code.';
  if (!password) fields.password = 'Enter the class password.';
  if (Object.keys(fields).length) {
    for (const [name, message] of Object.entries(fields)) setFieldError(form, name, message);
    focusFirstInvalid(form);
    return;
  }

  setBusy(button, true, 'Opening class…', 'Open class');
  try {
    const data = await api('/classes/join', {
      method: 'POST',
      body: { code, password },
      authAttempt: true,
    });
    rememberCode(data.class.code);
    enterDashboard(data, `Opened ${data.class.name}.`);
  } catch (error) {
    if (error.fields && Object.keys(error.fields).length) applyFieldErrors(form, error.fields);
    else showFormError(form, error.message);
    focusFirstInvalid(form);
  } finally {
    setBusy(button, false, 'Opening class…', 'Open class');
  }
}

/* ------------------------------------------------------------------ */
/* Header and top-level render                                         */
/* ------------------------------------------------------------------ */

function renderHeader() {
  if (state.view === 'dashboard' && state.data) {
    const cls = state.data.class;
    headerActions.innerHTML = `
      <button type="button" class="code-pill" id="copy-code-header" title="Copy class code">
        <span class="code-pill-label">Class code</span>
        <strong>${escapeHtml(cls.code)}</strong>
        ${ICONS.copy}
      </button>
      <button type="button" class="btn btn-ghost btn-sm" id="logout-btn">${ICONS.logout}<span>Sign out</span></button>`;
    document.getElementById('copy-code-header')?.addEventListener('click', copyClassCode);
    document.getElementById('logout-btn')?.addEventListener('click', handleLogout);
  } else if (state.view === 'auth') {
    headerActions.innerHTML = '<span class="header-note">A calm class attendance tool for busy classrooms</span>';
  } else if (state.view === 'student') {
    headerActions.innerHTML = '<span class="header-note">View-only student record</span>';
  } else {
    headerActions.innerHTML = '';
  }
}

function render() {
  renderHeader();
  if (state.view === 'error') {
    renderError();
    return;
  }
  if (state.view === 'auth') {
    renderAuth();
    return;
  }
  if (state.view === 'dashboard') {
    renderDashboard();
    return;
  }
  if (state.view === 'student') {
    renderStudentView();
    return;
  }
  if (state.view === 'viewError') {
    renderViewError();
  }
}

function renderError() {
  app.innerHTML = `
    <main id="main" class="loading-screen error-screen">
      <div class="empty-icon" aria-hidden="true">${ICONS.alert}</div>
      <h1 class="section-title">Rollbook could not open</h1>
      <p class="section-sub">${escapeHtml(state.loadError || 'Something went wrong. Try again.')}</p>
      <button type="button" class="btn btn-primary" id="retry-load">Try again</button>
    </main>`;
  document.getElementById('retry-load')?.addEventListener('click', boot);
}

async function boot() {
  state.view = 'loading';
  state.loadError = '';
  app.innerHTML = `
    <main id="main" class="loading-screen">
      <div class="loading-mark" aria-hidden="true"></div>
      <p>Opening Rollbook…</p>
    </main>`;
  renderHeader();
  try {
    const data = await api('/class');
    state.data = data;
    state.view = 'dashboard';
    state.tab = 'register';
    state.date = todayISO();
    state.drafts = {};
    loadSelectionsForDate();
    render();
  } catch (error) {
    if (error.status === 401) {
      state.view = 'auth';
      state.authTab = getRememberedCode() ? 'open' : 'create';
      state.data = null;
      render();
    } else {
      state.view = 'error';
      state.loadError = error.message;
      render();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Attendance state helpers                                            */
/* ------------------------------------------------------------------ */

function loadSelectionsForDate() {
  if (!state.data) return;
  const students = state.data.students;
  const base = {};
  for (const student of students) base[student.id] = emptyCounts();

  const saved = {};
  for (const record of state.data.attendance) {
    if (!base[record.studentId]) continue;
    if (!Object.prototype.hasOwnProperty.call(base[record.studentId], record.status)) continue;
    if (record.date === state.date) saved[record.studentId] = record.status;
    else base[record.studentId][record.status] += 1;
  }

  state.baseCounts = base;
  state.savedSelections = saved;
  const draft = state.drafts[state.date];
  const next = {};
  for (const student of students) {
    const value = draft && statusByCode(draft[student.id]) ? draft[student.id] : saved[student.id];
    if (value) next[student.id] = value;
  }
  state.selections = next;
  if (draft && !isDirty()) delete state.drafts[state.date];
}

function getCounts(studentId) {
  const base = state.baseCounts[studentId] || emptyCounts();
  const counts = { ...base };
  const status = state.selections[studentId];
  if (status && Object.prototype.hasOwnProperty.call(counts, status)) counts[status] += 1;
  return counts;
}

function fullCountsByStudent() {
  const map = {};
  for (const student of state.data.students) map[student.id] = emptyCounts();
  for (const record of state.data.attendance) {
    if (map[record.studentId] && Object.prototype.hasOwnProperty.call(map[record.studentId], record.status)) {
      map[record.studentId][record.status] += 1;
    }
  }
  return map;
}

function isDirty() {
  if (!state.data) return false;
  return state.data.students.some((student) => (state.selections[student.id] || '') !== (state.savedSelections[student.id] || ''));
}

function hasSavedForDate() {
  return Object.keys(state.savedSelections).length > 0;
}

function saveStateInfo() {
  if (isDirty()) return { text: 'Unsaved changes', cls: 'is-dirty' };
  if (hasSavedForDate()) return { text: 'Attendance saved', cls: 'is-saved' };
  return { text: 'No attendance yet', cls: '' };
}

function absenceInfo(studentId) {
  const max = state.data.class.maxAbsences;
  const count = countsAbsence(getCounts(studentId));
  const noun = max === 1 ? 'absence' : 'absences';
  if (count > max) return { className: 'is-over', text: `${formatCount(count)} of ${max} · Over limit` };
  if (count === max) return { className: 'is-limit', text: `${formatCount(count)} of ${max} · At limit` };
  if (count > 0 && count < max && count >= max - 1) {
    return { className: 'is-near', text: `${formatCount(count)} of ${max} ${noun}` };
  }
  return { className: '', text: `${formatCount(count)} of ${max} ${noun}` };
}

function computeStats(useSelections = state.tab === 'register') {
  const students = state.data.students;
  const countsMap = useSelections ? Object.fromEntries(students.map((student) => [student.id, getCounts(student.id)])) : fullCountsByStudent();
  const max = state.data.class.maxAbsences;
  const statuses = statusList();
  let flagged = 0;
  let totalMarks = 0;
  let absenceWeight = 0;

  for (const counts of Object.values(countsMap)) {
    const absent = countsAbsence(counts);
    if (absent >= max) flagged += 1;
    for (const status of statuses) {
      const marks = counts[status.code] || 0;
      totalMarks += marks;
      absenceWeight += marks * Number(status.weight || 0);
    }
  }

  const rate = totalMarks
    ? `${Math.round(((totalMarks - absenceWeight) / totalMarks) * 100)}%`
    : '—';
  return {
    total: students.length,
    flagged,
    flaggedNote: flagged
      ? `${flagged} of ${students.length} student${students.length === 1 ? '' : 's'} flagged`
      : 'Everyone under the limit',
    rate,
    rateNote: totalMarks ? `${totalMarks} mark${totalMarks === 1 ? '' : 's'} recorded` : 'No marks yet',
    totalMarks,
  };
}

async function refreshData() {
  if (state.data && isDirty()) state.drafts[state.date] = { ...state.selections };
  const data = await api('/class');
  state.data = data;
  const today = todayISO();
  if (!isValidISODateClient(state.date) || state.date > today) state.date = today;
  loadSelectionsForDate();
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

function renderDashboard() {
  const cls = state.data.class;
  const students = state.data.students;
  const stats = computeStats();
  const daysCount = new Set(state.data.attendance.map((record) => record.date)).size;
  const studentCount = students.length;

  app.innerHTML = `
    <main id="main" class="dashboard">
      <section class="dash-hero">
        <div>
          <div class="eyebrow"><span class="eyebrow-dot"></span>Class attendance</div>
          <h1>${escapeHtml(cls.name)}</h1>
          <p class="dash-sub">
            <span>Teacher: <strong>${escapeHtml(cls.teacher)}</strong></span>
            <span class="dash-sep" aria-hidden="true">·</span>
            <span>Code: <strong class="inline-code">${escapeHtml(cls.code)}</strong></span>
          </p>
        </div>
        <div class="rule-card">
          <span class="rule-icon" aria-hidden="true">${ICONS.flag}</span>
          <div>
            <span class="rule-label">Absence rule</span>
            <strong>Flag at ${cls.maxAbsences} absence${cls.maxAbsences === 1 ? '' : 's'}</strong>
            <small>Per student, across all recorded days.</small>
          </div>
        </div>
      </section>

      <section class="stats-grid" aria-label="Class summary">
        ${statsCardsHtml(stats, daysCount)}
      </section>

      <section class="workspace-card" aria-label="Class workspace">
        <div class="workspace-head">
          <div class="tabs" role="tablist" aria-label="Class workspace tabs">
            ${tabButtonHtml('register', 'Class attendance', ICONS.clipboard)}
            ${tabButtonHtml('students', 'Students', ICONS.users)}
            ${tabButtonHtml('settings', 'Class settings', ICONS.sliders)}
          </div>
          <span class="workspace-head-note">${studentCount} student${studentCount === 1 ? '' : 's'} on the roster</span>
        </div>
        <div id="tab-content" role="tabpanel" aria-labelledby="tab-${state.tab}">
          ${tabContentHtml()}
        </div>
      </section>
    </main>`;

  bindDashboardEvents();
  applyFocusAfterRender();
}

function statsCardsHtml(stats, daysCount) {
  return `
    <div class="stat-card">
      <span class="stat-icon tone-green" aria-hidden="true">${ICONS.users}</span>
      <div class="stat-body">
        <span class="stat-label">Students</span>
        <span class="stat-value" id="stat-students-value">${stats.total}</span>
        <span class="stat-note">On the roster</span>
      </div>
    </div>
    <div class="stat-card">
      <span class="stat-icon tone-amber" aria-hidden="true">${ICONS.calendar}</span>
      <div class="stat-body">
        <span class="stat-label">Days recorded</span>
        <span class="stat-value">${daysCount}</span>
        <span class="stat-note">Attendance saved</span>
      </div>
    </div>
    <div class="stat-card">
      <span class="stat-icon tone-red" aria-hidden="true">${ICONS.alert}</span>
      <div class="stat-body">
        <span class="stat-label">At absence limit</span>
        <span class="stat-value" id="stat-flagged-value">${stats.flagged}</span>
        <span class="stat-note" id="stat-flagged-note">${escapeHtml(stats.flaggedNote)}</span>
      </div>
    </div>
    <div class="stat-card" title="Attendance rate uses each option’s absence rule.">
      <span class="stat-icon tone-blue" aria-hidden="true">${ICONS.rate}</span>
      <div class="stat-body">
        <span class="stat-label">Attendance rate</span>
        <span class="stat-value" id="stat-rate-value">${escapeHtml(stats.rate)}</span>
        <span class="stat-note" id="stat-rate-note">${escapeHtml(stats.rateNote)}</span>
      </div>
    </div>`;
}

function tabButtonHtml(tab, label, icon) {
  const active = state.tab === tab;
  return `<button type="button" class="tab-btn ${active ? 'is-active' : ''}" role="tab" id="tab-${tab}" data-tab="${tab}" aria-selected="${active}" aria-controls="tab-content" tabindex="${active ? '0' : '-1'}">${icon}<span>${label}</span></button>`;
}

function tabContentHtml() {
  if (state.tab === 'students') return studentsTabHtml();
  if (state.tab === 'settings') return settingsTabHtml();
  return registerTabHtml();
}

function bindDashboardEvents() {
  app.querySelectorAll('.tab-btn').forEach((button) => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });
  app.querySelector('.tabs')?.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const order = ['register', 'students', 'settings'];
    let index = order.indexOf(state.tab);
    index = (index + (event.key === 'ArrowRight' ? 1 : -1) + order.length) % order.length;
    state.tab = order[index];
    state.focusAfterRender = 'tab';
    render();
  });

  if (state.tab === 'students') bindStudentsEvents();
  else if (state.tab === 'settings') bindSettingsEvents();
  else bindRegisterEvents();
}

function switchTab(tab) {
  if (state.tab === tab) return;
  state.tab = tab;
  state.focusAfterRender = 'tab';
  render();
}

function applyFocusAfterRender() {
  const target = state.focusAfterRender;
  state.focusAfterRender = null;
  if (!target) return;

  if (target === 'add-first') {
    const input = document.getElementById('add-first-name');
    if (input) {
      input.focus();
      input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return;
  }
  if (target === 'register-date') {
    document.getElementById('register-date')?.focus({ preventScroll: true });
    return;
  }
  if (target === 'tab') {
    app.querySelector('.tab-btn.is-active')?.focus({ preventScroll: true });
  }
}

async function handleLogout() {
  try {
    await api('/logout', { method: 'POST' });
  } catch (error) {
    if (error.handled) return;
  }
  state.data = null;
  state.view = 'auth';
  state.authTab = 'open';
  state.drafts = {};
  state.selections = {};
  state.savedSelections = {};
  state.baseCounts = {};
  state.tab = 'register';
  render();
  showToast('You are signed out.', 'success');
  window.scrollTo({ top: 0 });
}

/* ------------------------------------------------------------------ */
/* Register tab                                                        */
/* ------------------------------------------------------------------ */

function registerTabHtml() {
  const students = state.data.students;
  if (!students.length) {
    return `
      <div class="register-top">
        <div>
          <h2 class="section-title">Take attendance</h2>
          <p class="section-sub">${escapeHtml(formatLongDate(state.date))}</p>
        </div>
      </div>
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">${ICONS.userPlus}</div>
        <h3>Your class attendance is ready</h3>
        <p>Add your first student to start taking attendance. You can set names, student numbers, and view-only links in the Students tab.</p>
        <button type="button" class="btn btn-primary" id="empty-add-students">${ICONS.plus}Add your first student</button>
      </div>`;
  }

  const today = todayISO();
  const savedDates = [...new Set(state.data.attendance.map((record) => record.date))].sort().reverse();
  const recent = savedDates.slice(0, 5);
  const info = saveStateInfo();
  const dirty = isDirty();

  return `
    <div class="register-top">
      <div>
        <h2 class="section-title">Take attendance</h2>
        <p class="section-sub">${escapeHtml(formatLongDate(state.date))}</p>
      </div>
      <div class="register-tools">
        <label class="date-field" for="register-date">
          <span>Date</span>
          <input type="date" class="date-input" id="register-date" value="${state.date}" max="${today}" min="2000-01-01">
        </label>
        <button type="button" class="btn btn-ghost btn-sm" id="today-btn" ${state.date === today ? 'disabled' : ''}>Today</button>
        <button type="button" class="btn btn-ghost btn-sm" id="export-class-register" title="Download the class attendance as a CSV file">${ICONS.download}<span>Export CSV</span></button>
      </div>
    </div>

    <div class="register-subbar">
      <div class="recent-dates">
        ${recent.length ? `<span class="recent-label">Saved days</span>${recent.map((date) => `<button type="button" class="date-chip ${date === state.date ? 'is-current' : ''}" data-date="${date}">${escapeHtml(formatShortDate(date))}</button>`).join('')}` : ''}
      </div>
      <span class="save-state ${info.cls}" id="save-state" aria-live="polite">${info.text}</span>
    </div>

    ${limitAlertHtml()}

    <form id="attendance-form" novalidate>
      <div class="register-list" id="register-list">
        ${students.map(studentRowHtml).join('')}
      </div>
      <p class="form-error register-error" id="register-error" role="alert"></p>
      <div class="register-footer">
        <div class="status-legend" aria-label="Status key">
          ${statusList().map((item) => `<span class="legend-item"><span class="legend-dot" data-tone="${statusTone(item.code)}"></span>${escapeHtml(item.code)} · ${escapeHtml(item.name)}</span>`).join('')}
        </div>
        <div class="footer-actions">
          <button type="button" class="btn btn-ghost btn-sm" id="reset-register" ${dirty ? '' : 'disabled'}>Reset</button>
          <button type="button" class="btn btn-soft btn-sm" id="mark-all-present">${escapeHtml(markAllLabel())}</button>
          <button type="submit" class="btn btn-primary" id="save-attendance" ${dirty ? '' : 'disabled'}>Save attendance</button>
        </div>
      </div>
    </form>`;
}

function markAllLabel() {
  const target = defaultPresentStatus();
  return target ? `Mark all ${target.name.toLowerCase()}` : 'Mark all present';
}

function studentRowHtml(student) {
  const status = state.selections[student.id] || '';
  const chip = absenceInfo(student.id);
  return `
    <div class="student-row" data-row="${student.id}">
      <span class="avatar avatar-${avatarTone(student.id)}" aria-hidden="true">${escapeHtml(initials(student))}</span>
      <div class="student-meta">
        <div class="student-name">${escapeHtml(displayName(student))}</div>
        <div class="student-sub">${student.studentNo ? `Student no. ${escapeHtml(student.studentNo)}` : 'Student'}</div>
      </div>
      <span class="absence-chip ${chip.className}" data-absence-chip="${student.id}">${escapeHtml(chip.text)}</span>
      <div class="status-wrap"${status ? ` data-tone="${statusTone(status)}"` : ''}>
        <select class="status-select" data-student-id="${student.id}" aria-label="Attendance for ${escapeHtml(displayName(student))}">
          <option value="">Select status…</option>
          ${statusList().map((item) => `<option value="${item.code}" ${status === item.code ? 'selected' : ''}>${escapeHtml(item.code)} — ${escapeHtml(item.name)}</option>`).join('')}
        </select>
        <span class="select-chevron" aria-hidden="true">${ICONS.chevron}</span>
      </div>
    </div>`;
}

function limitAlertInfo() {
  const max = state.data.class.maxAbsences;
  const items = [];
  let anyOver = false;
  for (const student of state.data.students) {
    const count = countsAbsence(getCounts(student.id));
    if (count >= max) {
      if (count > max) anyOver = true;
      items.push({ name: displayName(student), count, over: count > max });
    }
  }
  if (!items.length) return { hidden: true, severity: 'at', title: '', html: '' };
  const html = items.map((item) => `<span class="alert-person">${escapeHtml(item.name)}: <strong>${formatCount(item.count)} of ${max}</strong>${item.over ? ' (over limit)' : ''}</span>`).join(' · ');
  return {
    hidden: false,
    severity: anyOver ? 'over' : 'at',
    title: anyOver ? 'Absence limit exceeded' : 'Absence limit reached',
    html,
  };
}

function limitAlertHtml() {
  const info = limitAlertInfo();
  return `
    <div class="alert-banner ${info.severity === 'over' ? 'is-over' : ''}" id="limit-alert" role="status" ${info.hidden ? 'hidden' : ''}>
      <span class="alert-icon" aria-hidden="true">${ICONS.alert}</span>
      <div>
        <strong id="limit-alert-title">${escapeHtml(info.title)}</strong>
        <p id="limit-alert-text">${info.html}</p>
      </div>
    </div>`;
}

function updateLimitAlert() {
  const el = document.getElementById('limit-alert');
  if (!el) return;
  const info = limitAlertInfo();
  el.hidden = info.hidden;
  el.classList.toggle('is-over', info.severity === 'over');
  const title = document.getElementById('limit-alert-title');
  const text = document.getElementById('limit-alert-text');
  if (title) title.textContent = info.title;
  if (text) text.innerHTML = info.html;
}

function updateLiveStats() {
  if (state.tab !== 'register' || !state.data) return;
  const stats = computeStats(true);
  const flaggedValue = document.getElementById('stat-flagged-value');
  const flaggedNote = document.getElementById('stat-flagged-note');
  const rateValue = document.getElementById('stat-rate-value');
  const rateNote = document.getElementById('stat-rate-note');
  if (flaggedValue) flaggedValue.textContent = String(stats.flagged);
  if (flaggedNote) flaggedNote.textContent = stats.flaggedNote;
  if (rateValue) rateValue.textContent = stats.rate;
  if (rateNote) rateNote.textContent = stats.rateNote;
}

function updateSaveStateDom() {
  const info = saveStateInfo();
  const el = document.getElementById('save-state');
  if (el) {
    el.className = `save-state ${info.cls}`.trim();
    el.textContent = info.text;
  }
  const dirty = isDirty();
  const saveButton = document.getElementById('save-attendance');
  if (saveButton && saveButton.dataset.busy !== 'true') saveButton.disabled = !dirty;
  const resetButton = document.getElementById('reset-register');
  if (resetButton) resetButton.disabled = !dirty;
}

function syncRegisterDom() {
  if (state.tab !== 'register') return;
  const form = document.getElementById('attendance-form');
  if (!form) return;

  form.querySelectorAll('.status-select').forEach((select) => {
    const id = select.dataset.studentId;
    const value = state.selections[id] || '';
    select.value = value;
    const wrap = select.closest('.status-wrap');
    if (wrap) {
      const tone = statusTone(value);
      if (tone) wrap.dataset.tone = tone;
      else delete wrap.dataset.tone;
    }
    if (value) select.closest('.student-row')?.classList.remove('missing');
  });

  form.querySelectorAll('[data-absence-chip]').forEach((chip) => {
    const info = absenceInfo(chip.dataset.absenceChip);
    chip.className = ['absence-chip', info.className].filter(Boolean).join(' ');
    chip.textContent = info.text;
  });

  if (!form.querySelector('.student-row.missing')) {
    const errorEl = document.getElementById('register-error');
    if (errorEl) errorEl.textContent = '';
  }

  if (isDirty()) state.drafts[state.date] = { ...state.selections };
  else delete state.drafts[state.date];

  updateLimitAlert();
  updateLiveStats();
  updateSaveStateDom();
}

function bindRegisterEvents() {
  const dateInput = document.getElementById('register-date');
  dateInput?.addEventListener('change', () => {
    const value = dateInput.value;
    const today = todayISO();
    if (!isValidISODateClient(value) || value > today) {
      dateInput.value = state.date;
      showToast('Choose today or an earlier date.', 'error');
      return;
    }
    if (value === state.date) return;
    state.date = value;
    loadSelectionsForDate();
    state.focusAfterRender = 'register-date';
    render();
  });

  document.getElementById('today-btn')?.addEventListener('click', () => {
    const today = todayISO();
    if (state.date === today) return;
    state.date = today;
    loadSelectionsForDate();
    state.focusAfterRender = 'register-date';
    render();
  });

  document.querySelectorAll('.date-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const value = chip.dataset.date;
      if (!isValidISODateClient(value) || value > todayISO() || value === state.date) return;
      state.date = value;
      loadSelectionsForDate();
      state.focusAfterRender = 'register-date';
      render();
    });
  });

  document.querySelectorAll('.status-select').forEach((select) => {
    select.addEventListener('change', () => {
      const id = select.dataset.studentId;
      if (statusByCode(select.value)) state.selections[id] = select.value;
      else delete state.selections[id];
      syncRegisterDom();
    });
  });

  document.getElementById('mark-all-present')?.addEventListener('click', () => {
    const target = defaultPresentStatus();
    if (!target) return;
    for (const student of state.data.students) state.selections[student.id] = target.code;
    syncRegisterDom();
  });

  document.getElementById('reset-register')?.addEventListener('click', () => {
    const form = document.getElementById('attendance-form');
    form?.querySelectorAll('.student-row.missing').forEach((row) => row.classList.remove('missing'));
    state.selections = { ...state.savedSelections };
    syncRegisterDom();
  });

  document.getElementById('attendance-form')?.addEventListener('submit', handleSaveAttendance);

  document.getElementById('empty-add-students')?.addEventListener('click', () => {
    state.tab = 'students';
    state.focusAfterRender = 'add-first';
    render();
  });

  document.getElementById('export-class-register')?.addEventListener('click', () => {
    downloadCsv('/api/class/export.csv', 'rollbook-class.csv');
  });
}

async function handleSaveAttendance(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const students = state.data.students;
  const errorEl = document.getElementById('register-error');
  if (errorEl) errorEl.textContent = '';

  const missing = students.filter((student) => !statusByCode(state.selections[student.id]));
  form.querySelectorAll('.student-row').forEach((row) => {
    row.classList.toggle('missing', !statusByCode(state.selections[row.dataset.row]));
  });

  if (missing.length) {
    if (errorEl) {
      errorEl.textContent = `Choose a status for ${missing.length} student${missing.length === 1 ? '' : 's'} before saving.`;
    }
    form.querySelector(`.status-select[data-student-id="${missing[0].id}"]`)?.focus();
    return;
  }
  if (!isDirty()) return;

  const button = document.getElementById('save-attendance');
  const resetButton = document.getElementById('reset-register');
  const originalText = button ? button.textContent : 'Save attendance';
  if (button) {
    button.dataset.busy = 'true';
    button.disabled = true;
    button.textContent = 'Saving…';
  }
  if (resetButton) resetButton.disabled = true;

  try {
    const records = students.map((student) => ({ studentId: student.id, status: state.selections[student.id] }));
    await api('/attendance', { method: 'PUT', body: { date: state.date, records } });
    delete state.drafts[state.date];
    await refreshData();
    state.focusAfterRender = 'tab';
    render();
    showToast(`Attendance saved for ${formatShortDate(state.date)}.`, 'success');
  } catch (error) {
    if (error.handled) return;
    if (button) {
      delete button.dataset.busy;
      button.disabled = false;
      button.textContent = originalText;
    }
    if (errorEl) errorEl.textContent = error.message;
    updateSaveStateDom();
    showToast(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/* Students tab                                                        */
/* ------------------------------------------------------------------ */

function studentFieldsHtml(prefix, values = {}) {
  return `
    <div class="field">
      <label for="${prefix}-first-name">First name</label>
      <input class="input" id="${prefix}-first-name" name="firstName" type="text" maxlength="40" autocomplete="off" placeholder="e.g. Amara" value="${escapeHtml(values.firstName || '')}" data-field="firstName">
      <p class="field-error" data-error-for="firstName"></p>
    </div>
    <div class="field">
      <label for="${prefix}-last-name">Last name</label>
      <input class="input" id="${prefix}-last-name" name="lastName" type="text" maxlength="40" autocomplete="off" placeholder="e.g. Okafor" value="${escapeHtml(values.lastName || '')}" data-field="lastName">
      <p class="field-error" data-error-for="lastName"></p>
    </div>
    <div class="field">
      <label for="${prefix}-student-no">Student number <span class="field-label-optional">Optional</span></label>
      <input class="input" id="${prefix}-student-no" name="studentNo" type="text" maxlength="20" autocomplete="off" placeholder="e.g. 1024" value="${escapeHtml(values.studentNo || '')}" data-field="studentNo">
      <p class="field-error" data-error-for="studentNo"></p>
    </div>`;
}

function standingInfo(absent, max) {
  const pct = max > 0 ? Math.min(100, Math.round((absent / max) * 100)) : 0;
  const value = formatCount(absent);
  if (absent > max) {
    return { cls: 'is-over', fill: 'is-over', width: '100%', label: 'Over limit', detail: `${value} of ${max}` };
  }
  if (absent === max) {
    return { cls: 'is-limit', fill: 'is-limit', width: '100%', label: 'At limit', detail: `${value} of ${max}` };
  }
  if (absent > 0 && absent < max && absent >= max - 1) {
    return { cls: 'is-near', fill: 'is-near', width: `${pct}%`, label: 'Near limit', detail: `${value} of ${max}` };
  }
  return { cls: '', fill: '', width: `${pct}%`, label: 'Within limit', detail: `${value} of ${max}` };
}

function studentsTabHtml() {
  const students = state.data.students;
  const max = state.data.class.maxAbsences;
  const statuses = statusList();
  const counts = fullCountsByStudent();

  const rows = students.map((student) => {
    const c = counts[student.id];
    const absent = countsAbsence(c);
    const info = standingInfo(absent, max);
    return `
      <tr>
        <td>
          <div class="roster-student">
            <span class="avatar avatar-sm avatar-${avatarTone(student.id)}" aria-hidden="true">${escapeHtml(initials(student))}</span>
            <span class="roster-student-name">${escapeHtml(displayName(student))}</span>
          </div>
        </td>
        <td>${student.studentNo ? escapeHtml(student.studentNo) : '—'}</td>
        ${statuses.map((item) => `<td class="num" data-tone="${statusTone(item.code)}">${c[item.code] || 0}</td>`).join('')}
        <td>
          <div class="standing ${info.cls}">
            <div class="standing-label"><span>${info.label}</span><span class="standing-detail">${info.detail}</span></div>
            <div class="meter" role="img" aria-label="${formatCount(absent)} of ${max} absences for ${escapeHtml(displayName(student))}">
              <span class="meter-fill ${info.fill}" style="width:${info.width}"></span>
            </div>
          </div>
        </td>
        <td>
          <div class="roster-actions">
            <button type="button" class="text-button" data-action="csv" data-id="${student.id}">CSV</button>
            <button type="button" class="text-button" data-action="view-link" data-id="${student.id}">View link</button>
            <button type="button" class="text-button" data-action="edit" data-id="${student.id}">Edit</button>
            <button type="button" class="text-button is-danger" data-action="remove" data-id="${student.id}">Remove</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  return `
    <div class="tab-intro tab-intro-split">
      <div>
        <h2 class="section-title">Students</h2>
        <p class="section-sub">Add your class list and watch absence totals. Students are flagged when absences reach <strong>${max}</strong>. Each student also has a private view-only link.</p>
      </div>
      <button type="button" class="btn btn-ghost btn-sm" id="export-class-students" title="Download the class attendance as a CSV file">${ICONS.download}<span>Export class CSV</span></button>
    </div>

    <div class="add-student-card">
      <p class="add-student-card-title">Add a student</p>
      <form id="add-student-form" class="add-student-form" novalidate>
        <p class="form-error" role="alert"></p>
        ${studentFieldsHtml('add')}
        <button type="submit" class="btn btn-primary" id="add-student-btn">${ICONS.plus}Add student</button>
      </form>
    </div>

    <div class="roster-wrap">
      ${students.length ? `
        <table class="roster-table">
          <thead>
            <tr>
              <th scope="col">Student</th>
              <th scope="col">Student no.</th>
              ${statuses.map((item) => `<th scope="col" class="num">${escapeHtml(item.name)}</th>`).join('')}
              <th scope="col">Standing</th>
              <th scope="col" class="actions-head">Actions</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : '<p class="roster-empty">No students yet. Use the form above to add the first student.</p>'}
    </div>`;
}

function bindStudentsEvents() {
  const form = document.getElementById('add-student-form');
  form?.addEventListener('submit', handleAddStudent);

  document.getElementById('export-class-students')?.addEventListener('click', () => {
    downloadCsv('/api/class/export.csv', 'rollbook-class.csv');
  });

  document.querySelector('.roster-table')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const student = state.data.students.find((item) => item.id === button.dataset.id);
    if (!student) return;
    if (button.dataset.action === 'csv') downloadCsv(`/api/students/${student.id}/export.csv`, 'student-attendance.csv');
    else if (button.dataset.action === 'view-link') openViewLinkModal(student);
    else if (button.dataset.action === 'edit') openEditStudentModal(student);
    else if (button.dataset.action === 'remove') openRemoveStudentModal(student);
  });
}

async function handleAddStudent(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('#add-student-btn');
  clearFormErrors(form);

  const formData = new FormData(form);
  const raw = {
    firstName: String(formData.get('firstName') || ''),
    lastName: String(formData.get('lastName') || ''),
    studentNo: String(formData.get('studentNo') || ''),
  };
  const { fields, firstName, lastName } = validateStudentFields(raw);
  if (Object.keys(fields).length) {
    for (const [name, message] of Object.entries(fields)) setFieldError(form, name, message);
    focusFirstInvalid(form);
    return;
  }

  const payload = { firstName, lastName, studentNo: cleanSpaces(raw.studentNo) };
  setBusy(button, true, 'Adding…', 'Add student');
  try {
    await api('/students', { method: 'POST', body: payload });
    await refreshData();
    state.tab = 'students';
    state.focusAfterRender = 'add-first';
    render();
    showToast(`${firstName} added to the roster.`, 'success');
  } catch (error) {
    if (error.handled) return;
    if (error.fields && Object.keys(error.fields).length) applyFieldErrors(form, error.fields);
    else showFormError(form, error.message);
    focusFirstInvalid(form);
  } finally {
    setBusy(button, false, 'Adding…', 'Add student');
  }
}

/* ------------------------------------------------------------------ */
/* Modal helpers                                                       */
/* ------------------------------------------------------------------ */

function openModal(html, setup) {
  modalRoot.innerHTML = `<dialog class="modal" id="app-modal" aria-labelledby="modal-title">${html}</dialog>`;
  const dialog = document.getElementById('app-modal');
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (dialog.isConnected) dialog.remove();
  });
  dialog.showModal();
  dialog.querySelectorAll('[data-close-modal]').forEach((button) => {
    button.addEventListener('click', () => dialog.close());
  });
  if (setup) setup(dialog);
}

function openEditStudentModal(student) {
  const html = `
    <div class="modal-inner">
      <div class="modal-head">
        <div>
          <span class="card-kicker">Student profile</span>
          <h2 id="modal-title">Edit student</h2>
        </div>
        <button type="button" class="modal-close" data-close-modal aria-label="Close">×</button>
      </div>
      <form id="edit-student-form" class="modal-form" novalidate>
        <p class="form-error" role="alert"></p>
        ${studentFieldsHtml('edit', student)}
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary" id="edit-student-save">Save changes</button>
        </div>
      </form>
    </div>`;

  openModal(html, (dialog) => {
    const form = dialog.querySelector('#edit-student-form');
    const button = dialog.querySelector('#edit-student-save');
    form.querySelector('[data-field="firstName"]')?.focus({ preventScroll: true });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormErrors(form);
      const formData = new FormData(form);
      const raw = {
        firstName: String(formData.get('firstName') || ''),
        lastName: String(formData.get('lastName') || ''),
        studentNo: String(formData.get('studentNo') || ''),
      };
      const { fields, firstName, lastName } = validateStudentFields(raw);
      if (Object.keys(fields).length) {
        for (const [name, message] of Object.entries(fields)) setFieldError(form, name, message);
        focusFirstInvalid(form);
        return;
      }

      const payload = { firstName, lastName, studentNo: cleanSpaces(raw.studentNo) };
      setBusy(button, true, 'Saving…', 'Save changes');
      try {
        await api(`/students/${student.id}`, { method: 'PATCH', body: payload });
        await refreshData();
        dialog.close();
        state.focusAfterRender = 'tab';
        render();
        showToast(`${firstName}’s profile updated.`, 'success');
      } catch (error) {
        if (error.handled) {
          dialog.close();
          return;
        }
        if (error.fields && Object.keys(error.fields).length) applyFieldErrors(form, error.fields);
        else showFormError(form, error.message);
        focusFirstInvalid(form);
      } finally {
        setBusy(button, false, 'Saving…', 'Save changes');
      }
    });
  });
}

function openRemoveStudentModal(student) {
  const name = displayName(student);
  const recordCount = state.data.attendance.filter((record) => record.studentId === student.id).length;
  const message = recordCount
    ? `This permanently removes <strong>${escapeHtml(name)}</strong> from the roster and deletes <strong>${recordCount} attendance record${recordCount === 1 ? '' : 's'}</strong>. Their view-only link will stop working. This cannot be undone.`
    : `This permanently removes <strong>${escapeHtml(name)}</strong> from the roster. Their view-only link will stop working. This cannot be undone.`;

  const html = `
    <div class="modal-inner">
      <div class="modal-head">
        <div>
          <span class="card-kicker">Remove student</span>
          <h2 id="modal-title">Remove ${escapeHtml(name)}?</h2>
        </div>
        <button type="button" class="modal-close" data-close-modal aria-label="Close">×</button>
      </div>
      <p class="modal-text">${message}</p>
      <p class="form-error modal-error" role="alert"></p>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
        <button type="button" class="btn btn-danger" id="confirm-remove-student">Remove student</button>
      </div>
    </div>`;

  openModal(html, (dialog) => {
    const button = dialog.querySelector('#confirm-remove-student');
    const errorEl = dialog.querySelector('.form-error');
    button.focus({ preventScroll: true });
    button.addEventListener('click', async () => {
      errorEl.textContent = '';
      setBusy(button, true, 'Removing…', 'Remove student');
      try {
        await api(`/students/${student.id}`, { method: 'DELETE' });
        await refreshData();
        dialog.close();
        state.focusAfterRender = 'tab';
        render();
        showToast(`${name} removed from the roster.`, 'success');
      } catch (error) {
        if (error.handled) {
          dialog.close();
          return;
        }
        errorEl.textContent = error.message;
      } finally {
        setBusy(button, false, 'Removing…', 'Remove student');
      }
    });
  });
}

function buildViewLink(student) {
  return `${window.location.origin}/?view=${encodeURIComponent(student.viewToken)}`;
}

function openViewLinkModal(student) {
  const name = displayName(student);
  const link = buildViewLink(student);
  const html = `
    <div class="modal-inner">
      <div class="modal-head">
        <div>
          <span class="card-kicker">Student view</span>
          <h2 id="modal-title">View-only link</h2>
        </div>
        <button type="button" class="modal-close" data-close-modal aria-label="Close">×</button>
      </div>
      <p class="modal-text">Share this private link with <strong>${escapeHtml(name)}</strong>. Anyone with the link can see this student’s attendance record. They cannot make changes.</p>
      <div class="share-box">
        <input class="input share-input" id="view-link-input" type="text" readonly value="${escapeHtml(link)}" aria-label="View-only link for ${escapeHtml(name)}">
        <button type="button" class="btn btn-primary btn-sm" id="copy-view-link">${ICONS.copy}<span>Copy</span></button>
      </div>
      <p class="field-hint">Creating a new link stops the old link from working.</p>
      <p class="form-error share-error" role="alert"></p>
      <div class="modal-actions share-actions">
        <button type="button" class="btn btn-ghost btn-sm" id="new-view-link">New link</button>
        <span class="modal-spacer"></span>
        <a class="btn btn-soft btn-sm" id="open-view-link" href="${escapeHtml(link)}" target="_blank" rel="noopener">Open view ${ICONS.external}</a>
        <button type="button" class="btn btn-primary btn-sm" data-close-modal>Done</button>
      </div>
    </div>`;

  openModal(html, (dialog) => {
    const input = dialog.querySelector('#view-link-input');
    const openLink = dialog.querySelector('#open-view-link');
    const newButton = dialog.querySelector('#new-view-link');
    const errorEl = dialog.querySelector('.share-error');
    const copyButton = dialog.querySelector('#copy-view-link');

    input.addEventListener('focus', () => input.select());
    copyButton.addEventListener('click', async () => {
      const ok = await copyText(input.value);
      showToast(ok ? 'View-only link copied.' : 'Could not copy the link. Select it and copy it manually.', ok ? 'success' : 'error');
    });

    newButton.addEventListener('click', async () => {
      errorEl.textContent = '';
      setBusy(newButton, true, 'Creating…', 'New link');
      try {
        const result = await api(`/students/${student.id}/view-link`, { method: 'POST', body: {} });
        student.viewToken = result.viewToken;
        const fresh = buildViewLink(student);
        input.value = fresh;
        openLink.href = fresh;
        input.focus();
        input.select();
        showToast('New link created. The old link no longer works.', 'success');
      } catch (error) {
        if (error.handled) {
          dialog.close();
          return;
        }
        errorEl.textContent = error.message;
      } finally {
        setBusy(newButton, false, 'Creating…', 'New link');
      }
    });
  });
}

function openDeleteClassModal() {
  const cls = state.data.class;
  const studentCount = state.data.students.length;
  const dayCount = new Set(state.data.attendance.map((record) => record.date)).size;
  const details = [];
  if (studentCount) details.push(`${studentCount} student${studentCount === 1 ? '' : 's'}`);
  if (dayCount) details.push(`${dayCount} saved day${dayCount === 1 ? '' : 's'} of attendance`);
  const detailText = details.length ? ` It deletes ${details.join(' and ')}.` : '';

  const html = `
    <div class="modal-inner">
      <div class="modal-head">
        <div>
          <span class="card-kicker">Delete class</span>
          <h2 id="modal-title">Delete ${escapeHtml(cls.name)}?</h2>
        </div>
        <button type="button" class="modal-close" data-close-modal aria-label="Close">×</button>
      </div>
      <p class="modal-text">This permanently deletes the class, its roster, and all attendance records.${detailText} Every view-only link stops working. This cannot be undone.</p>
      <form id="delete-class-form" class="modal-form" novalidate>
        <div class="field">
          <label for="delete-class-code">Class code</label>
          <input class="input" id="delete-class-code" name="code" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Type the class code to confirm" data-field="code">
          <p class="field-hint">Enter the 6-character code you use to open the class.</p>
          <p class="field-error" data-error-for="code"></p>
        </div>
        <p class="form-error" role="alert"></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-danger" id="confirm-delete-class">Delete class permanently</button>
        </div>
      </form>
    </div>`;

  openModal(html, (dialog) => {
    const form = dialog.querySelector('#delete-class-form');
    const input = dialog.querySelector('#delete-class-code');
    const button = dialog.querySelector('#confirm-delete-class');
    input.focus({ preventScroll: true });
    input.addEventListener('input', () => {
      input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      clearFormErrors(form);
      const code = input.value.toUpperCase().trim();
      let problem = '';
      if (!code) problem = 'Enter the class code.';
      else if (!/^[A-Z0-9]{6}$/.test(code)) problem = 'Enter the 6-character class code.';
      if (problem) {
        setFieldError(form, 'code', problem);
        input.focus();
        return;
      }
      setBusy(button, true, 'Deleting…', 'Delete class permanently');
      try {
        await api('/class', { method: 'DELETE', body: { code } });
        forgetCode();
        dialog.close();
        state.data = null;
        state.view = 'auth';
        state.authTab = 'create';
        state.drafts = {};
        state.selections = {};
        state.savedSelections = {};
        state.baseCounts = {};
        state.tab = 'register';
        render();
        window.scrollTo({ top: 0 });
        showToast('Class deleted.', 'success');
      } catch (error) {
        if (error.handled) {
          dialog.close();
          return;
        }
        if (error.fields?.code) setFieldError(form, 'code', error.fields.code);
        else showFormError(form, error.message);
        input.focus();
      } finally {
        setBusy(button, false, 'Deleting…', 'Delete class permanently');
      }
    });
  });
}

/* ------------------------------------------------------------------ */
/* Settings tab                                                        */
/* ------------------------------------------------------------------ */

function statusRuleSelectHtml(selected) {
  const options = [
    [0, 'Does not count as an absence'],
    [0.5, 'Counts as half an absence'],
    [1, 'Counts as one absence'],
  ];
  return options.map(([value, label]) => `<option value="${value}" ${Number(selected) === value ? 'selected' : ''}>${label}</option>`).join('');
}

function statusOptionRowHtml(item, usedCodes) {
  const inUse = usedCodes.has(item.code);
  return `
    <div class="option-row" data-code="${item.code}" data-new="false">
      <span class="option-code" data-tone="${statusTone(item.code)}" aria-hidden="true">${escapeHtml(item.code)}</span>
      <input class="input option-name" type="text" maxlength="${STATUS_NAMES_MAX}" autocomplete="off" value="${escapeHtml(item.name)}" data-option-name aria-label="Name for option ${escapeHtml(item.code)}">
      <select class="input option-rule" data-option-rule aria-label="Absence rule for option ${escapeHtml(item.code)}">${statusRuleSelectHtml(item.weight)}</select>
      ${inUse
        ? '<span class="option-used" title="Saved attendance records use this option, so it cannot be removed.">In use</span>'
        : `<button type="button" class="text-button is-danger option-remove" data-remove-option aria-label="Remove option ${escapeHtml(item.code)}">Remove</button>`}
    </div>`;
}

function newStatusOptionRowHtml() {
  return `
    <div class="option-row is-new" data-new="true">
      <input class="input option-code-input" type="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="E" data-option-code aria-label="Letter for the new option">
      <input class="input option-name" type="text" maxlength="${STATUS_NAMES_MAX}" autocomplete="off" placeholder="e.g. Excused" data-option-name aria-label="Name for the new option">
      <select class="input option-rule" data-option-rule aria-label="Absence rule for the new option">${statusRuleSelectHtml(0)}</select>
      <button type="button" class="text-button is-danger option-remove" data-remove-option aria-label="Remove new option">Remove</button>
    </div>`;
}

function attendanceOptionsCardHtml() {
  const statuses = statusList();
  const usedCodes = new Set(state.data.attendance.map((record) => record.status));
  const canAdd = statuses.length < MAX_STATUSES_CLIENT;
  return `
    <section class="settings-card settings-card-wide" aria-labelledby="options-heading">
      <h3 id="options-heading">Attendance options</h3>
      <p class="card-sub">Rename the marks, change how much each one counts toward the absence limit, or add a new option with its own rule. Letters stay fixed for saved records.</p>
      <form id="statuses-form" novalidate>
        <p class="form-error" role="alert"></p>
        <div class="options-list" id="options-list">
          ${statuses.map((item) => statusOptionRowHtml(item, usedCodes)).join('')}
        </div>
        <div class="options-foot">
          <button type="button" class="btn btn-ghost btn-sm" id="add-status-option" ${canAdd ? '' : 'disabled'}>${ICONS.plus}<span>Add option</span></button>
          <span class="field-hint options-max-note" id="options-max-note" ${canAdd ? 'hidden' : ''}>You can have up to ${MAX_STATUSES_CLIENT} options.</span>
        </div>
        <button type="submit" class="btn btn-primary" id="save-statuses-btn">Save options</button>
      </form>
    </section>`;
}

function settingsTabHtml() {
  const cls = state.data.class;
  return `
    <div class="tab-intro">
      <h2 class="section-title">Class settings</h2>
      <p class="section-sub">Update your class profile, change the password, or adjust the absence rule and attendance options.</p>
    </div>

    <div class="settings-grid">
      <section class="settings-card">
        <div class="code-row">
          <div>
            <span class="code-row-label">Class code</span>
            <strong class="code-value">${escapeHtml(cls.code)}</strong>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="copy-code-settings">${ICONS.copy}Copy code</button>
        </div>

        <h3>Change class code</h3>
        <p class="card-sub">Use this code with your password to open the class. Choose 6 letters or numbers.</p>
        <form id="code-form" novalidate>
          <p class="form-error" role="alert"></p>
          <div class="field">
            <label for="settings-code">New class code</label>
            <input class="input" id="settings-code" name="code" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. GRADE8" data-field="code">
            <p class="field-hint">Letters A–Z and numbers 0–9. No spaces.</p>
            <p class="field-error" data-error-for="code"></p>
          </div>
          <button type="submit" class="btn btn-primary" id="save-code-btn">Update class code</button>
        </form>

        <hr class="card-divider">

        <h3>Class profile</h3>
        <p class="card-sub">This name appears at the top of your class attendance.</p>
        <form id="profile-form" novalidate>
          <p class="form-error" role="alert"></p>
          <div class="field">
            <label for="settings-class-name">Class name</label>
            <input class="input" id="settings-class-name" name="className" type="text" maxlength="60" autocomplete="organization" value="${escapeHtml(cls.name)}" data-field="className">
            <p class="field-error" data-error-for="className"></p>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="settings-teacher">Teacher name</label>
              <input class="input" id="settings-teacher" name="teacher" type="text" maxlength="60" autocomplete="name" value="${escapeHtml(cls.teacher)}" data-field="teacher">
              <p class="field-error" data-error-for="teacher"></p>
            </div>
            <div class="field">
              <label for="settings-limit">Absence limit</label>
              <input class="input" id="settings-limit" name="maxAbsences" type="number" min="1" max="30" step="1" value="${cls.maxAbsences}" inputmode="numeric" data-field="maxAbsences">
              <p class="field-hint">From 1 to 30 absences.</p>
              <p class="field-error" data-error-for="maxAbsences"></p>
            </div>
          </div>
          <button type="submit" class="btn btn-primary" id="save-profile-btn">Save changes</button>
        </form>

        <div class="rule-note">
          ${ICONS.info}
          <p><strong>How the absence rule works.</strong> Each attendance option has its own rule. Set how much each mark counts toward the absence limit in Attendance options. A student is flagged at the limit and marked over the limit after it.</p>
        </div>
      </section>

      <section class="settings-card">
        <h3>Change password</h3>
        <p class="card-sub">Use 8 or more characters, with at least one letter and one number. Changing the password signs out other devices.</p>
        <form id="password-form" novalidate>
          <p class="form-error" role="alert"></p>
          <div class="field">
            <label for="current-password">Current password</label>
            <div class="password-wrap">
              <input class="input" id="current-password" name="currentPassword" type="password" maxlength="128" autocomplete="current-password" data-field="currentPassword">
              <button type="button" class="password-toggle" data-target="current-password" aria-label="Show password">Show</button>
            </div>
            <p class="field-error" data-error-for="currentPassword"></p>
          </div>
          <div class="field">
            <label for="new-password">New password</label>
            <div class="password-wrap">
              <input class="input" id="new-password" name="newPassword" type="password" maxlength="128" autocomplete="new-password" placeholder="At least 8 characters" data-field="newPassword" data-password-main>
              <button type="button" class="password-toggle" data-target="new-password" aria-label="Show password">Show</button>
            </div>
            <ul class="password-rules" aria-label="New password requirements">
              <li data-rule="length">8+ characters</li>
              <li data-rule="mix">A letter and a number</li>
              <li data-rule="match">Both passwords match</li>
            </ul>
            <p class="field-error" data-error-for="newPassword"></p>
          </div>
          <div class="field">
            <label for="confirm-new-password">Confirm new password</label>
            <div class="password-wrap">
              <input class="input" id="confirm-new-password" name="confirmPassword" type="password" maxlength="128" autocomplete="new-password" placeholder="Type the new password again" data-field="confirmPassword" data-password-confirm>
              <button type="button" class="password-toggle" data-target="confirm-new-password" aria-label="Show password">Show</button>
            </div>
            <p class="field-error" data-error-for="confirmPassword"></p>
          </div>
          <button type="submit" class="btn btn-primary" id="update-password-btn">Update password</button>
        </form>
      </section>

      ${attendanceOptionsCardHtml()}

      <section class="settings-card settings-card-wide">
        <h3>Class data</h3>
        <p class="card-sub">Download attendance records as a CSV file to open in Excel, Numbers, or Google Sheets. You can also delete this class for good.</p>
        <div class="data-actions">
          <button type="button" class="btn btn-soft" id="export-class-settings">${ICONS.download}<span>Export class CSV</span></button>
          <button type="button" class="btn btn-danger-outline" id="open-delete-class">${ICONS.trash}<span>Delete class…</span></button>
        </div>
        <p class="danger-hint">${ICONS.alert}<span>Deleting a class removes every student, all attendance records, and all view-only links. It cannot be undone.</span></p>
      </section>
    </div>`;
}

function bindSettingsEvents() {
  document.getElementById('copy-code-settings')?.addEventListener('click', copyClassCode);

  document.getElementById('export-class-settings')?.addEventListener('click', () => {
    downloadCsv('/api/class/export.csv', 'rollbook-class.csv');
  });
  document.getElementById('open-delete-class')?.addEventListener('click', openDeleteClassModal);

  const codeForm = document.getElementById('code-form');
  if (codeForm) {
    const codeInput = codeForm.querySelector('#settings-code');
    codeInput?.addEventListener('input', () => {
      codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    });
    codeForm.addEventListener('submit', handleCodeSubmit);
  }

  const profileForm = document.getElementById('profile-form');
  profileForm?.addEventListener('submit', handleProfileSubmit);

  const passwordForm = document.getElementById('password-form');
  if (passwordForm) {
    wirePasswordRules(passwordForm);
    passwordForm.addEventListener('submit', handlePasswordSubmit);
  }

  bindStatusesEvents();
}

function bindStatusesEvents() {
  const form = document.getElementById('statuses-form');
  if (!form) return;
  const list = document.getElementById('options-list');
  const addButton = document.getElementById('add-status-option');
  const maxNote = document.getElementById('options-max-note');

  const refreshAdd = () => {
    const full = list.querySelectorAll('.option-row').length >= MAX_STATUSES_CLIENT;
    if (addButton) addButton.disabled = full;
    if (maxNote) maxNote.hidden = !full;
  };

  addButton?.addEventListener('click', () => {
    if (list.querySelectorAll('.option-row').length >= MAX_STATUSES_CLIENT) {
      refreshAdd();
      return;
    }
    list.insertAdjacentHTML('beforeend', newStatusOptionRowHtml());
    const row = list.lastElementChild;
    row?.querySelector('[data-option-code]')?.focus();
    refreshAdd();
  });

  list?.addEventListener('input', (event) => {
    const codeInput = event.target.closest('[data-option-code]');
    if (!codeInput) return;
    const clean = codeInput.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1);
    if (codeInput.value !== clean) codeInput.value = clean;
  });

  list?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-option]');
    if (!button) return;
    button.closest('.option-row')?.remove();
    refreshAdd();
  });

  form.addEventListener('submit', handleStatusesSubmit);
  refreshAdd();
}

async function handleStatusesSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('#save-statuses-btn');
  const errorEl = form.querySelector('.form-error');
  clearFormErrors(form);

  const rows = [...form.querySelectorAll('.option-row')];
  const statuses = [];
  const codes = new Set();
  const names = new Set();
  let problem = '';
  let problemEl = null;

  for (const row of rows) {
    const isNew = row.dataset.new === 'true';
    const codeEl = row.querySelector('[data-option-code]');
    const nameEl = row.querySelector('[data-option-name]');
    const ruleEl = row.querySelector('[data-option-rule]');
    const code = (isNew ? (codeEl?.value || '') : (row.dataset.code || '')).trim().toUpperCase();
    const name = cleanSpaces(nameEl?.value || '');
    const weight = Number(ruleEl?.value);
    if (!/^[A-Z]$/.test(code)) { problem = 'Give the new option one letter from A to Z.'; problemEl = codeEl; break; }
    if (codes.has(code)) { problem = `The letter ${code} is used more than once.`; problemEl = codeEl || nameEl; break; }
    if (!name) { problem = `Enter a name for option ${code}.`; problemEl = nameEl; break; }
    if (charCount(name) > STATUS_NAMES_MAX) { problem = `Keep the name for ${code} to ${STATUS_NAMES_MAX} characters or fewer.`; problemEl = nameEl; break; }
    if (!STATUS_NAME_CHARACTERS.test(name) || !HAS_LETTER.test(name)) { problem = `Use letters, numbers, and simple punctuation in the name for ${code}.`; problemEl = nameEl; break; }
    if (names.has(name.toLowerCase())) { problem = `The name ${name} is used more than once.`; problemEl = nameEl; break; }
    if (![0, 0.5, 1].includes(weight)) { problem = `Choose an absence rule for ${code}.`; problemEl = ruleEl; break; }
    codes.add(code);
    names.add(name.toLowerCase());
    statuses.push({ code, name, weight });
  }
  if (!problem && statuses.length < 2) problem = 'Keep at least two attendance options.';
  if (!problem && statuses.length > MAX_STATUSES_CLIENT) problem = `Keep up to ${MAX_STATUSES_CLIENT} attendance options.`;

  if (problem) {
    if (errorEl) errorEl.textContent = problem;
    problemEl?.focus();
    return;
  }

  setBusy(button, true, 'Saving…', 'Save options');
  try {
    await api('/class/statuses', { method: 'PUT', body: { statuses } });
    await refreshData();
    state.focusAfterRender = 'tab';
    render();
    showToast('Attendance options updated.', 'success');
  } catch (error) {
    if (error.handled) return;
    if (errorEl) errorEl.textContent = error.fields?.statuses || error.message;
    else showFormError(form, error.message);
  } finally {
    setBusy(button, false, 'Saving…', 'Save options');
  }
}

async function handleCodeSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('#save-code-btn');
  clearFormErrors(form);

  const formData = new FormData(form);
  const code = String(formData.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  let problem = '';
  if (!code) problem = 'Enter a new class code.';
  else if (!/^[A-Z0-9]{6}$/.test(code)) problem = 'Use 6 letters or numbers (A–Z, 0–9).';
  else if (code === state.data.class.code) problem = 'That is already your class code.';
  if (problem) {
    setFieldError(form, 'code', problem);
    form.querySelector('[data-field="code"]')?.focus();
    return;
  }

  setBusy(button, true, 'Updating…', 'Update class code');
  try {
    const data = await api('/class/code', { method: 'PUT', body: { code } });
    state.data.class.code = data.class.code;
    rememberCode(data.class.code);
    state.focusAfterRender = 'tab';
    render();
    showToast(`Class code updated to ${data.class.code}.`, 'success');
  } catch (error) {
    if (error.handled) return;
    if (error.fields?.code) setFieldError(form, 'code', error.fields.code);
    else showFormError(form, error.message);
    form.querySelector('[data-field="code"]')?.focus();
  } finally {
    setBusy(button, false, 'Updating…', 'Update class code');
  }
}

async function handleProfileSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('#save-profile-btn');
  clearFormErrors(form);

  const formData = new FormData(form);
  const raw = {
    className: String(formData.get('className') || ''),
    teacher: String(formData.get('teacher') || ''),
    maxAbsences: Number(formData.get('maxAbsences')),
  };
  const { fields, className, teacher } = validateProfileFields(raw);
  if (Object.keys(fields).length) {
    for (const [name, message] of Object.entries(fields)) setFieldError(form, name, message);
    focusFirstInvalid(form);
    return;
  }

  setBusy(button, true, 'Saving…', 'Save changes');
  try {
    await api('/class', {
      method: 'PATCH',
      body: { className, teacher, maxAbsences: raw.maxAbsences },
    });
    await refreshData();
    state.focusAfterRender = 'tab';
    render();
    showToast('Class profile updated.', 'success');
  } catch (error) {
    if (error.handled) return;
    if (error.fields && Object.keys(error.fields).length) applyFieldErrors(form, error.fields);
    else showFormError(form, error.message);
    focusFirstInvalid(form);
  } finally {
    setBusy(button, false, 'Saving…', 'Save changes');
  }
}

async function handlePasswordSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('#update-password-btn');
  clearFormErrors(form);

  const formData = new FormData(form);
  const payload = {
    currentPassword: String(formData.get('currentPassword') || ''),
    newPassword: String(formData.get('newPassword') || ''),
    confirmPassword: String(formData.get('confirmPassword') || ''),
  };

  const fields = {};
  if (!payload.currentPassword) fields.currentPassword = 'Enter your current password.';
  const problem = passwordProblemClient(payload.newPassword);
  if (problem) fields.newPassword = problem;
  if (!payload.confirmPassword) fields.confirmPassword = 'Confirm the new password.';
  else if (payload.newPassword !== payload.confirmPassword) fields.confirmPassword = 'Passwords do not match.';
  if (!fields.newPassword && payload.newPassword === payload.currentPassword) {
    fields.newPassword = 'Choose a password that is different from the current one.';
  }
  if (Object.keys(fields).length) {
    for (const [name, message] of Object.entries(fields)) setFieldError(form, name, message);
    focusFirstInvalid(form);
    return;
  }

  setBusy(button, true, 'Updating…', 'Update password');
  try {
    await api('/class/password', { method: 'POST', body: payload });
    form.reset();
    clearFormErrors(form);
    updatePasswordRules(form);
    showToast('Password updated. Other devices were signed out.', 'success');
  } catch (error) {
    if (error.handled) return;
    if (error.fields && Object.keys(error.fields).length) applyFieldErrors(form, error.fields);
    else showFormError(form, error.message);
    focusFirstInvalid(form);
  } finally {
    setBusy(button, false, 'Updating…', 'Update password');
  }
}

/* ------------------------------------------------------------------ */
/* Public view-only student page                                       */
/* ------------------------------------------------------------------ */

async function bootStudentView(token) {
  state.studentToken = token;
  state.view = 'loading';
  app.innerHTML = `
    <main id="main" class="loading-screen">
      <div class="loading-mark" aria-hidden="true"></div>
      <p>Opening attendance record…</p>
    </main>`;
  renderHeader();
  try {
    const data = await api(`/view/${encodeURIComponent(token)}`);
    state.studentView = data;
    state.view = 'student';
    render();
    window.scrollTo({ top: 0 });
  } catch (error) {
    state.view = 'viewError';
    state.viewError = error.message;
    render();
  }
}

function renderStudentView() {
  const data = state.studentView;
  const student = data.student;
  const cls = data.class;
  const counts = data.counts;
  const statuses = Array.isArray(cls.statuses) && cls.statuses.length ? cls.statuses : DEFAULT_STATUSES;
  const byStatus = counts.byStatus || {};
  const name = `${student.firstName} ${student.lastName}`;
  const max = cls.maxAbsences;
  const absent = counts.absent;
  const rule = standingInfo(absent, max);
  const ruleTone = rule.cls || 'is-ok';
  const noun = max === 1 ? 'absence' : 'absences';

  let ruleMessage = `This student is within the class limit of ${max} ${noun}.`;
  if (absent > max) ruleMessage = `This student is over the class limit of ${max} ${noun}. Ask the teacher if a record looks wrong.`;
  else if (absent === max) ruleMessage = `This student has reached the class limit of ${max} ${noun}.`;
  else if (ruleTone === 'is-near') ruleMessage = `This student is near the class limit of ${max} ${noun}.`;

  const history = data.records.length
    ? data.records.map((record) => {
      const item = statusByCode(record.status, statuses);
      const label = item ? `${item.code} · ${item.name}` : record.status;
      return `
        <div class="history-row">
          <span class="history-date">${escapeHtml(formatLongDate(record.date))}</span>
          <span class="status-badge" data-tone="${statusTone(record.status, statuses)}">${escapeHtml(label)}</span>
        </div>`;
    }).join('')
    : '<p class="history-empty">No attendance has been recorded for this student yet. Saved attendance will appear here.</p>';

  const rateValue = counts.rate === null || counts.rate === undefined ? '—' : `${counts.rate}%`;
  const statusStats = statuses.map((item) => `
    <div class="view-stat" data-tone="${statusTone(item.code, statuses)}">
      <span class="view-stat-label">${escapeHtml(item.name)}</span>
      <strong>${byStatus[item.code] || 0}</strong>
      <small>${escapeHtml(item.code)} marks · ${escapeHtml(statusRuleShort(item.weight).toLowerCase())}</small>
    </div>`).join('');

  app.innerHTML = `
    <main id="main" class="student-view-page">
      <article class="student-sheet">
        <header class="student-view-top">
          <div>
            <div class="eyebrow"><span class="eyebrow-dot"></span>Student attendance record</div>
            <h1>${escapeHtml(name)}</h1>
            <p class="dash-sub">
              <span>Class: <strong>${escapeHtml(cls.name)}</strong></span>
              <span class="dash-sep" aria-hidden="true">·</span>
              <span>Teacher: <strong>${escapeHtml(cls.teacher)}</strong></span>
              ${student.studentNo ? `<span class="dash-sep" aria-hidden="true">·</span><span>Student no. <strong>${escapeHtml(student.studentNo)}</strong></span>` : ''}
            </p>
          </div>
          <div class="view-top-actions">
            <button type="button" class="btn btn-ghost btn-sm" id="download-student-csv">${ICONS.download}<span>Download CSV</span></button>
            <span class="view-only-badge">${ICONS.eye}View only</span>
          </div>
        </header>

        <section class="view-stats" aria-label="Attendance totals">
          ${statusStats}
          <div class="view-stat vs-rate">
            <span class="view-stat-label">Attendance rate</span>
            <strong>${rateValue}</strong>
            <small>By absence rules</small>
          </div>
        </section>

        <section class="rule-panel ${ruleTone}" aria-label="Absence rule">
          <div class="rule-panel-head">
            <div>
              <span class="rule-label">Absence rule</span>
              <strong>${formatCount(absent)} of ${max} ${noun} used</strong>
            </div>
            <span class="rule-status">${rule.label}</span>
          </div>
          <div class="meter meter-lg" role="img" aria-label="${formatCount(absent)} of ${max} absences used">
            <span class="meter-fill ${rule.fill}" style="width:${rule.width}"></span>
          </div>
          <p>${escapeHtml(ruleMessage)}</p>
        </section>

        <section aria-labelledby="history-title">
          <h2 class="section-title" id="history-title">Attendance history</h2>
          <p class="section-sub">${data.records.length ? `${data.records.length} recorded day${data.records.length === 1 ? '' : 's'}, newest first.` : 'No saved days yet.'}</p>
          <div class="history-list">${history}</div>
        </section>

        <p class="view-footnote">${ICONS.lock}<span>This page is read-only. Only the teacher can change attendance records. If something looks wrong, contact ${escapeHtml(cls.teacher)}.</span></p>
      </article>
    </main>`;

  document.getElementById('download-student-csv')?.addEventListener('click', () => {
    downloadCsv(`/api/view/${encodeURIComponent(state.studentToken)}/export.csv`, 'attendance-record.csv');
  });
}

function renderViewError() {
  app.innerHTML = `
    <main id="main" class="loading-screen error-screen">
      <div class="empty-icon" aria-hidden="true">${ICONS.alert}</div>
      <h1 class="section-title">This link cannot be opened</h1>
      <p class="section-sub">${escapeHtml(state.viewError || 'This view-only link is not valid. Ask your teacher for a new link.')}</p>
      <a class="btn btn-primary" href="/">Go to Rollbook</a>
    </main>`;
}

/* ------------------------------------------------------------------ */
/* Global listeners and start                                          */
/* ------------------------------------------------------------------ */

brandLink.addEventListener('click', (event) => {
  event.preventDefault();
  if (state.view === 'student' || state.view === 'viewError') {
    window.location.href = '/';
    return;
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

document.addEventListener('click', (event) => {
  const toggle = event.target.closest('.password-toggle');
  if (!toggle) return;
  const input = document.getElementById(toggle.dataset.target);
  if (!input) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  toggle.textContent = show ? 'Hide' : 'Show';
  toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  input.focus({ preventScroll: true });
});

const params = new URLSearchParams(window.location.search);
const requestedView = params.get('view');
if (requestedView) {
  bootStudentView(requestedView);
} else {
  boot();
}
