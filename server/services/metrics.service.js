// Operational metrics for the admin panel: API requests, errors (backend and frontend), AI calls and tokens, load
// and health. Counters are kept per instance in memory and flushed into hourly documents that belong to that
// instance (`metrics/{hour}_{instance}`), so instances never overwrite each other; the panel sums them.
import crypto from 'node:crypto';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { getStore, nowIso } from '../db/store.js';
import { config } from '../config.js';
import { routeGroup } from './requestContext.js';

export const INSTANCE_ID = crypto.randomBytes(4).toString('hex');
const STARTED_AT = Date.now();
const loopDelay = monitorEventLoopDelay({ resolution: 20 });
loopDelay.enable();

let inFlight = 0;
/** Completed requests of the last minutes, for «current load». */
const recent = [];
/** hourKey → counters of this instance. */
const hours = new Map();
const dirty = new Set();

const hourKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 13); // 2026-11-09T14

function bucket(t = Date.now()) {
  const key = hourKey(t);
  let b = hours.get(key);
  if (!b) {
    b = { hour: key, requests: 0, status2xx: 0, status3xx: 0, status4xx: 0, status5xx: 0, latencyMsTotal: 0, aiCalls: 0, aiFailures: 0, aiTokens: 0, frontendErrors: 0, routes: {} };
    hours.set(key, b);
  }
  dirty.add(key);
  return b;
}

/** Counts every /api request: status class, latency, route group. */
export function metricsMiddleware(req, res, next) {
  if (!req.path.startsWith('/api')) return next();
  const t0 = performance.now();
  inFlight += 1;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    inFlight -= 1;
    const ms = performance.now() - t0;
    const b = bucket();
    b.requests += 1;
    b.latencyMsTotal += Math.round(ms);
    const cls = Math.floor(res.statusCode / 100);
    if (cls >= 2 && cls <= 5) b[`status${cls}xx`] += 1;
    const group = routeGroup(req.originalUrl);
    b.routes[group] = (b.routes[group] || 0) + 1;
    const now = Date.now();
    recent.push(now);
    while (recent.length && now - recent[0] > 5 * 60_000) recent.shift();
  };
  res.on('finish', finish);
  res.on('close', finish);
  next();
}

export function recordAiCall({ tokens = 0, ok = true } = {}) {
  const b = bucket();
  b.aiCalls += 1;
  b.aiTokens += tokens;
  if (!ok) b.aiFailures += 1;
}

const recentErrors = new Map();

/**
 * Stores an error (5xx on the backend, or one reported by a browser). The same message from the same place is
 * kept once a minute, so a loop of errors cannot flood the database.
 */
export async function recordError({ source = 'backend', message, route = null, stack = null, status = null, userId = null, url = null, userAgent = null }) {
  const text = String(message || 'Error').slice(0, 500);
  const key = `${source}|${route}|${text}`;
  const now = Date.now();
  if (recentErrors.get(key) > now - 60_000) return;
  recentErrors.set(key, now);
  if (recentErrors.size > 500) for (const [k, t] of recentErrors) if (t < now - 60_000) recentErrors.delete(k);
  if (source === 'frontend') bucket().frontendErrors += 1;
  try {
    const store = await getStore();
    const id = `err_${now.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    await store.set('error_logs', id, {
      source,
      message: text,
      route: route ? String(route).slice(0, 200) : null,
      url: url ? String(url).slice(0, 300) : null,
      stack: stack ? String(stack).slice(0, 2000) : null,
      status,
      userId,
      userAgent: userAgent ? String(userAgent).slice(0, 200) : null,
      instance: INSTANCE_ID,
      at: nowIso(),
    });
  } catch (err) {
    console.warn('[metrics] could not store an error:', err?.message);
  }
}

/** Writes this instance's changed hours to the store. Called on a timer and before the panel reads. */
export async function flushMetrics() {
  if (!dirty.size) return;
  const store = await getStore();
  const keys = [...dirty];
  dirty.clear();
  await Promise.all(keys.map((key) => store.set('metrics', `${key}_${INSTANCE_ID}`, { ...hours.get(key), instance: INSTANCE_ID, updatedAt: nowIso() }).catch(() => dirty.add(key))));
  // Keep only the last two days in memory; older hours are already in the store.
  const cutoff = hourKey(Date.now() - 48 * 3_600_000);
  for (const key of hours.keys()) if (key < cutoff && !dirty.has(key)) hours.delete(key);
}

setInterval(() => flushMetrics().catch(() => {}), 5 * 60_000).unref();

/** Live state of this instance plus a timed round trip to the database. */
export async function health() {
  const now = Date.now();
  let db = { ok: false, latencyMs: null, driver: config.db.driver, error: null };
  try {
    const t0 = performance.now();
    const store = await getStore();
    await store.get('meta', 'health-ping');
    db = { ok: true, latencyMs: Math.round((performance.now() - t0) * 10) / 10, driver: store.driver, error: null };
  } catch (err) {
    db.error = String(err?.message || err).slice(0, 200);
  }
  const mem = process.memoryUsage();
  return {
    instance: INSTANCE_ID,
    node: process.version,
    uptimeSec: Math.round((now - STARTED_AT) / 1000),
    memory: { rssMb: Math.round(mem.rss / 1048576), heapUsedMb: Math.round(mem.heapUsed / 1048576) },
    eventLoopLagMs: { p50: Math.round(loopDelay.percentile(50) / 1e5) / 10, p99: Math.round(loopDelay.percentile(99) / 1e5) / 10 },
    load: { inFlight, lastMinute: recent.filter((t) => now - t <= 60_000).length, last5Minutes: recent.length },
    db,
  };
}
