// Fixed-window in-memory rate limiter. A signed-in user is limited per account (changing networks does not reset
// the limit), a visitor per IP address. Per instance: on several instances each enforces its own window, which is
// why the AI also has daily quotas in the database (services/usage.service.js).
import { config } from '../config.js';
import { tooMany } from '../utils/errors.js';
import { clientIp } from '../services/requestContext.js';
import { logSecurityEvent } from '../services/security.service.js';

const buckets = new Map();

function keyFor(req, scope) {
  return req.user?.id ? `${scope}|u:${req.user.id}` : `${scope}|ip:${clientIp(req)}`;
}

export function rateLimit(scope, limit) {
  const windowMs = config.rateLimit.windowMs;
  return (req, res, next) => {
    const key = keyFor(req, scope);
    const now = Date.now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs, logged: false };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      if (!bucket.logged) {
        bucket.logged = true;
        logSecurityEvent('rate_limited', { severity: scope === 'auth' ? 'warning' : 'info', detail: { scope, limit, windowSec: windowMs / 1000 }, result: 'rejected' });
      }
      return next(tooMany());
    }
    next();
  };
}

// Sweep stale buckets so the map does not grow forever.
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, config.rateLimit.windowMs).unref();

export const generalLimiter = rateLimit('general', config.rateLimit.general);
export const aiLimiter = rateLimit('ai', config.rateLimit.ai);
export const authLimiter = rateLimit('auth', config.rateLimit.auth);
