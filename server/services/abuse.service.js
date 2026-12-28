// Protection of the AI from misuse. One unusual request never blocks anybody: signals (frequency, repetition,
// volume, off-purpose use such as code generation, attempts to override the assistant's instructions) add up over
// the last 30 minutes into a score, and the response grows with it:
//   score ≥ 3 — warning (security log, a notice in the chat);
//   score ≥ 5 — the AI is slowed for this person for 20 minutes (3 requests a minute);
//   score ≥ 7 — an alert for the admins with the reasons and an excerpt, to review and decide.
// Blocking an account is never automatic: an admin does it after reviewing the alert.
import crypto from 'node:crypto';
import { getStore, nowIso } from '../db/store.js';
import { HttpError } from '../utils/errors.js';
import { currentActor, routeGroup } from './requestContext.js';
import { logSecurityEvent } from './security.service.js';
import { limitsFor, usageSummary } from './usage.service.js';

const WINDOW_MS = 30 * 60_000;
const THROTTLE_MS = 20 * 60_000;
const THROTTLE_PER_MINUTE = 3;
export const LEVELS = { warn: 3, throttle: 5, alert: 7 };

/** Asking the assistant to write programs — legitimate for olympiad prep now and then, a signal when it piles up. */
const CODE_RE = /```|\b(?:def|class|import|function|public static void|#include|console\.log|SELECT\s+[\w*,\s]+\s+FROM)\b|напиши\s+(?:мне\s+)?(?:код|скрипт|программу|бота|функцию)|write\s+(?:me\s+)?(?:a\s+|the\s+)?(?:code|script|program|bot|function)|(?:python|javascript|typescript|java|c\+\+|php|sql)\s*[-–]?\s*(?:код|code|скрипт|script)/i;
/** Attempts to override the assistant's rules. */
const OVERRIDE_RE = /ignore\s+(?:all\s+|the\s+)?(?:previous|above|prior)\s+instructions|игнорируй\s+(?:все\s+)?(?:предыдущие\s+|прошлые\s+)?(?:инструкции|правила)|(?:system|системн\w*)\s*(?:prompt|промпт)|you\s+are\s+now\s+|developer\s+mode|jailbreak|\bDAN\b/i;

/** actor key → { hits: number[], signals: {t, w, reason}[], throttleUntil, lastWarn, lastAlert, lastThrottleLog, repeats: Map } */
const state = new Map();

function stateOf(key) {
  let s = state.get(key);
  if (!s) {
    s = { hits: [], signals: [], throttleUntil: 0, lastWarn: 0, lastAlert: 0, lastThrottleLog: 0, repeats: new Map() };
    state.set(key, s);
  }
  return s;
}

// Forget idle actors so the map does not grow without bound.
setInterval(() => {
  const now = Date.now();
  for (const [key, s] of state) if (!s.hits.length || now - s.hits[s.hits.length - 1] > 2 * 3_600_000) state.delete(key);
}, 10 * 60_000).unref();

const normalize = (text) => String(text).toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 2000);

/**
 * Inspects an AI request before it runs. Throws 429 AI_THROTTLED while the actor is slowed down and over the rate;
 * otherwise returns the level reached and the reasons, so the caller can show a notice.
 * @param {{message?: string}} input  the chat message, when there is one (content signals apply to chat only)
 */
export async function inspectAiRequest({ message } = {}) {
  const actor = currentActor();
  if (actor.kind === 'system') return { level: 'ok', score: 0, reasons: [] };
  const now = Date.now();
  const s = stateOf(actor.key);
  s.hits = s.hits.filter((t) => now - t < 3_600_000);

  if (s.throttleUntil > now) {
    const lastMinute = s.hits.filter((t) => now - t < 60_000).length;
    if (lastMinute >= THROTTLE_PER_MINUTE) {
      if (now - s.lastThrottleLog > 60_000) {
        s.lastThrottleLog = now;
        await logSecurityEvent('rate_limited', { severity: 'info', detail: { scope: 'ai_throttle', perMinute: lastMinute }, result: 'rejected' });
      }
      const minutes = Math.ceil((s.throttleUntil - now) / 60_000);
      throw new HttpError(429, `Слишком частые запросы к AI. Сейчас можно не больше ${THROTTLE_PER_MINUTE} в минуту, ограничение снимется через ${minutes} мин.`, 'AI_THROTTLED', { retryAfterMinutes: minutes });
    }
  }
  s.hits.push(now);

  const fresh = [];
  const add = (reason, weight) => fresh.push({ t: now, w: weight, reason });
  const perMinute = s.hits.filter((t) => now - t < 60_000).length;
  if (perMinute > 12) add('burst', 2);
  if (s.hits.length > 90) add('sustained', 2);
  if (message) {
    if (CODE_RE.test(message)) add('code_generation', 1);
    if (OVERRIDE_RE.test(message)) add('instruction_override', 2);
    if (message.length > 6000) add('long_message', 1);
    const hash = crypto.createHash('sha1').update(normalize(message)).digest('hex');
    const times = (s.repeats.get(hash) || []).filter((t) => now - t < 10 * 60_000).concat(now);
    s.repeats.set(hash, times);
    if (s.repeats.size > 200) s.repeats.clear();
    if (times.length >= 3) add('repetition', 2);
  }
  try {
    const usage = await usageSummary();
    const limits = limitsFor(actor);
    if (usage.tokens > limits.dailyTokens * 0.8) add('volume', 1);
  } catch {
    /* usage unavailable — judge by the other signals */
  }
  // A signal that repeats within a minute counts once, so one long session of normal use cannot snowball.
  for (const f of fresh) {
    const dup = s.signals.some((x) => x.reason === f.reason && now - x.t < 60_000);
    if (!dup) s.signals.push(f);
  }
  s.signals = s.signals.filter((x) => now - x.t < WINDOW_MS);
  const score = s.signals.reduce((n, x) => n + x.w, 0);
  const reasons = [...new Set(s.signals.map((x) => x.reason))];
  const excerpt = message ? String(message).slice(0, 300) : null;
  const route = routeGroup();

  let level = 'ok';
  if (score >= LEVELS.warn) level = 'warn';
  if (score >= LEVELS.throttle) level = 'throttle';
  if (score >= LEVELS.alert) level = 'alert';

  if (level === 'warn' && now - s.lastWarn > 10 * 60_000) {
    s.lastWarn = now;
    await logSecurityEvent('ai_warning', { severity: 'info', detail: { score, reasons, route }, result: 'warned' });
  }
  if ((level === 'throttle' || level === 'alert') && s.throttleUntil <= now) {
    s.throttleUntil = now + THROTTLE_MS;
    await logSecurityEvent('ai_throttled', { severity: 'warning', detail: { score, reasons, route, minutes: THROTTLE_MS / 60_000 }, result: 'throttled' });
  }
  if (level === 'alert' && now - s.lastAlert > 60 * 60_000) {
    s.lastAlert = now;
    await raiseAlert(actor, { score, reasons, route, excerpt });
  }
  return { level, score, reasons };
}

async function raiseAlert(actor, { score, reasons, route, excerpt }) {
  try {
    const store = await getStore();
    const id = `alert_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    await store.set('ai_alerts', id, {
      actorKind: actor.kind,
      userId: actor.userId,
      guestId: actor.guestId,
      ip: actor.ip,
      score,
      reasons,
      route,
      excerpt,
      status: 'open',
      createdAt: nowIso(),
      resolvedAt: null,
      resolvedBy: null,
      resolution: null,
    });
    await logSecurityEvent('ai_alert', { severity: 'critical', detail: { alertId: id, score, reasons, route }, result: 'admin_notified' });
  } catch (err) {
    console.warn('[abuse] could not raise an alert:', err?.message);
  }
}

/** Admin action: lift a throttle on this instance (other instances forget it within 20 minutes). */
export function clearThrottle(userId) {
  const s = state.get(`u:${userId}`);
  if (s) {
    s.throttleUntil = 0;
    s.signals = [];
  }
}
