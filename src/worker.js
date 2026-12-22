/**
 * Rollbook — attendance register
 * Cloudflare Worker API + static asset host.
 * Storage: D1 binding `DB` (preview and production each have their own database).
 */

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const SESSION_COOKIE = 'rb_session';
const PBKDF2_ITERATIONS = 100_000;
const MAX_STUDENTS = 100;
const LOGIN_WINDOW_SECONDS = 10 * 60;
const MAX_LOGIN_ATTEMPTS = 10;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_STATUSES = 8;
const STATUS_CODE_PATTERN = /^[A-Z]$/;
const STATUS_NAME_CHARACTERS = /^[\p{L}\p{N}\p{M} .,&'()\/#:+·–—_-]+$/u;
const ABSENCE_WEIGHTS = new Set([0, 0.5, 1]);

let schemaReady = false;
let schemaPromise = null;

class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

/* ------------------------------------------------------------------ */
/* Database                                                            */
/* ------------------------------------------------------------------ */

async function ensureSchema(env) {
  if (schemaReady) return;
  if (!schemaPromise) {
    schemaPromise = migrateSchema(env).then(() => {
      schemaReady = true;
    }).catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  await schemaPromise;
}

async function migrateSchema(env) {
  await env.DB.batch([
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS classes (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        teacher TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        max_absences INTEGER NOT NULL DEFAULT 5,
        statuses TEXT,
        created_at INTEGER NOT NULL
      )
    `),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        class_id TEXT NOT NULL,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        student_no TEXT NOT NULL DEFAULT '',
        view_token TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
      )
    `),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id)'),
    env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_students_view_token ON students(view_token) WHERE view_token <> ''"),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS attendance (
        student_id TEXT NOT NULL,
        class_id TEXT NOT NULL,
        date TEXT NOT NULL,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (student_id, date),
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
      )
    `),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON attendance(class_id, date)'),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        class_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
      )
    `),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_sessions_class ON sessions(class_id)'),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS login_guard (
        guard_key TEXT PRIMARY KEY,
        attempts INTEGER NOT NULL,
        reset_at INTEGER NOT NULL
      )
    `),
  ]);

  // Older databases: add the statuses column when it is missing.
  try {
    const columns = await env.DB.prepare('PRAGMA table_info(classes)').all();
    const hasStatuses = (columns.results || []).some((column) => column.name === 'statuses');
    if (!hasStatuses) {
      await env.DB.prepare('ALTER TABLE classes ADD COLUMN statuses TEXT').run();
    }
  } catch (err) {
    const columns = await env.DB.prepare('PRAGMA table_info(classes)').all();
    if (!(columns.results || []).some((column) => column.name === 'statuses')) throw err;
  }

  // Older databases: rebuild attendance so custom status letters are allowed.
  const table = await env.DB.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'attendance'").first();
  if (table && /CHECK\s*\(\s*status/i.test(table.sql || '')) {
    try {
      await env.DB.batch([
        env.DB.prepare(`
          CREATE TABLE attendance_next (
            student_id TEXT NOT NULL,
            class_id TEXT NOT NULL,
            date TEXT NOT NULL,
            status TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            PRIMARY KEY (student_id, date),
            FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
            FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
          )
        `),
        env.DB.prepare('INSERT INTO attendance_next (student_id, class_id, date, status, updated_at) SELECT student_id, class_id, date, status, updated_at FROM attendance'),
        env.DB.prepare('DROP TABLE attendance'),
        env.DB.prepare('ALTER TABLE attendance_next RENAME TO attendance'),
        env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON attendance(class_id, date)'),
      ]);
    } catch (err) {
      const still = await env.DB.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'attendance'").first();
      if (still && /CHECK\s*\(\s*status/i.test(still.sql || '')) throw err;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

const nowSec = () => Math.floor(Date.now() / 1000);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().replace(/\s+/g, ' ');
}

function charLength(value) {
  return [...value].length;
}

function bytesToB64url(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64urlToBytes(value) {
  let str = value.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const encoder = new TextEncoder();

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function derivePasswordBits(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const bits = new Uint8Array(await derivePasswordBits(password, salt, PBKDF2_ITERATIONS));
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToB64url(salt)}$${bytesToB64url(bits)}`;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function verifyPassword(password, stored) {
  try {
    const parts = String(stored).split('$');
    if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) return false;
    const salt = b64urlToBytes(parts[2]);
    const expected = b64urlToBytes(parts[3]);
    const actual = new Uint8Array(await derivePasswordBits(password, salt, iterations));
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function getCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function sessionCookie(request, token, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function readJson(request) {
  const type = request.headers.get('Content-Type') || '';
  if (!type.toLowerCase().includes('application/json')) {
    throw new ApiError(415, 'Send requests as JSON.');
  }
  const text = await request.text();
  if (text.length > 60_000) throw new ApiError(413, 'That request is too large.');
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError(400, 'The request body is not valid JSON.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(400, 'The request body must be an object.');
  }
  return data;
}

function assertSameOrigin(request, url) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) {
    throw new ApiError(403, 'Cross-site requests are not allowed.');
  }
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

const NAME_CHARACTERS = /^[\p{L}\p{M} .'’-]+$/u;
const HAS_LETTER = /\p{L}/u;
const STUDENT_NO_CHARACTERS = /^[\p{L}\p{N}._\/ -]+$/u;
const CODE_PATTERN = /^[A-Z0-9]{6}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VIEW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function generateViewToken() {
  return bytesToB64url(crypto.getRandomValues(new Uint8Array(32)));
}

function normalizeClassCode(value) {
  return cleanText(value).toUpperCase();
}

function classCodeProblem(code) {
  if (!code) return 'Enter a class code.';
  if (!CODE_PATTERN.test(code)) return 'Use 6 letters or numbers (A–Z, 0–9).';
  return null;
}

function passwordProblem(password) {
  if (typeof password !== 'string' || password.length === 0) return 'Enter a password.';
  if (password.length < 8) return 'Use at least 8 characters.';
  if (password.length > 128) return 'Use 128 characters or fewer.';
  if (!HAS_LETTER.test(password) || !/\p{N}/u.test(password)) {
    return 'Include at least one letter and one number.';
  }
  return null;
}

function validateProfile(body) {
  const fields = {};
  const className = cleanText(body.className);
  const teacher = cleanText(body.teacher);
  const maxAbsences = body.maxAbsences === undefined ? 5 : body.maxAbsences;

  const classLength = charLength(className);
  if (classLength < 2 || classLength > 60) {
    fields.className = 'Enter a class name between 2 and 60 characters.';
  } else if (!/^[\p{L}\p{N}\p{M} .,&'()\/#:+·–—-]+$/u.test(className)) {
    fields.className = 'Use letters, numbers, and simple punctuation only.';
  }

  const teacherLength = charLength(teacher);
  if (teacherLength < 1 || teacherLength > 60) {
    fields.teacher = 'Enter the teacher’s name (60 characters or fewer).';
  } else if (/[\u0000-\u001F\u007F<>]/.test(teacher)) {
    fields.teacher = 'Use letters, numbers, and simple punctuation only.';
  }

  if (typeof maxAbsences !== 'number' || !Number.isInteger(maxAbsences) || maxAbsences < 1 || maxAbsences > 30) {
    fields.maxAbsences = 'Choose a whole-number limit from 1 to 30.';
  }

  return { fields, className, teacher, maxAbsences };
}

function validateStudent(body) {
  const fields = {};
  const firstName = cleanText(body.firstName);
  const lastName = cleanText(body.lastName);
  const studentNo = cleanText(body.studentNo);

  function checkName(value, label, key) {
    if (!value) {
      fields[key] = `Enter the student’s ${label}.`;
    } else if (charLength(value) > 40) {
      fields[key] = `Keep the ${label} to 40 characters or fewer.`;
    } else if (!NAME_CHARACTERS.test(value) || !HAS_LETTER.test(value)) {
      fields[key] = `Use letters, spaces, hyphens, or apostrophes in the ${label}.`;
    }
  }

  checkName(firstName, 'first name', 'firstName');
  checkName(lastName, 'last name', 'lastName');

  if (charLength(studentNo) > 20) {
    fields.studentNo = 'Keep the student number to 20 characters or fewer.';
  } else if (studentNo && !STUDENT_NO_CHARACTERS.test(studentNo)) {
    fields.studentNo = 'Use letters, numbers, dots, dashes, or slashes only.';
  }

  return { fields, firstName, lastName, studentNo };
}

function isValidISODate(value) {
  if (!DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 2000 || y > 2100) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/* ------------------------------------------------------------------ */
/* Attendance options                                                  */
/* ------------------------------------------------------------------ */

function defaultStatuses() {
  return [
    { code: 'P', name: 'Present', weight: 0 },
    { code: 'L', name: 'Late', weight: 0 },
    { code: 'A', name: 'Absent', weight: 1 },
  ];
}

function normalizeStatuses(raw) {
  let list = null;
  if (typeof raw === 'string' && raw) {
    try {
      list = JSON.parse(raw);
    } catch {
      list = null;
    }
  } else if (Array.isArray(raw)) {
    list = raw;
  }
  if (!Array.isArray(list) || list.length === 0) return defaultStatuses();
  const cleaned = [];
  const seen = new Set();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const code = typeof item.code === 'string' ? item.code.trim().toUpperCase() : '';
    const name = cleanText(item.name);
    const weight = typeof item.weight === 'number' ? item.weight : NaN;
    if (!STATUS_CODE_PATTERN.test(code) || seen.has(code)) continue;
    if (!name || charLength(name) > 24) continue;
    if (!ABSENCE_WEIGHTS.has(weight)) continue;
    seen.add(code);
    cleaned.push({ code, name, weight });
  }
  return cleaned.length ? cleaned : defaultStatuses();
}

function classStatuses(row) {
  return normalizeStatuses(row ? row.statuses : null);
}

function validateStatusesInput(input) {
  const fields = {};
  if (!Array.isArray(input)) {
    fields.statuses = 'Send a list of attendance options.';
    return { fields, statuses: [] };
  }
  if (input.length < 2 || input.length > MAX_STATUSES) {
    fields.statuses = `Keep between 2 and ${MAX_STATUSES} attendance options.`;
    return { fields, statuses: [] };
  }
  const statuses = [];
  const codes = new Set();
  const names = new Set();
  for (const item of input) {
    if (!item || typeof item !== 'object') {
      fields.statuses = 'Each attendance option needs a letter, a name, and a rule.';
      continue;
    }
    const code = typeof item.code === 'string' ? item.code.trim().toUpperCase() : '';
    const name = cleanText(item.name);
    const weight = typeof item.weight === 'number' ? item.weight : NaN;
    if (!STATUS_CODE_PATTERN.test(code)) {
      fields.statuses = 'Each attendance option needs one letter from A to Z.';
      continue;
    }
    if (codes.has(code)) {
      fields.statuses = `The letter ${code} is used more than once.`;
      continue;
    }
    if (!name) {
      fields.statuses = `Enter a name for option ${code}.`;
      continue;
    }
    if (charLength(name) > 24) {
      fields.statuses = `Keep the name for ${code} to 24 characters or fewer.`;
      continue;
    }
    if (!STATUS_NAME_CHARACTERS.test(name) || !HAS_LETTER.test(name)) {
      fields.statuses = `Use letters, numbers, and simple punctuation in the name for ${code}.`;
      continue;
    }
    if (names.has(name.toLowerCase())) {
      fields.statuses = `The name ${name} is used more than once.`;
      continue;
    }
    if (!ABSENCE_WEIGHTS.has(weight)) {
      fields.statuses = `Choose an absence rule for ${code}.`;
      continue;
    }
    codes.add(code);
    names.add(name.toLowerCase());
    statuses.push({ code, name, weight });
  }
  return { fields, statuses };
}

/* ------------------------------------------------------------------ */
/* CSV helpers                                                         */
/* ------------------------------------------------------------------ */

function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/["\r\n,]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(rows) {
  const body = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  return `\uFEFF${body}\r\n`;
}

function csvResponse(body, filename) {
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}

function safeFilePart(value, fallback) {
  const part = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return part || fallback;
}

function standingLabel(absent, max) {
  if (absent > max) return 'Over limit';
  if (absent === max) return 'At limit';
  if (absent > 0 && absent < max && absent >= max - 1) return 'Near limit';
  return 'Within limit';
}

function tallyStatuses(statuses, codes) {
  const tally = {};
  for (const status of statuses) tally[status.code] = 0;
  for (const code of codes) {
    if (Object.prototype.hasOwnProperty.call(tally, code)) tally[code] += 1;
  }
  return tally;
}

function absenceTotal(statuses, tally) {
  let total = 0;
  for (const status of statuses) total += (tally[status.code] || 0) * status.weight;
  return Math.round(total * 100) / 100;
}

/* ------------------------------------------------------------------ */
/* Auth and class state                                                */
/* ------------------------------------------------------------------ */

async function createSession(env, classId) {
  const token = bytesToB64url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(token);
  const now = nowSec();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, class_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .bind(tokenHash, classId, now, now + SESSION_TTL_SECONDS),
  ]);
  return token;
}

async function getAuth(request, env) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(`
    SELECT c.*, s.token_hash AS session_token_hash, s.expires_at AS session_expires_at
    FROM sessions s
    JOIN classes c ON c.id = s.class_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).bind(tokenHash, nowSec()).first();
  if (!row) return null;
  return { cls: row, tokenHash };
}

async function requireAuth(request, env) {
  const auth = await getAuth(request, env);
  if (!auth) throw new ApiError(401, 'Sign in to open this class.');
  return auth;
}

function publicClass(row) {
  return {
    code: row.code,
    name: row.name,
    teacher: row.teacher,
    maxAbsences: row.max_absences,
    statuses: classStatuses(row),
    createdAt: row.created_at,
  };
}

async function loadClassState(env, cls) {
  const [studentsResult, attendanceResult] = await env.DB.batch([
    env.DB.prepare(`
      SELECT id, first_name, last_name, student_no, view_token, created_at
      FROM students
      WHERE class_id = ?
      ORDER BY first_name COLLATE NOCASE ASC, last_name COLLATE NOCASE ASC, created_at ASC
    `).bind(cls.id),
    env.DB.prepare(`
      SELECT student_id, date, status
      FROM attendance
      WHERE class_id = ?
      ORDER BY date ASC
    `).bind(cls.id),
  ]);

  return {
    class: publicClass(cls),
    students: (studentsResult.results || []).map((row) => ({
      id: row.id,
      firstName: row.first_name,
      lastName: row.last_name,
      studentNo: row.student_no,
      viewToken: row.view_token,
      createdAt: row.created_at,
    })),
    attendance: (attendanceResult.results || []).map((row) => ({
      studentId: row.student_id,
      date: row.date,
      status: row.status,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Rate limiting for class sign-in                                     */
/* ------------------------------------------------------------------ */

async function loginGuardKey(request, code) {
  const ip = request.headers.get('CF-Connecting-IP')
    || (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim()
    || 'unknown';
  return sha256Hex(`${code}|${ip}`);
}

async function noteFailedLogin(env, key) {
  const now = nowSec();
  const guard = await env.DB.prepare('SELECT attempts, reset_at FROM login_guard WHERE guard_key = ?').bind(key).first();
  if (guard && guard.reset_at > now) {
    await env.DB.prepare('UPDATE login_guard SET attempts = attempts + 1 WHERE guard_key = ?').bind(key).run();
  } else {
    await env.DB.prepare(`
      INSERT INTO login_guard (guard_key, attempts, reset_at) VALUES (?, 1, ?)
      ON CONFLICT(guard_key) DO UPDATE SET attempts = 1, reset_at = excluded.reset_at
    `).bind(key, now + LOGIN_WINDOW_SECONDS).run();
  }
}

/* ------------------------------------------------------------------ */
/* Route handlers                                                      */
/* ------------------------------------------------------------------ */

function generateCode() {
  const random = crypto.getRandomValues(new Uint32Array(6));
  let code = '';
  for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[random[i] % CODE_ALPHABET.length];
  return code;
}

async function handleCreateClass(request, env) {
  const body = await readJson(request);
  const { fields, className, teacher, maxAbsences } = validateProfile(body);
  const problem = passwordProblem(body.password);
  if (problem) fields.password = problem;
  if (typeof body.confirmPassword !== 'string' || body.confirmPassword.length === 0) {
    fields.confirmPassword = 'Confirm your password.';
  } else if (body.password !== body.confirmPassword) {
    fields.confirmPassword = 'Passwords do not match.';
  }
  let customCode = '';
  if (typeof body.code === 'string' && body.code.trim() !== '') {
    customCode = normalizeClassCode(body.code);
    const codeProblem = classCodeProblem(customCode);
    if (codeProblem) fields.code = codeProblem;
  }
  if (Object.keys(fields).length) throw new ApiError(422, 'Check the highlighted fields.', fields);

  if (customCode) {
    const taken = await env.DB.prepare('SELECT 1 AS found FROM classes WHERE code = ? COLLATE NOCASE').bind(customCode).first();
    if (taken) {
      const message = 'That class code is already taken. Choose another one.';
      throw new ApiError(409, message, { code: message });
    }
  }

  const passwordHash = await hashPassword(body.password);
  const id = crypto.randomUUID();
  const now = nowSec();
  const insertClass = (classCode) => env.DB.prepare(`
    INSERT INTO classes (id, code, name, teacher, password_hash, max_absences, statuses, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(id, classCode, className, teacher, passwordHash, maxAbsences, JSON.stringify(defaultStatuses()), now).run();

  let code = null;
  if (customCode) {
    try {
      await insertClass(customCode);
      code = customCode;
    } catch {
      const message = 'That class code is already taken. Choose another one.';
      throw new ApiError(409, message, { code: message });
    }
  } else {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = generateCode();
      const existing = await env.DB.prepare('SELECT 1 AS found FROM classes WHERE code = ?').bind(candidate).first();
      if (existing) continue;
      try {
        await insertClass(candidate);
        code = candidate;
        break;
      } catch (err) {
        if (attempt === 7) throw err;
      }
    }
  }
  if (!code) throw new ApiError(503, 'Could not create a class code. Try again.');

  const cls = await env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(id).first();
  const token = await createSession(env, id);
  const state = await loadClassState(env, cls);
  return json(state, 201, { 'Set-Cookie': sessionCookie(request, token, SESSION_TTL_SECONDS) });
}

async function handleJoinClass(request, env) {
  const body = await readJson(request);
  const fields = {};
  const code = cleanText(body.code).toUpperCase();
  const password = body.password;

  if (!CODE_PATTERN.test(code)) fields.code = 'Enter the 6-character class code.';
  if (typeof password !== 'string' || password.length === 0) fields.password = 'Enter the class password.';
  if (Object.keys(fields).length) throw new ApiError(422, 'Check the highlighted fields.', fields);

  const key = await loginGuardKey(request, code);
  const now = nowSec();
  const guard = await env.DB.prepare('SELECT attempts, reset_at FROM login_guard WHERE guard_key = ?').bind(key).first();
  if (guard && guard.reset_at > now && guard.attempts >= MAX_LOGIN_ATTEMPTS) {
    const minutes = Math.max(1, Math.ceil((guard.reset_at - now) / 60));
    throw new ApiError(429, `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
  }

  const cls = await env.DB.prepare('SELECT * FROM classes WHERE code = ?').bind(code).first();
  const valid = cls ? await verifyPassword(password, cls.password_hash) : await hashPassword(password).then(() => false);

  if (!cls || !valid) {
    await noteFailedLogin(env, key);
    throw new ApiError(401, 'Class code or password is incorrect.');
  }

  await env.DB.prepare('DELETE FROM login_guard WHERE guard_key = ?').bind(key).run();
  const token = await createSession(env, cls.id);
  const state = await loadClassState(env, cls);
  return json(state, 200, { 'Set-Cookie': sessionCookie(request, token, SESSION_TTL_SECONDS) });
}

async function handleUpdateClass(request, env, auth) {
  const body = await readJson(request);
  const { fields, className, teacher, maxAbsences } = validateProfile(body);
  if (Object.keys(fields).length) throw new ApiError(422, 'Check the highlighted fields.', fields);
  await env.DB.prepare('UPDATE classes SET name = ?, teacher = ?, max_absences = ? WHERE id = ?')
    .bind(className, teacher, maxAbsences, auth.cls.id).run();
  const cls = await env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(auth.cls.id).first();
  return json({ ok: true, class: publicClass(cls) });
}

async function handleUpdateClassCode(request, env, auth) {
  const body = await readJson(request);
  const code = typeof body.code === 'string' ? normalizeClassCode(body.code) : '';
  const problem = classCodeProblem(code);
  if (problem) throw new ApiError(422, problem, { code: problem });
  if (code === auth.cls.code) {
    throw new ApiError(422, 'That is already your class code.', { code: 'Enter a new class code.' });
  }
  const taken = await env.DB.prepare('SELECT 1 AS found FROM classes WHERE code = ? COLLATE NOCASE AND id <> ?')
    .bind(code, auth.cls.id).first();
  if (taken) {
    const message = 'That class code is already taken. Choose another one.';
    throw new ApiError(409, message, { code: message });
  }
  try {
    await env.DB.prepare('UPDATE classes SET code = ? WHERE id = ?').bind(code, auth.cls.id).run();
  } catch {
    const message = 'That class code is already taken. Choose another one.';
    throw new ApiError(409, message, { code: message });
  }
  const cls = await env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(auth.cls.id).first();
  return json({ ok: true, class: publicClass(cls) });
}

async function handleUpdateStatuses(request, env, auth) {
  const body = await readJson(request);
  const { fields, statuses } = validateStatusesInput(body.statuses);
  if (Object.keys(fields).length) throw new ApiError(422, fields.statuses || 'Check the attendance options.', fields);

  const current = classStatuses(auth.cls);
  const currentCodes = new Set(current.map((status) => status.code));
  const nextCodes = new Set(statuses.map((status) => status.code));
  const usedResult = await env.DB.prepare('SELECT DISTINCT status FROM attendance WHERE class_id = ?').bind(auth.cls.id).all();
  for (const row of usedResult.results || []) {
    if (currentCodes.has(row.status) && !nextCodes.has(row.status)) {
      const old = current.find((status) => status.code === row.status);
      const message = `${old.code} (${old.name}) is used by saved attendance records, so it cannot be removed. Rename it or change its rule instead.`;
      throw new ApiError(422, message, { statuses: message });
    }
  }

  await env.DB.prepare('UPDATE classes SET statuses = ? WHERE id = ?')
    .bind(JSON.stringify(statuses), auth.cls.id).run();
  const cls = await env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(auth.cls.id).first();
  return json({ ok: true, statuses: classStatuses(cls) });
}

async function handleChangePassword(request, env, auth) {
  const body = await readJson(request);
  const fields = {};
  if (typeof body.currentPassword !== 'string' || body.currentPassword.length === 0) {
    fields.currentPassword = 'Enter your current password.';
  } else if (!(await verifyPassword(body.currentPassword, auth.cls.password_hash))) {
    fields.currentPassword = 'Current password is not correct.';
  }
  const problem = passwordProblem(body.newPassword);
  if (problem) fields.newPassword = problem;
  if (typeof body.confirmPassword !== 'string' || body.confirmPassword.length === 0) {
    fields.confirmPassword = 'Confirm the new password.';
  } else if (body.newPassword !== body.confirmPassword) {
    fields.confirmPassword = 'Passwords do not match.';
  }
  if (!fields.newPassword && body.newPassword === body.currentPassword) {
    fields.newPassword = 'Choose a password that is different from the current one.';
  }
  if (Object.keys(fields).length) throw new ApiError(422, 'Check the highlighted fields.', fields);

  const passwordHash = await hashPassword(body.newPassword);
  await env.DB.batch([
    env.DB.prepare('UPDATE classes SET password_hash = ? WHERE id = ?').bind(passwordHash, auth.cls.id),
    env.DB.prepare('DELETE FROM sessions WHERE class_id = ?').bind(auth.cls.id),
  ]);
  const token = await createSession(env, auth.cls.id);
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, token, SESSION_TTL_SECONDS) });
}

async function findOwnedStudent(env, cls, studentId) {
  const student = await env.DB.prepare('SELECT * FROM students WHERE id = ? AND class_id = ?').bind(studentId, cls.id).first();
  if (!student) throw new ApiError(404, 'Student not found.');
  return student;
}

async function handleAddStudent(request, env, auth) {
  const body = await readJson(request);
  const { fields, firstName, lastName, studentNo } = validateStudent(body);
  if (Object.keys(fields).length) throw new ApiError(422, 'Check the highlighted fields.', fields);

  const countRow = await env.DB.prepare('SELECT COUNT(*) AS total FROM students WHERE class_id = ?').bind(auth.cls.id).first();
  if ((countRow?.total || 0) >= MAX_STUDENTS) {
    throw new ApiError(409, `A class can hold up to ${MAX_STUDENTS} students.`);
  }
  if (studentNo) {
    const duplicate = await env.DB.prepare('SELECT id FROM students WHERE class_id = ? AND student_no = ? COLLATE NOCASE')
      .bind(auth.cls.id, studentNo).first();
    if (duplicate) {
      throw new ApiError(409, 'That student number is already in use.', { studentNo: 'That student number is already in use.' });
    }
  }

  const id = crypto.randomUUID();
  const viewToken = generateViewToken();
  await env.DB.prepare(`
    INSERT INTO students (id, class_id, first_name, last_name, student_no, view_token, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(id, auth.cls.id, firstName, lastName, studentNo, viewToken, nowSec()).run();
  return json({ ok: true, student: { id, firstName, lastName, studentNo, viewToken } }, 201);
}

async function handleUpdateStudent(request, env, auth, studentId) {
  const student = await findOwnedStudent(env, auth.cls, studentId);
  const body = await readJson(request);
  const { fields, firstName, lastName, studentNo } = validateStudent(body);
  if (Object.keys(fields).length) throw new ApiError(422, 'Check the highlighted fields.', fields);

  if (studentNo) {
    const duplicate = await env.DB.prepare('SELECT id FROM students WHERE class_id = ? AND student_no = ? COLLATE NOCASE AND id != ?')
      .bind(auth.cls.id, studentNo, student.id).first();
    if (duplicate) {
      throw new ApiError(409, 'That student number is already in use.', { studentNo: 'That student number is already in use.' });
    }
  }

  await env.DB.prepare('UPDATE students SET first_name = ?, last_name = ?, student_no = ? WHERE id = ? AND class_id = ?')
    .bind(firstName, lastName, studentNo, student.id, auth.cls.id).run();
  return json({ ok: true });
}

async function handleRotateViewLink(env, auth, studentId) {
  const student = await findOwnedStudent(env, auth.cls, studentId);
  const viewToken = generateViewToken();
  await env.DB.prepare('UPDATE students SET view_token = ? WHERE id = ? AND class_id = ?')
    .bind(viewToken, student.id, auth.cls.id).run();
  return json({ ok: true, viewToken });
}

async function handlePublicView(env, token) {
  const student = await env.DB.prepare(`
    SELECT s.id, s.first_name, s.last_name, s.student_no, s.class_id,
           c.name AS class_name, c.teacher AS teacher, c.max_absences AS max_absences,
           c.statuses AS statuses
    FROM students s
    JOIN classes c ON c.id = s.class_id
    WHERE s.view_token = ?
  `).bind(token).first();
  if (!student) {
    throw new ApiError(404, 'This view-only link is not valid. Ask your teacher for a new link.');
  }

  const statuses = classStatuses({ statuses: student.statuses });
  const result = await env.DB.prepare(`
    SELECT date, status
    FROM attendance
    WHERE student_id = ? AND class_id = ?
    ORDER BY date DESC
  `).bind(student.id, student.class_id).all();
  const rows = result.results || [];
  const tally = tallyStatuses(statuses, rows.map((row) => row.status));
  const total = rows.length;
  const absent = absenceTotal(statuses, tally);

  return json({
    student: {
      firstName: student.first_name,
      lastName: student.last_name,
      studentNo: student.student_no,
    },
    class: {
      name: student.class_name,
      teacher: student.teacher,
      maxAbsences: student.max_absences,
      statuses,
    },
    counts: {
      byStatus: tally,
      absent,
      total,
      rate: total ? Math.round(((total - absent) / total) * 100) : null,
    },
    records: rows.map((row) => ({ date: row.date, status: row.status })),
  });
}

async function handleExportClass(env, auth) {
  const cls = auth.cls;
  const statuses = classStatuses(cls);
  const [studentsResult, attendanceResult] = await env.DB.batch([
    env.DB.prepare(`
      SELECT id, first_name, last_name, student_no
      FROM students
      WHERE class_id = ?
      ORDER BY first_name COLLATE NOCASE ASC, last_name COLLATE NOCASE ASC, created_at ASC
    `).bind(cls.id),
    env.DB.prepare(`
      SELECT student_id, date, status
      FROM attendance
      WHERE class_id = ?
      ORDER BY date ASC
    `).bind(cls.id),
  ]);
  const students = studentsResult.results || [];
  const records = attendanceResult.results || [];
  const dates = [...new Set(records.map((record) => record.date))].sort();
  const marksByStudent = new Map();
  for (const record of records) {
    if (!marksByStudent.has(record.student_id)) marksByStudent.set(record.student_id, new Map());
    marksByStudent.get(record.student_id).set(record.date, record.status);
  }

  const rows = [[
    'Student no.', 'First name', 'Last name', ...dates,
    ...statuses.map((status) => status.name),
    'Total absences', 'Absence limit', 'Standing',
  ]];
  for (const student of students) {
    const marks = marksByStudent.get(student.id) || new Map();
    const tally = tallyStatuses(statuses, marks.values());
    const absent = absenceTotal(statuses, tally);
    rows.push([
      student.student_no,
      student.first_name,
      student.last_name,
      ...dates.map((date) => marks.get(date) || ''),
      ...statuses.map((status) => tally[status.code] || 0),
      absent,
      cls.max_absences,
      standingLabel(absent, cls.max_absences),
    ]);
  }
  return csvResponse(toCsv(rows), `rollbook-${safeFilePart(cls.code, 'class')}-class.csv`);
}

async function buildStudentCsv(env, cls, student) {
  const statuses = classStatuses(cls);
  const result = await env.DB.prepare(`
    SELECT date, status
    FROM attendance
    WHERE student_id = ? AND class_id = ?
    ORDER BY date ASC
  `).bind(student.id, cls.id).all();
  const records = result.results || [];
  const tally = tallyStatuses(statuses, records.map((record) => record.status));
  const absent = absenceTotal(statuses, tally);
  const total = records.length;
  const rate = total ? Math.round(((total - absent) / total) * 100) : null;
  const rows = [
    ['Student', `${student.first_name} ${student.last_name}`],
    ['Student number', student.student_no || ''],
    ['Class', cls.name],
    ['Teacher', cls.teacher],
    ['Absence limit', cls.max_absences],
    ...statuses.map((status) => [status.name, tally[status.code] || 0]),
    ['Total absences', absent],
    ['Standing', standingLabel(absent, cls.max_absences)],
    ['Attendance rate', rate === null ? '' : `${rate}%`],
    [],
    ['Date', 'Status'],
    ...records.map((record) => [record.date, record.status]),
  ];
  const file = [
    'rollbook',
    safeFilePart(cls.code, 'class'),
    safeFilePart(`${student.last_name}-${student.first_name}`, 'student'),
  ].join('-');
  return csvResponse(toCsv(rows), `${file}.csv`);
}

async function handleExportStudent(env, auth, studentId) {
  const student = await findOwnedStudent(env, auth.cls, studentId);
  return buildStudentCsv(env, auth.cls, student);
}

async function handlePublicExport(env, token) {
  const student = await env.DB.prepare(`
    SELECT s.id, s.class_id, s.first_name, s.last_name, s.student_no
    FROM students s
    WHERE s.view_token = ?
  `).bind(token).first();
  if (!student) {
    throw new ApiError(404, 'This view-only link is not valid. Ask your teacher for a new link.');
  }
  const cls = await env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(student.class_id).first();
  if (!cls) {
    throw new ApiError(404, 'This view-only link is not valid. Ask your teacher for a new link.');
  }
  return buildStudentCsv(env, cls, student);
}

async function handleDeleteClass(request, env, auth) {
  const body = await readJson(request);
  const code = typeof body.code === 'string' ? normalizeClassCode(body.code) : '';
  if (!code) {
    throw new ApiError(422, 'Enter the class code to delete the class.', { code: 'Enter the class code.' });
  }
  if (code !== auth.cls.code) {
    throw new ApiError(403, 'That class code is not correct.', { code: 'That class code is not correct.' });
  }
  const classId = auth.cls.id;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attendance WHERE class_id = ?').bind(classId),
    env.DB.prepare('DELETE FROM students WHERE class_id = ?').bind(classId),
    env.DB.prepare('DELETE FROM sessions WHERE class_id = ?').bind(classId),
    env.DB.prepare('DELETE FROM classes WHERE id = ?').bind(classId),
  ]);
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, '', 0) });
}

async function handleDeleteStudent(env, auth, studentId) {
  const student = await findOwnedStudent(env, auth.cls, studentId);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attendance WHERE student_id = ? AND class_id = ?').bind(student.id, auth.cls.id),
    env.DB.prepare('DELETE FROM students WHERE id = ? AND class_id = ?').bind(student.id, auth.cls.id),
  ]);
  return json({ ok: true });
}

async function handleSaveAttendance(request, env, auth) {
  const body = await readJson(request);
  if (typeof body.date !== 'string' || !isValidISODate(body.date)) {
    throw new ApiError(422, 'Choose a valid date.', { date: 'Choose a valid date.' });
  }
  const date = body.date;
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (date > tomorrow) {
    throw new ApiError(422, 'Attendance cannot be recorded for a future date.', { date: 'Choose today or an earlier date.' });
  }
  if (!Array.isArray(body.records)) {
    throw new ApiError(422, 'Send attendance records for the class.');
  }

  const studentsResult = await env.DB.prepare('SELECT id FROM students WHERE class_id = ?').bind(auth.cls.id).all();
  const students = studentsResult.results || [];
  if (students.length === 0) throw new ApiError(409, 'Add a student before saving attendance.');

  const statuses = classStatuses(auth.cls);
  const allowedStatuses = new Set(statuses.map((status) => status.code));
  const records = new Map();
  for (const record of body.records) {
    if (!record || typeof record.studentId !== 'string' || !allowedStatuses.has(record.status)) {
      throw new ApiError(422, 'Each attendance record needs a student and a valid attendance option.');
    }
    if (records.has(record.studentId)) {
      throw new ApiError(422, 'Each student can have only one status for a date.');
    }
    records.set(record.studentId, record.status);
  }

  const allowedIds = new Set(students.map((student) => student.id));
  if (records.size !== students.length || [...records.keys()].some((id) => !allowedIds.has(id))) {
    throw new ApiError(422, 'Choose an attendance status for every student.');
  }

  const now = nowSec();
  const statements = students.map((student) => env.DB.prepare(`
    INSERT INTO attendance (student_id, class_id, date, status, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(student_id, date) DO UPDATE SET
      status = excluded.status,
      updated_at = excluded.updated_at,
      class_id = excluded.class_id
  `).bind(student.id, auth.cls.id, date, records.get(student.id), now));
  await env.DB.batch(statements);
  return json({ ok: true, date });
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  assertSameOrigin(request, url);

  if (method === 'GET' && path === '/api/health') {
    return json({ ok: true });
  }

  const viewExportMatch = path.match(/^\/api\/view\/([A-Za-z0-9_-]+)\/export\.csv$/);
  if (viewExportMatch && method === 'GET') {
    if (!VIEW_TOKEN_PATTERN.test(viewExportMatch[1])) {
      throw new ApiError(404, 'This view-only link is not valid. Ask your teacher for a new link.');
    }
    return handlePublicExport(env, viewExportMatch[1]);
  }

  const viewMatch = path.match(/^\/api\/view\/([A-Za-z0-9_-]+)$/);
  if (viewMatch && method === 'GET') {
    if (!VIEW_TOKEN_PATTERN.test(viewMatch[1])) {
      throw new ApiError(404, 'This view-only link is not valid. Ask your teacher for a new link.');
    }
    return handlePublicView(env, viewMatch[1]);
  }

  if (path === '/api/classes' && method === 'POST') return handleCreateClass(request, env);
  if (path === '/api/classes/join' && method === 'POST') return handleJoinClass(request, env);

  if (path === '/api/logout' && method === 'POST') {
    const token = getCookie(request, SESSION_COOKIE);
    if (token) {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    }
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(request, '', 0) });
  }

  if (path === '/api/class/export.csv' && method === 'GET') {
    const auth = await requireAuth(request, env);
    return handleExportClass(env, auth);
  }

  if (path === '/api/class') {
    const auth = await requireAuth(request, env);
    if (method === 'GET') return json(await loadClassState(env, auth.cls));
    if (method === 'PATCH') return handleUpdateClass(request, env, auth);
    if (method === 'DELETE') return handleDeleteClass(request, env, auth);
    throw new ApiError(405, 'Method not allowed.');
  }

  if (path === '/api/class/password' && method === 'POST') {
    const auth = await requireAuth(request, env);
    return handleChangePassword(request, env, auth);
  }

  if (path === '/api/class/code' && method === 'PUT') {
    const auth = await requireAuth(request, env);
    return handleUpdateClassCode(request, env, auth);
  }

  if (path === '/api/class/statuses' && method === 'PUT') {
    const auth = await requireAuth(request, env);
    return handleUpdateStatuses(request, env, auth);
  }

  if (path === '/api/students' && method === 'POST') {
    const auth = await requireAuth(request, env);
    return handleAddStudent(request, env, auth);
  }

  const viewLinkMatch = path.match(/^\/api\/students\/([A-Za-z0-9-]+)\/view-link$/);
  if (viewLinkMatch && method === 'POST') {
    const auth = await requireAuth(request, env);
    return handleRotateViewLink(env, auth, viewLinkMatch[1]);
  }

  const studentExportMatch = path.match(/^\/api\/students\/([A-Za-z0-9-]+)\/export\.csv$/);
  if (studentExportMatch && method === 'GET') {
    const auth = await requireAuth(request, env);
    return handleExportStudent(env, auth, studentExportMatch[1]);
  }

  const studentMatch = path.match(/^\/api\/students\/([A-Za-z0-9-]+)$/);
  if (studentMatch) {
    const auth = await requireAuth(request, env);
    if (method === 'PATCH') return handleUpdateStudent(request, env, auth, studentMatch[1]);
    if (method === 'DELETE') return handleDeleteStudent(env, auth, studentMatch[1]);
    throw new ApiError(405, 'Method not allowed.');
  }

  if (path === '/api/attendance' && method === 'PUT') {
    const auth = await requireAuth(request, env);
    return handleSaveAttendance(request, env, auth);
  }

  throw new ApiError(404, 'Not found.');
}

async function fetchAssets(request, env) {
  const response = await env.ASSETS.fetch(request);
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  const path = new URL(request.url).pathname;
  if (path === '/' || path.endsWith('.html')) {
    headers.set('Cache-Control', 'no-cache');
  } else if (path.endsWith('.css') || path.endsWith('.js') || path.endsWith('.svg')) {
    headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      try {
        if (!env.DB) throw new Error('D1 binding DB is missing.');
        await ensureSchema(env);
        return await route(request, env);
      } catch (err) {
        if (err instanceof ApiError) {
          const payload = { error: err.message };
          if (err.fields) payload.fields = err.fields;
          return json(payload, err.status);
        }
        console.error('Unhandled API error:', err);
        return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
      }
    }

    try {
      return await fetchAssets(request, env);
    } catch (err) {
      console.error('Asset error:', err);
      return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  },
};
