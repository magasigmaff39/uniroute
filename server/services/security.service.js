// Security: the security log, brute-force protection of sign-in, account blocks and the admin role.
// Everything here is enforced on the server; the frontend only reflects it.
import crypto from 'node:crypto';
import { getStore, nowIso } from '../db/store.js';
import { config } from '../config.js';
import { HttpError } from '../utils/errors.js';
import { clientIp, currentRequest } from './requestContext.js';

// ---------------------------------------------------------------------------
// Security log
// ---------------------------------------------------------------------------

export const SECURITY_EVENT_TYPES = [
  'login_failed',
  'login_locked',
  'login_new_device',
  'password_changed',
  'password_reset_requested',
  'password_reset_failed',
  'password_reset_done',
  'account_blocked',
  'account_unblocked',
  'blocked_access',
  'admin_access_denied',
  'admin_action',
  'rate_limited',
  'ai_warning',
  'ai_throttled',
  'ai_alert',
  'ai_quota_exceeded',
  'ai_disabled',
];

/** Plain, bounded data for the log: strings cut, nesting limited, no functions or buffers. */
function compact(value, depth = 0) {
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value ?? null;
  if (typeof value === 'string') return value.slice(0, 500);
  if (depth > 3) return null;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => compact(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 30)) out[k] = compact(v, depth + 1);
    return out;
  }
  return null;
}

/**
 * Writes an event to the security log. Never throws: logging must not break the request it describes.
 * @param {string} type one of SECURITY_EVENT_TYPES
 * @param {{severity?: 'info'|'warning'|'critical', userId?: string|null, email?: string|null, detail?: object, result?: string}} [opts]
 */
export async function logSecurityEvent(type, { severity = 'info', userId, email, detail, result } = {}) {
  try {
    const req = currentRequest();
    const store = await getStore();
    const at = nowIso();
    const id = `sec_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    await store.set('security_logs', id, {
      type,
      severity,
      userId: userId ?? req?.user?.id ?? null,
      email: (email ?? req?.user?.email ?? null)?.toString().toLowerCase().slice(0, 200) ?? null,
      ip: req ? clientIp(req) : null,
      userAgent: String(req?.headers?.['user-agent'] || '').slice(0, 200),
      route: req ? `${req.method} ${String(req.originalUrl).split('?')[0]}`.slice(0, 160) : null,
      detail: compact(detail ?? null),
      result: result ?? null,
      at,
    });
  } catch (err) {
    console.warn('[security] could not write the log:', err?.message);
  }
}

// ---------------------------------------------------------------------------
// Admin role: e-mails listed in ADMIN_EMAILS, and only once the address is verified (OTP or Google), so nobody
// can become an admin by registering an unclaimed address first.
// ---------------------------------------------------------------------------

export function isAdminUser(user) {
  if (!user?.email || !user.isEmailVerified) return false;
  return config.adminEmails.includes(String(user.email).toLowerCase());
}

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

/** The block in force on an account document, or null (an expired temporary block no longer counts). */
export function activeBlock(userDoc) {
  const block = userDoc?.blocked;
  if (!block) return null;
  if (block.until && Date.parse(block.until) <= Date.now()) return null;
  return block;
}

export function blockedError(block) {
  const until = block.until ? new Date(block.until) : null;
  return new HttpError(
    403,
    until ? `Аккаунт временно ограничен до ${until.toISOString().slice(0, 16).replace('T', ' ')} UTC` : 'Аккаунт заблокирован администратором',
    'ACCOUNT_BLOCKED',
    { until: block.until || null, reason: block.publicReason || null },
  );
}

// ---------------------------------------------------------------------------
// Brute force: an account is locked after repeated failures, an IP after failures across many accounts.
// State lives in the store, so it survives restarts and is shared by every instance.
// ---------------------------------------------------------------------------

const WINDOW_MS = 15 * 60_000;
const ACCOUNT_MAX_FAILS = 8;
const IP_MAX_FAILS = 30;
/** 15, 30, 60, 120 and at most 240 minutes for the 1st, 2nd, … lock in a row. */
const lockMinutes = (locks) => Math.min(240, 15 * 2 ** locks);

const digest = (text) => crypto.createHash('sha256').update(String(text)).digest('hex').slice(0, 40);
const accountKey = (email) => `e_${digest(String(email).toLowerCase())}`;
const ipKey = (ip) => `ip_${digest(ip)}`;

async function guardDocs(email, ip) {
  const store = await getStore();
  const [account, network] = await Promise.all([store.get('login_guard', accountKey(email)), store.get('login_guard', ipKey(ip))]);
  return { store, account, network };
}

/** Throws 429 LOGIN_LOCKED while the account or the address is locked. */
export async function assertLoginAllowed(email) {
  const req = currentRequest();
  const ip = clientIp(req);
  const { account, network } = await guardDocs(email, ip);
  const now = Date.now();
  const lock = [account, network].find((g) => g?.lockedUntil && Date.parse(g.lockedUntil) > now);
  if (!lock) return;
  const minutes = Math.max(1, Math.ceil((Date.parse(lock.lockedUntil) - now) / 60_000));
  throw new HttpError(429, `Слишком много неудачных попыток входа. Попробуйте через ${minutes} мин.`, 'LOGIN_LOCKED', { retryAfterMinutes: minutes });
}

function nextGuard(prev, now, max) {
  const fails = (prev?.fails || []).filter((t) => now - t < WINDOW_MS).concat(now).slice(-60);
  const locks = prev?.lockedUntil && Date.parse(prev.lockedUntil) > now - 24 * 3_600_000 ? prev.locks || 0 : 0;
  if (fails.length >= max) {
    return { fails: [], locks: locks + 1, lockedUntil: new Date(now + lockMinutes(locks) * 60_000).toISOString(), justLocked: true };
  }
  return { fails, locks, lockedUntil: prev?.lockedUntil || null, justLocked: false };
}

export async function recordLoginFailure(email) {
  const req = currentRequest();
  const ip = clientIp(req);
  const { store, account, network } = await guardDocs(email, ip);
  const now = Date.now();
  const a = nextGuard(account, now, ACCOUNT_MAX_FAILS);
  const n = nextGuard(network, now, IP_MAX_FAILS);
  await Promise.all([
    store.set('login_guard', accountKey(email), { kind: 'account', fails: a.fails, locks: a.locks, lockedUntil: a.lockedUntil, updatedAt: nowIso() }),
    store.set('login_guard', ipKey(ip), { kind: 'ip', fails: n.fails, locks: n.locks, lockedUntil: n.lockedUntil, updatedAt: nowIso() }),
  ]);
  await logSecurityEvent('login_failed', { severity: 'info', email, detail: { recentFailures: a.fails.length || ACCOUNT_MAX_FAILS }, result: 'rejected' });
  if (a.justLocked) await logSecurityEvent('login_locked', { severity: 'warning', email, detail: { scope: 'account', minutes: lockMinutes(a.locks - 1) }, result: 'locked' });
  if (n.justLocked) await logSecurityEvent('login_locked', { severity: 'critical', email, detail: { scope: 'ip', minutes: lockMinutes(n.locks - 1), failuresFromIp: IP_MAX_FAILS }, result: 'locked' });
}

/** Lifts an account's sign-in lock (after the owner proved the address with a reset code). */
export async function clearLoginLock(email) {
  const store = await getStore();
  await store.remove('login_guard', accountKey(email)).catch(() => false);
}

/** Clears the account's failures and notes a sign-in from a new device or address. */
export async function recordLoginSuccess(userDoc) {
  const req = currentRequest();
  const ip = clientIp(req);
  const userAgent = String(req?.headers?.['user-agent'] || '').slice(0, 200);
  const store = await getStore();
  await store.remove('login_guard', accountKey(userDoc.email)).catch(() => false);
  const known = Array.isArray(userDoc.knownDevices) ? userDoc.knownDevices : [];
  const device = digest(`${userAgent}`);
  const network = digest(ip);
  const seenDevice = known.some((d) => d.device === device);
  const seenNetwork = known.some((d) => d.network === network);
  if (known.length && !seenDevice && !seenNetwork) {
    await logSecurityEvent('login_new_device', { severity: 'info', userId: userDoc.id, email: userDoc.email, detail: { userAgent }, result: 'allowed' });
  }
  const entry = { device, network, at: nowIso() };
  const next = [entry, ...known.filter((d) => !(d.device === device && d.network === network))].slice(0, 8);
  return { knownDevices: next, lastLoginIp: ip };
}
