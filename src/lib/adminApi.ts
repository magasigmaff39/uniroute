// The admin panel's API (/api/admin). Every call is authorised on the server; the interface only hides the panel
// from people who are not admins.
import { request, type UserAccount } from './api';

export interface DaySeries {
  day: string;
  registrations: number;
  tests: number;
  aiRequests: number;
  aiTokens: number;
  apiRequests: number;
  errors5xx: number;
  frontendErrors: number;
  securityEvents: number;
}

export interface SystemHealth {
  instance: string;
  node: string;
  uptimeSec: number;
  memory: { rssMb: number; heapUsedMb: number };
  eventLoopLagMs: { p50: number; p99: number };
  load: { inFlight: number; lastMinute: number; last5Minutes: number };
  db: { ok: boolean; latencyMs: number | null; driver: string; error: string | null };
  storage: { db: string; files: string };
  ai: { primary: string; gemini: boolean; groq: boolean };
  mail: { configured: boolean; verified: boolean };
  admins: number;
}

export interface ErrorLog {
  id: string;
  source: 'backend' | 'frontend';
  message: string;
  route: string | null;
  url: string | null;
  stack: string | null;
  status: number | null;
  userId: string | null;
  at: string;
}

export interface Overview {
  period: { days: number; since: string; until: string };
  users: { total: number; newInPeriod: number; activeInPeriod: number; activeDay: number };
  tests: { inPeriod: number };
  ai: {
    requests: number;
    tokens: number;
    callsSampled: number;
    failures: number;
    estimatedShare: number;
    byModel: { model: string; calls: number; tokens: number }[];
    byRoute: { route: string; calls: number; tokens: number }[];
    topActors: { actorId: string; kind: 'user' | 'guest'; userId: string | null; ip: string | null; email: string | null; tokens: number; requests: number }[];
    openAlerts: number;
    quota: { userDailyTokens: number; userDailyRequests: number; guestDailyTokens: number; guestDailyRequests: number };
  };
  api: { requests: number; avgLatencyMs: number; byRoute: { route: string; requests: number }[] };
  errors: { backend: number; frontend: number; recent: ErrorLog[] };
  security: { byType: Record<string, number>; total: number };
  series: DaySeries[];
  health: SystemHealth;
}

export interface AdminUser extends UserAccount {
  role: 'admin' | 'user';
  lastLoginAt?: string | null;
  lastSeenAt: string | null;
  lastLoginIp: string | null;
  blocked: { until: string | null; reason: string; publicReason: string; at: string; by: string } | null;
  aiLimits: { dailyTokens?: number; dailyRequests?: number; disabled?: boolean; setBy?: string; setAt?: string } | null;
}

export interface SecurityEvent {
  id: string;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  userId: string | null;
  email: string | null;
  ip: string | null;
  userAgent: string;
  route: string | null;
  detail: Record<string, unknown> | null;
  result: string | null;
  at: string;
}

export interface AiAlert {
  id: string;
  actorKind: 'user' | 'guest';
  userId: string | null;
  email: string | null;
  guestId: string | null;
  ip: string | null;
  score: number;
  reasons: string[];
  route: string;
  excerpt: string | null;
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolution: string | null;
}

export interface UserDetail {
  user: AdminUser;
  profile: { studyGoal: string | null; grade: string | null; targetRegions: string[]; targetMajors: string[]; targetYear: string | null };
  counts: { tasks: number; documents: number; portfolio: number; chatMessages: number };
  ai: { series: { day: string; tokens: number; requests: number }[]; tokens30d: number; requests30d: number; recent: { id: string; route: string; provider: string; model: string; totalTokens: number; estimated: boolean; ok: boolean; at: string }[] };
  security: SecurityEvent[];
  blocks: { id: string; action: 'block' | 'unblock'; reason: string; until?: string | null; byEmail: string; at: string }[];
  notes: { id: string; text: string; byEmail: string; at: string }[];
  alerts: AiAlert[];
  tests: { id: string; at: string; subjects: string[]; score: number; total: number; percent: number }[];
}

export const adminApi = {
  overview: (days: number) => request<Overview>(`/admin/overview?days=${days}`),
  users: (q: string, blocked = false) => request<{ items: AdminUser[]; total: number }>(`/admin/users?q=${encodeURIComponent(q)}${blocked ? '&blocked=true' : ''}`),
  user: (id: string) => request<UserDetail>(`/admin/users/${encodeURIComponent(id)}`),
  block: (id: string, body: { reason: string; publicReason?: string; minutes: number | null }) => request<AdminUser>(`/admin/users/${encodeURIComponent(id)}/block`, { method: 'POST', body }),
  unblock: (id: string, reason: string) => request<AdminUser>(`/admin/users/${encodeURIComponent(id)}/unblock`, { method: 'POST', body: { reason } }),
  setAiLimits: (id: string, limits: { dailyTokens?: number | null; dailyRequests?: number | null; disabled?: boolean } | null) => request<AdminUser>(`/admin/users/${encodeURIComponent(id)}/ai-limits`, { method: 'PUT', body: { limits } }),
  addNote: (id: string, text: string) => request<{ id: string }>(`/admin/users/${encodeURIComponent(id)}/notes`, { method: 'POST', body: { text } }),
  deleteNote: (noteId: string) => request<{ success: boolean }>(`/admin/notes/${encodeURIComponent(noteId)}`, { method: 'DELETE' }),
  alerts: (status: 'open' | 'resolved' | 'all') => request<AiAlert[]>(`/admin/alerts?status=${status}`),
  resolveAlert: (id: string, resolution: 'dismissed' | 'warned' | 'limited' | 'blocked') => request<AiAlert>(`/admin/alerts/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: { resolution } }),
  securityLogs: (filter: { type?: string; severity?: string; userId?: string }) => {
    const q = new URLSearchParams();
    if (filter.type) q.set('type', filter.type);
    if (filter.severity) q.set('severity', filter.severity);
    if (filter.userId) q.set('userId', filter.userId);
    return request<{ items: SecurityEvent[]; types: string[] }>(`/admin/security-logs?${q.toString()}`);
  },
  errors: (source: '' | 'backend' | 'frontend') => request<ErrorLog[]>(`/admin/errors${source ? `?source=${source}` : ''}`),
};
