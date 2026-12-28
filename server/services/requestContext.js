// Request context carried through every await of a request (AsyncLocalStorage). Lets deep code — the LLM layer,
// the security log — know who is asking without threading `req` through every service signature.
import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage();

/** Express middleware: everything after it runs inside the request's context. */
export function contextMiddleware(req, _res, next) {
  storage.run({ req, startedAt: Date.now() }, next);
}

/** The current request, or null for background work (timers, maintenance). */
export function currentRequest() {
  return storage.getStore()?.req || null;
}

/** Who is acting: a signed-in user, else a guest (guest id + IP), else the system. */
export function currentActor() {
  const req = currentRequest();
  if (!req) return { kind: 'system', key: 'system', userId: null, guestId: null, ip: null };
  const ip = clientIp(req);
  if (req.user?.id) return { kind: 'user', key: `u:${req.user.id}`, userId: req.user.id, guestId: null, ip };
  return { kind: 'guest', key: `ip:${ip}`, userId: null, guestId: req.guestId || null, ip };
}

export function clientIp(req) {
  return String(req?.ip || req?.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

/** The route group of the current request for statistics: '/api/ai/chat/stream' → 'ai/chat'. */
export function routeGroup(url = currentRequest()?.originalUrl || '') {
  const parts = String(url).split('?')[0].replace(/^\/api\/?/, '').split('/').filter(Boolean);
  return parts.slice(0, 2).join('/') || 'root';
}
