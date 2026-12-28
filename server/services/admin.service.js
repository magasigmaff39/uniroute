// Queries and actions of the admin panel. Read-only aggregations for the dashboard; every action (block, unblock,
// limits, notes, alerts) is checked on input, written to the security log as an admin action, and attributed to
// the admin who did it.
import crypto from 'node:crypto';
import { getStore, nowIso } from '../db/store.js';
import { config } from '../config.js';
import { badRequest, notFound } from '../utils/errors.js';
import { toPublicUser, destroyAllSessions } from './auth.service.js';
import { activeBlock, isAdminUser, logSecurityEvent, SECURITY_EVENT_TYPES } from './security.service.js';
import { flushMetrics, health } from './metrics.service.js';
import { aiStatus } from './ai.service.js';
import { mailStatus } from './mail.service.js';
import { clearThrottle } from './abuse.service.js';

const DAY_MS = 86_400_000;
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);

function daysBetween(fromDay, toDay) {
  const out = [];
  for (let t = Date.parse(`${fromDay}T00:00:00Z`); t <= Date.parse(`${toDay}T00:00:00Z`); t += DAY_MS) out.push(isoDay(t));
  return out;
}

/** The admin's view of an account: no password hash, no salt, no device fingerprints. */
export function adminUserView(doc) {
  if (!doc) return null;
  const block = activeBlock(doc);
  return {
    ...toPublicUser(doc),
    role: isAdminUser(doc) ? 'admin' : 'user',
    lastSeenAt: doc.lastSeenAt || null,
    lastLoginIp: doc.lastLoginIp || null,
    blocked: block ? { until: block.until || null, reason: block.reason || '', publicReason: block.publicReason || '', at: block.at, by: block.by } : null,
    aiLimits: doc.aiLimits || null,
  };
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export async function overview({ days = 7 } = {}) {
  await flushMetrics();
  const store = await getStore();
  const now = Date.now();
  const since = new Date(now - days * DAY_MS).toISOString();
  const sinceDay = since.slice(0, 10);
  const today = isoDay(now);
  const [usersTotal, newUsers, activeInPeriod, activeDay, tests, aiDaily, aiCalls, metricRows, openAlerts, securityRows, errorRows] = await Promise.all([
    store.count('users'),
    store.find('users', { where: [['createdAt', '>=', since]] }),
    store.count('users', { where: [['lastSeenAt', '>=', since]] }),
    store.count('users', { where: [['lastSeenAt', '>=', new Date(now - DAY_MS).toISOString()]] }),
    store.find('test_results', { where: [['at', '>=', since]] }),
    store.find('ai_daily', { where: [['day', '>=', sinceDay]] }),
    store.find('ai_usage', { where: [['at', '>=', since]], orderBy: [['at', 'desc']], limit: 5000 }),
    store.find('metrics', { where: [['hour', '>=', since.slice(0, 13)]] }),
    store.count('ai_alerts', { where: [['status', '==', 'open']] }),
    store.find('security_logs', { where: [['at', '>=', since]], orderBy: [['at', 'desc']], limit: 5000 }),
    store.find('error_logs', { where: [['at', '>=', since]], orderBy: [['at', 'desc']], limit: 2000 }),
  ]);

  const series = new Map(daysBetween(sinceDay, today).map((day) => [day, { day, registrations: 0, tests: 0, aiRequests: 0, aiTokens: 0, apiRequests: 0, errors5xx: 0, frontendErrors: 0, securityEvents: 0 }]));
  const at = (iso) => series.get(String(iso).slice(0, 10));
  for (const u of newUsers) {
    const s = at(u.createdAt);
    if (s) s.registrations += 1;
  }
  for (const r of tests) {
    const s = at(r.at);
    if (s) s.tests += 1;
  }
  for (const d of aiDaily) {
    const s = at(d.day);
    if (s) {
      s.aiRequests += d.requests || 0;
      s.aiTokens += d.tokens || 0;
    }
  }
  const routes = {};
  let latencyTotal = 0;
  let requestsTotal = 0;
  for (const m of metricRows) {
    const s = at(String(m.hour).slice(0, 10));
    if (s) {
      s.apiRequests += m.requests || 0;
      s.errors5xx += m.status5xx || 0;
      s.frontendErrors += m.frontendErrors || 0;
    }
    latencyTotal += m.latencyMsTotal || 0;
    requestsTotal += m.requests || 0;
    for (const [group, n] of Object.entries(m.routes || {})) routes[group] = (routes[group] || 0) + n;
  }
  for (const e of securityRows) {
    const s = at(e.at);
    if (s) s.securityEvents += 1;
  }

  // AI by model and by feature, from the individual calls (the most recent 5000 of the period).
  const byModel = {};
  const byRoute = {};
  let estimated = 0;
  let failures = 0;
  for (const c of aiCalls) {
    const model = `${c.provider}/${c.model}`;
    byModel[model] = byModel[model] || { calls: 0, tokens: 0 };
    byModel[model].calls += 1;
    byModel[model].tokens += c.totalTokens || 0;
    byRoute[c.route] = byRoute[c.route] || { calls: 0, tokens: 0 };
    byRoute[c.route].calls += 1;
    byRoute[c.route].tokens += c.totalTokens || 0;
    if (c.estimated) estimated += 1;
    if (!c.ok) failures += 1;
  }

  // Heaviest AI users of the period (accounts and guests), from the daily totals.
  const byActor = new Map();
  for (const d of aiDaily) {
    const cur = byActor.get(d.actorId) || { actorId: d.actorId, kind: d.actorKind, userId: d.userId, ip: d.ip, tokens: 0, requests: 0 };
    cur.tokens += d.tokens || 0;
    cur.requests += d.requests || 0;
    byActor.set(d.actorId, cur);
  }
  const topActors = [...byActor.values()].sort((a, b) => b.tokens - a.tokens).slice(0, 10);
  const ids = topActors.filter((a) => a.userId).map((a) => a.userId);
  const owners = await Promise.all(ids.map((id) => store.get('users', id)));
  const emailOf = new Map(owners.filter(Boolean).map((u) => [u.id, u.email]));

  const securityByType = {};
  for (const e of securityRows) securityByType[e.type] = (securityByType[e.type] || 0) + 1;
  const errorsBySource = { backend: 0, frontend: 0 };
  for (const e of errorRows) errorsBySource[e.source === 'frontend' ? 'frontend' : 'backend'] += 1;

  return {
    period: { days, since, until: new Date(now).toISOString() },
    users: { total: usersTotal, newInPeriod: newUsers.length, activeInPeriod, activeDay },
    tests: { inPeriod: tests.length },
    ai: {
      requests: aiDaily.reduce((n, d) => n + (d.requests || 0), 0),
      tokens: aiDaily.reduce((n, d) => n + (d.tokens || 0), 0),
      callsSampled: aiCalls.length,
      failures,
      estimatedShare: aiCalls.length ? Math.round((estimated / aiCalls.length) * 100) : 0,
      byModel: Object.entries(byModel).map(([model, v]) => ({ model, ...v })).sort((a, b) => b.tokens - a.tokens),
      byRoute: Object.entries(byRoute).map(([route, v]) => ({ route, ...v })).sort((a, b) => b.tokens - a.tokens),
      topActors: topActors.map((a) => ({ ...a, email: a.userId ? emailOf.get(a.userId) || null : null })),
      openAlerts,
      quota: config.aiQuota,
    },
    api: {
      requests: requestsTotal,
      avgLatencyMs: requestsTotal ? Math.round(latencyTotal / requestsTotal) : 0,
      byRoute: Object.entries(routes).map(([route, n]) => ({ route, requests: n })).sort((a, b) => b.requests - a.requests).slice(0, 12),
    },
    errors: { ...errorsBySource, recent: errorRows.slice(0, 15) },
    security: { byType: securityByType, total: securityRows.length },
    series: [...series.values()],
    health: await systemHealth(),
  };
}

export async function systemHealth() {
  const ai = aiStatus();
  const mail = mailStatus();
  return {
    ...(await health()),
    storage: { db: config.db.driver, files: config.files.driver },
    ai: { primary: ai.primary, gemini: Boolean(ai.gemini?.configured ?? ai.gemini), groq: Boolean(ai.groq?.configured) },
    mail: { configured: mail.configured, verified: mail.verified },
    admins: config.adminEmails.length,
  };
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

/** Search by id (usr_…), e-mail (prefix) or name (among the most recent accounts). */
export async function listUsers({ q = '', limit = 30, blockedOnly = false } = {}) {
  const store = await getStore();
  const query = String(q).trim().toLowerCase();
  let rows;
  if (query.startsWith('usr_')) {
    const one = await store.get('users', query);
    rows = one ? [one] : [];
  } else if (query.includes('@')) {
    rows = await store.find('users', { where: [['email', '>=', query], ['email', '<', `${query}`]], orderBy: [['email', 'asc']], limit: 50 });
  } else {
    rows = await store.find('users', { orderBy: [['createdAt', 'desc']], limit: query || blockedOnly ? 1000 : limit });
    if (query) rows = rows.filter((u) => `${u.firstName || ''} ${u.lastName || ''} ${u.email || ''}`.toLowerCase().includes(query));
  }
  if (blockedOnly) rows = rows.filter((u) => activeBlock(u));
  return { items: rows.slice(0, limit).map(adminUserView), total: await store.count('users') };
}

export async function userDetail(id) {
  const store = await getStore();
  const user = await store.get('users', id);
  if (!user) throw notFound('Пользователь не найден', 'USER_NOT_FOUND');
  const since = isoDay(Date.now() - 30 * DAY_MS);
  const byUser = [['userId', '==', id]];
  const [profile, tasks, documents, portfolio, chat, aiDaily, aiCalls, security, blocks, notes, alerts, tests] = await Promise.all([
    store.get('profiles', id),
    store.count('tasks', { where: byUser }),
    store.count('documents', { where: byUser }),
    store.count('portfolio_items', { where: byUser }),
    store.count('chat_messages', { where: byUser }),
    store.find('ai_daily', { where: byUser }),
    store.find('ai_usage', { where: byUser, orderBy: [['at', 'desc']], limit: 40, indexed: true }),
    store.find('security_logs', { where: byUser, orderBy: [['at', 'desc']], limit: 60, indexed: true }),
    store.find('user_blocks', { where: byUser, orderBy: [['at', 'desc']] }),
    store.find('admin_notes', { where: byUser, orderBy: [['at', 'desc']] }),
    store.find('ai_alerts', { where: byUser, orderBy: [['createdAt', 'desc']] }),
    store.find('test_results', { where: byUser, orderBy: [['at', 'desc']], limit: 20, indexed: true }),
  ]);
  const days = new Map(daysBetween(since, isoDay(Date.now())).map((day) => [day, { day, tokens: 0, requests: 0 }]));
  for (const d of aiDaily) {
    const s = days.get(d.day);
    if (s) {
      s.tokens += d.tokens || 0;
      s.requests += d.requests || 0;
    }
  }
  const p = profile?.profile || {};
  return {
    user: adminUserView(user),
    profile: { studyGoal: p.studyGoal || null, grade: p.grade || null, targetRegions: p.targetRegions || [], targetMajors: p.targetMajors || [], targetYear: p.targetYear || null },
    counts: { tasks, documents, portfolio, chatMessages: chat },
    ai: { series: [...days.values()], tokens30d: [...days.values()].reduce((n, d) => n + d.tokens, 0), requests30d: [...days.values()].reduce((n, d) => n + d.requests, 0), recent: aiCalls },
    security,
    blocks,
    notes,
    alerts,
    tests: tests.map((t) => ({ id: t.id, at: t.at, subjects: t.subjects, score: t.score, total: t.total, percent: t.percent })),
  };
}

const auditAdmin = (action, target, detail) => logSecurityEvent('admin_action', { severity: action === 'block' ? 'warning' : 'info', detail: { action, target, ...detail }, result: 'done' });

/**
 * Blocks an account (and signs it out everywhere). `minutes` empty means until an admin unblocks.
 * `reason` is internal; `publicReason` (optional) is shown to the person.
 */
export async function blockUser(admin, id, { reason, publicReason, minutes }) {
  const text = String(reason || '').trim();
  if (text.length < 5) throw badRequest('Укажите причину блокировки (не короче 5 символов)', 'VALIDATION');
  if (id === admin.id) throw badRequest('Нельзя заблокировать самого себя', 'VALIDATION');
  const store = await getStore();
  const user = await store.get('users', id);
  if (!user) throw notFound('Пользователь не найден', 'USER_NOT_FOUND');
  const mins = minutes === null || minutes === undefined || minutes === '' ? null : Number(minutes);
  if (mins !== null && (!Number.isFinite(mins) || mins < 5 || mins > 60 * 24 * 365)) throw badRequest('Срок блокировки — от 5 минут до года, или без срока', 'VALIDATION');
  const block = {
    until: mins === null ? null : new Date(Date.now() + mins * 60_000).toISOString(),
    reason: text.slice(0, 500),
    publicReason: String(publicReason || '').trim().slice(0, 300),
    by: admin.id,
    byEmail: admin.email,
    at: nowIso(),
  };
  await store.update('users', id, { blocked: block });
  await destroyAllSessions(id);
  await store.set('user_blocks', `blk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`, { userId: id, action: 'block', ...block });
  await logSecurityEvent('account_blocked', { severity: 'warning', userId: id, email: user.email, detail: { until: block.until, reason: block.reason, by: admin.email }, result: 'blocked' });
  await auditAdmin('block', id, { until: block.until });
  return adminUserView(await store.get('users', id));
}

export async function unblockUser(admin, id, { reason }) {
  const store = await getStore();
  const user = await store.get('users', id);
  if (!user) throw notFound('Пользователь не найден', 'USER_NOT_FOUND');
  const at = nowIso();
  await store.update('users', id, { blocked: null });
  clearThrottle(id);
  await store.set('user_blocks', `blk_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`, { userId: id, action: 'unblock', reason: String(reason || '').trim().slice(0, 500), by: admin.id, byEmail: admin.email, at });
  await logSecurityEvent('account_unblocked', { severity: 'info', userId: id, email: user.email, detail: { by: admin.email, reason: reason || '' }, result: 'unblocked' });
  await auditAdmin('unblock', id, {});
  return adminUserView(await store.get('users', id));
}

/** Personal AI limits: numbers override the defaults, `disabled` switches the AI off for the account. Null resets. */
export async function setAiLimits(admin, id, limits) {
  const store = await getStore();
  const user = await store.get('users', id);
  if (!user) throw notFound('Пользователь не найден', 'USER_NOT_FOUND');
  let next = null;
  if (limits) {
    const num = (v, max) => {
      if (v === null || v === undefined || v === '') return undefined;
      const n = Math.round(Number(v));
      if (!Number.isFinite(n) || n < 0 || n > max) throw badRequest('Лимит вне допустимого диапазона', 'VALIDATION');
      return n;
    };
    next = { dailyTokens: num(limits.dailyTokens, 50_000_000), dailyRequests: num(limits.dailyRequests, 100_000), disabled: Boolean(limits.disabled), setBy: admin.email, setAt: nowIso() };
    if (next.dailyTokens === undefined) delete next.dailyTokens;
    if (next.dailyRequests === undefined) delete next.dailyRequests;
  }
  await store.update('users', id, { aiLimits: next });
  await auditAdmin('ai_limits', id, { limits: next });
  return adminUserView(await store.get('users', id));
}

export async function addNote(admin, id, text) {
  const body = String(text || '').trim();
  if (body.length < 2) throw badRequest('Пустая заметка', 'VALIDATION');
  const store = await getStore();
  if (!(await store.get('users', id))) throw notFound('Пользователь не найден', 'USER_NOT_FOUND');
  const note = await store.set('admin_notes', `note_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`, { userId: id, text: body.slice(0, 2000), by: admin.id, byEmail: admin.email, at: nowIso() });
  await auditAdmin('note_add', id, {});
  return note;
}

export async function deleteNote(admin, noteId) {
  const store = await getStore();
  const note = await store.get('admin_notes', noteId);
  if (!note) throw notFound('Заметка не найдена', 'NOT_FOUND');
  await store.remove('admin_notes', noteId);
  await auditAdmin('note_delete', note.userId, { noteId });
}

// ---------------------------------------------------------------------------
// Alerts, security log, errors
// ---------------------------------------------------------------------------

export async function listAlerts({ status = 'open' } = {}) {
  const store = await getStore();
  const where = status === 'all' ? [] : [['status', '==', status === 'resolved' ? 'resolved' : 'open']];
  const rows = await store.find('ai_alerts', { where, orderBy: [['createdAt', 'desc']], limit: 100, indexed: where.length > 0 });
  const ids = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
  const users = await Promise.all(ids.map((uid) => store.get('users', uid)));
  const emailOf = new Map(users.filter(Boolean).map((u) => [u.id, u.email]));
  return rows.map((r) => ({ ...r, email: r.userId ? emailOf.get(r.userId) || null : null }));
}

export async function resolveAlert(admin, id, { resolution }) {
  const store = await getStore();
  const alert = await store.get('ai_alerts', id);
  if (!alert) throw notFound('Сигнал не найден', 'NOT_FOUND');
  const res = ['dismissed', 'warned', 'limited', 'blocked'].includes(resolution) ? resolution : 'dismissed';
  const updated = await store.update('ai_alerts', id, { status: 'resolved', resolution: res, resolvedAt: nowIso(), resolvedBy: admin.email });
  if (alert.userId && res === 'dismissed') clearThrottle(alert.userId);
  await auditAdmin('alert_resolve', alert.userId || alert.ip, { alertId: id, resolution: res });
  return updated;
}

export async function securityLogs({ type = '', severity = '', userId = '', limit = 100 } = {}) {
  const store = await getStore();
  const where = [];
  if (type && SECURITY_EVENT_TYPES.includes(type)) where.push(['type', '==', type]);
  else if (severity && ['info', 'warning', 'critical'].includes(severity)) where.push(['severity', '==', severity]);
  else if (userId) where.push(['userId', '==', String(userId)]);
  const rows = await store.find('security_logs', { where, orderBy: [['at', 'desc']], limit: Math.min(300, Number(limit) || 100), indexed: where.length > 0 });
  return { items: rows, types: SECURITY_EVENT_TYPES };
}

export async function errorLogs({ source = '', limit = 100 } = {}) {
  const store = await getStore();
  const where = ['backend', 'frontend'].includes(source) ? [['source', '==', source]] : [];
  return store.find('error_logs', { where, orderBy: [['at', 'desc']], limit: Math.min(300, Number(limit) || 100), indexed: where.length > 0 });
}
