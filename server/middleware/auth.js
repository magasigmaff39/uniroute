// Bearer-token authentication. `optionalAuth` populates req.user when a valid token is present,
// `requireAuth` rejects the request otherwise, `requireAdmin` admits only admins. Tokens travel only in the
// Authorization header. A blocked account is treated as signed out everywhere, with the reason in the error.
import { resolveSession, toPublicUser } from '../services/auth.service.js';
import { activeBlock, blockedError, isAdminUser, logSecurityEvent } from '../services/security.service.js';
import { getStore, nowIso } from '../db/store.js';
import { forbidden, unauthorized } from '../utils/errors.js';

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

/** «Last seen» is written at most every 5 minutes per account and instance — enough for «active users». */
const seen = new Map();
function touchLastSeen(user) {
  const now = Date.now();
  if ((seen.get(user.id) || 0) > now - 5 * 60_000) return;
  seen.set(user.id, now);
  if (seen.size > 20_000) seen.clear();
  getStore()
    .then((store) => store.update('users', user.id, { lastSeenAt: nowIso() }))
    .catch(() => {});
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    const user = token ? await resolveSession(token) : null;
    const block = user ? activeBlock(user) : null;
    req.blocked = block;
    req.sessionToken = user && !block ? token : null;
    // The raw account (limits, block) stays on the request for the server; responses use the public view only.
    req.account = user && !block ? user : null;
    req.user = user && !block ? toPublicUser(user) : null;
    if (req.user) touchLastSeen(req.user);
    // Anonymous visitors may still use the chat: the frontend sends a stable guest id.
    const guest = req.headers['x-guest-id'];
    req.guestId = typeof guest === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(guest) ? guest : null;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req, _res, next) {
  if (req.blocked) {
    logSecurityEvent('blocked_access', { severity: 'info', detail: { until: req.blocked.until || null }, result: 'rejected' });
    return next(blockedError(req.blocked));
  }
  if (!req.user) return next(unauthorized('Войдите в аккаунт, чтобы продолжить'));
  next();
}

/** Admin API: the role is checked here on the server, never trusted from the client. */
export function requireAdmin(req, res, next) {
  requireAuth(req, res, (err) => {
    if (err) return next(err);
    if (!isAdminUser(req.account)) {
      logSecurityEvent('admin_access_denied', { severity: 'warning', result: 'rejected' });
      return next(forbidden('Раздел доступен только администраторам', 'ADMIN_ONLY'));
    }
    next();
  });
}
