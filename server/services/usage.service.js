// AI accounting: every model call is recorded with its tokens (as reported by the provider, or estimated when the
// provider gives none), per-actor daily totals are kept, and daily quotas are enforced before a call is made.
// Translations of the interface are recorded but do not use up a person's quota.
import crypto from 'node:crypto';
import { getStore, nowIso } from '../db/store.js';
import { config } from '../config.js';
import { HttpError } from '../utils/errors.js';
import { currentActor, currentRequest, routeGroup } from './requestContext.js';
import { logSecurityEvent } from './security.service.js';
import { INSTANCE_ID, recordAiCall } from './metrics.service.js';

const NOT_COUNTED = new Set(['ai/translate']);

const today = () => new Date().toISOString().slice(0, 10);
const keyId = (key) => crypto.createHash('sha1').update(key).digest('hex').slice(0, 24);

/** Normalises provider usage objects to { input, output, total }. */
export function normalizeUsage(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const input = Number(usage.promptTokenCount ?? usage.prompt_tokens ?? usage.input_tokens ?? 0) || 0;
  const output = Number((usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0)) || Number(usage.completion_tokens ?? usage.output_tokens ?? 0) || 0;
  const total = Number(usage.totalTokenCount ?? usage.total_tokens ?? 0) || input + output;
  if (!total) return null;
  return { input, output, total };
}

/** About four characters per token — used only when the provider did not report usage. */
const estimate = (chars) => Math.ceil(Math.max(0, chars) / 4);

// ----- Daily totals: an in-memory view per actor, loaded from the store and flushed per instance -----

/** actor key → { day, tokens, requests, loadedAt, pendingTokens, pendingRequests } */
const daily = new Map();

async function dailyTotals(actorKey) {
  const day = today();
  const cached = daily.get(actorKey);
  if (cached && cached.day === day && Date.now() - cached.loadedAt < 60_000) return cached;
  const store = await getStore();
  const rows = await store.find('ai_daily', { where: [['actorId', '==', keyId(actorKey)], ['day', '==', day]] });
  // This instance's own row is replaced by its in-memory pending counts, which are newer.
  const others = rows.filter((r) => r.instance !== INSTANCE_ID);
  const mine = cached && cached.day === day ? cached : { pendingTokens: 0, pendingRequests: 0 };
  const own = rows.find((r) => r.instance === INSTANCE_ID);
  const pendingTokens = Math.max(mine.pendingTokens || 0, own?.tokens || 0);
  const pendingRequests = Math.max(mine.pendingRequests || 0, own?.requests || 0);
  const fresh = {
    day,
    loadedAt: Date.now(),
    tokens: others.reduce((n, r) => n + (r.tokens || 0), 0) + pendingTokens,
    requests: others.reduce((n, r) => n + (r.requests || 0), 0) + pendingRequests,
    pendingTokens,
    pendingRequests,
  };
  daily.set(actorKey, fresh);
  return fresh;
}

async function addToDaily(actor, tokens, counted) {
  if (!counted) return;
  const t = await dailyTotals(actor.key);
  t.tokens += tokens;
  t.requests += 1;
  t.pendingTokens += tokens;
  t.pendingRequests += 1;
  const store = await getStore();
  await store.set('ai_daily', `${t.day}_${keyId(actor.key)}_${INSTANCE_ID}`, {
    day: t.day,
    actorId: keyId(actor.key),
    actorKind: actor.kind,
    userId: actor.userId,
    ip: actor.kind === 'guest' ? actor.ip : null,
    tokens: t.pendingTokens,
    requests: t.pendingRequests,
    instance: INSTANCE_ID,
    updatedAt: nowIso(),
  });
}

// ----- Limits -----

/** The limits in force for the current actor: personal ones set by an admin win over the defaults. */
export function limitsFor(actor, account = currentRequest()?.account) {
  const q = config.aiQuota;
  if (actor.kind === 'guest') return { dailyTokens: q.guestDailyTokens, dailyRequests: q.guestDailyRequests, disabled: false, personal: false };
  const personal = account?.aiLimits || null;
  return {
    dailyTokens: Number.isFinite(personal?.dailyTokens) ? personal.dailyTokens : q.userDailyTokens,
    dailyRequests: Number.isFinite(personal?.dailyRequests) ? personal.dailyRequests : q.userDailyRequests,
    disabled: Boolean(personal?.disabled),
    personal: Boolean(personal),
  };
}

const quotaLogged = new Map();

/** Throws before a model call when the actor's AI access is switched off or today's budget is spent. */
export async function assertAiAllowed() {
  const actor = currentActor();
  if (actor.kind === 'system' || NOT_COUNTED.has(routeGroup())) return;
  const limits = limitsFor(actor);
  if (limits.disabled) {
    await logSecurityEvent('ai_disabled', { severity: 'info', result: 'rejected' });
    throw new HttpError(403, 'Доступ к AI для этого аккаунта ограничен администратором', 'AI_DISABLED');
  }
  const t = await dailyTotals(actor.key);
  if (t.tokens >= limits.dailyTokens || t.requests >= limits.dailyRequests) {
    const stamp = `${actor.key}|${t.day}`;
    if (!quotaLogged.has(stamp)) {
      quotaLogged.set(stamp, true);
      await logSecurityEvent('ai_quota_exceeded', { severity: 'warning', detail: { tokens: t.tokens, requests: t.requests, limits }, result: 'rejected' });
    }
    const reset = new Date(`${t.day}T00:00:00.000Z`);
    reset.setUTCDate(reset.getUTCDate() + 1);
    throw new HttpError(429, 'Дневной лимит AI исчерпан — он обновится завтра', 'AI_QUOTA', { resetAt: reset.toISOString(), limits: { tokens: limits.dailyTokens, requests: limits.dailyRequests } });
  }
}

/** Today's use and the limits of the current actor (shown to the person and to admins). */
export async function usageSummary() {
  const actor = currentActor();
  const t = await dailyTotals(actor.key);
  return { day: t.day, tokens: t.tokens, requests: t.requests, limits: limitsFor(actor) };
}

/**
 * Records one model call. Never throws — accounting must not break an answer the person is waiting for.
 * @param {{provider?: string, model?: string, usage?: object, promptChars?: number, outputChars?: number, latencyMs?: number, ok?: boolean, error?: string}} call
 */
export async function recordAiUsage({ provider = 'unknown', model = 'unknown', usage, promptChars = 0, outputChars = 0, latencyMs = 0, ok = true, error = null }) {
  try {
    const actor = currentActor();
    const reported = normalizeUsage(usage);
    const tokens = reported || (ok ? { input: estimate(promptChars), output: estimate(outputChars), total: estimate(promptChars) + estimate(outputChars) } : { input: 0, output: 0, total: 0 });
    const route = routeGroup();
    const counted = !NOT_COUNTED.has(route) && actor.kind !== 'system';
    recordAiCall({ tokens: tokens.total, ok });
    const store = await getStore();
    const now = nowIso();
    await store.set('ai_usage', `ai_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`, {
      actorId: keyId(actor.key),
      actorKind: actor.kind,
      userId: actor.userId,
      guestId: actor.guestId,
      ip: actor.ip,
      route,
      provider,
      model: String(model).slice(0, 80),
      inputTokens: tokens.input,
      outputTokens: tokens.output,
      totalTokens: tokens.total,
      estimated: !reported,
      latencyMs: Math.round(latencyMs),
      ok,
      error: error ? String(error).slice(0, 200) : null,
      day: now.slice(0, 10),
      at: now,
    });
    if (actor.kind !== 'system') await addToDaily(actor, tokens.total, counted && ok);
  } catch (err) {
    console.warn('[usage] could not record an AI call:', err?.message);
  }
}
