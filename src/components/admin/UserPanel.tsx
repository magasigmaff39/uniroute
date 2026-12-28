// The card of one account in the admin panel: who it is and what they use, AI usage with personal limits, blocking
// (the reason is required and kept in the history), notes for the team, AI alerts, the security log and tests.
// Every action is checked and recorded by the server; the buttons here only send it.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Ban, Bot, Loader2, LockOpen, StickyNote, Trash2 } from 'lucide-react';
import type { UserAccount } from '../../lib/auth';
import { adminApi, type UserDetail } from '../../lib/adminApi';
import { errorText } from '../../lib/errorText';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { ErrorState } from '../cabinet/ui';
import { GRADE_LABELS } from '../cabinet/facts';
import { SUBJECTS } from '../../../shared/data/subjectCatalog.js';
import { TrendChart } from './charts';
import { formatCount, formatDateTime } from './format';
import { UserBadges } from './UserBadges';
import { AlertItem } from './AlertsTab';
import { SecurityItem } from './LogTabs';

const BLOCK_DURATIONS = ['60', '1440', '10080', '43200', 'forever'] as const;

const Card: React.FC<{ title: string; icon?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, icon, children, className = '' }) => (
  <section className={`ar-card p-4 sm:p-5 min-w-0 ${className}`}>
    <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3.5 inline-flex items-center gap-2">
      {icon}
      {title}
    </h3>
    {children}
  </section>
);

const Fact: React.FC<{ label: string; children: React.ReactNode; mono?: boolean }> = ({ label, children, mono }) => (
  <div className="min-w-0">
    <dt className="text-xs text-slate-500 dark:text-zinc-400">{label}</dt>
    <dd className={`text-sm text-slate-800 dark:text-zinc-100 mt-0.5 [overflow-wrap:anywhere] ${mono ? 'font-mono text-[13px]' : ''}`}>{children || '—'}</dd>
  </div>
);

export const UserPanel: React.FC<{ id: string; self: UserAccount; onBack: () => void; onChanged: () => void }> = ({ id, self, onBack, onChanged }) => {
  const { t, lang } = useI18n();
  const { notify } = useToast();
  const [data, setData] = useState<UserDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);

  // Forms
  const [blockReason, setBlockReason] = useState('');
  const [publicReason, setPublicReason] = useState('');
  const [duration, setDuration] = useState<(typeof BLOCK_DURATIONS)[number]>('1440');
  const [unblockReason, setUnblockReason] = useState('');
  const [tokens, setTokens] = useState('');
  const [requests, setRequests] = useState('');
  const [aiOff, setAiOff] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    adminApi.user(id).then(
      (res) => {
        if (!alive) return;
        setData(res);
        setError(null);
        setTokens(res.user.aiLimits?.dailyTokens != null ? String(res.user.aiLimits.dailyTokens) : '');
        setRequests(res.user.aiLimits?.dailyRequests != null ? String(res.user.aiLimits.dailyRequests) : '');
        setAiOff(Boolean(res.user.aiLimits?.disabled));
      },
      (err) => alive && setError(err),
    );
    return () => {
      alive = false;
    };
  }, [id, reload]);

  /** Runs an admin action, then reloads the card (and the list behind it). */
  const act = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await fn();
      notify(done, 'success');
      setReload((r) => r + 1);
      onChanged();
      return true;
    } catch (err) {
      notify(errorText(err, t, lang), 'error');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const back = (
    <button type="button" onClick={onBack} className="ar-btn ar-btn-quiet ar-btn-sm -ml-2">
      <ArrowLeft className="w-4 h-4" /> {t('admin.users.back')}
    </button>
  );

  if (!data) {
    return (
      <div className="space-y-4">
        {back}
        {error ? <ErrorState title={t('admin.loadError')} text={errorText(error, t, lang)} retry={t('common.retry')} onRetry={() => setReload((r) => r + 1)} /> : <div className="skeleton h-40 rounded-2xl" aria-busy />}
      </div>
    );
  }

  const u = data.user;
  const isSelf = u.id === self.id;
  const n = (v: number) => formatCount(v, lang);
  const subjectName = (sid: string) => {
    const s = SUBJECTS[sid];
    return s ? s.name[lang as 'ru' | 'kk' | 'en'] || s.name.ru : sid;
  };
  const p = data.profile;

  const block = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockReason.trim().length < 5) return notify(t('admin.block.reasonShort'), 'error');
    if (!window.confirm(t('admin.block.confirm', { email: u.gmail }))) return;
    const ok = await act('block', () => adminApi.block(u.id, { reason: blockReason.trim(), publicReason: publicReason.trim() || undefined, minutes: duration === 'forever' ? null : Number(duration) }), t('admin.block.done'));
    if (ok) {
      setBlockReason('');
      setPublicReason('');
    }
  };

  const unblock = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await act('unblock', () => adminApi.unblock(u.id, unblockReason.trim()), t('admin.unblock.done'));
    if (ok) setUnblockReason('');
  };

  const saveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const parse = (v: string) => (v.trim() === '' ? null : Number(v));
    const dt = parse(tokens);
    const dr = parse(requests);
    if ((dt !== null && (!Number.isInteger(dt) || dt < 0)) || (dr !== null && (!Number.isInteger(dr) || dr < 0))) return notify(t('admin.limits.invalid'), 'error');
    await act('limits', () => adminApi.setAiLimits(u.id, { dailyTokens: dt, dailyRequests: dr, disabled: aiOff }), t('admin.limits.done'));
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 2) return;
    const ok = await act('note', () => adminApi.addNote(u.id, note.trim()), t('admin.notes.done'));
    if (ok) setNote('');
  };

  return (
    <div className="space-y-4">
      {back}

      <section className="ar-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-semibold text-slate-950 dark:text-white [overflow-wrap:anywhere]">
              {`${u.firstName} ${u.lastName || ''}`.trim() || '—'}
              {isSelf && <span className="text-sm font-normal text-slate-500 dark:text-zinc-400"> · {t('admin.users.you')}</span>}
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-300 mt-0.5 [overflow-wrap:anywhere]">{u.gmail}</p>
          </div>
          <UserBadges user={u} />
        </div>
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-3.5 mt-5">
          <Fact label={t('admin.user.id')} mono>
            {u.id}
          </Fact>
          <Fact label={t('admin.user.created')}>{formatDateTime(u.createdAt, lang)}</Fact>
          <Fact label={t('admin.user.lastLogin')}>{formatDateTime(u.lastLoginAt, lang)}</Fact>
          <Fact label={t('admin.user.lastSeen')}>{formatDateTime(u.lastSeenAt, lang)}</Fact>
          <Fact label={t('admin.user.ip')} mono>
            {u.lastLoginIp}
          </Fact>
          <Fact label={t('admin.user.providers')}>{(u.providers || ['password']).map((x) => t(`admin.provider.${x}`)).join(', ')}</Fact>
          <Fact label={t('admin.user.language')}>{u.preferredLanguage ? u.preferredLanguage.toUpperCase() : '—'}</Fact>
          <Fact label={t('admin.user.role')}>{u.role === 'admin' ? t('admin.badge.admin') : t('admin.user.roleUser')}</Fact>
        </dl>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Card title={t('admin.user.profile')}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3.5">
            <Fact label={t('admin.user.goal')}>{p.studyGoal ? t(`goal.${p.studyGoal}`) : ''}</Fact>
            <Fact label={t('admin.user.grade')}>{p.grade ? t(GRADE_LABELS[p.grade] || p.grade) : ''}</Fact>
            <Fact label={t('admin.user.regions')}>{p.targetRegions.map((r) => t(`region.${r}`)).join(', ')}</Fact>
            <Fact label={t('admin.user.majors')}>{p.targetMajors.map((m) => t(`quick.major.${m}`)).join(', ')}</Fact>
            <Fact label={t('admin.user.year')}>{p.targetYear}</Fact>
            <Fact label={t('admin.user.data')}>{t('admin.user.counts', { tasks: data.counts.tasks, documents: data.counts.documents, portfolio: data.counts.portfolio, chat: data.counts.chatMessages })}</Fact>
          </dl>
        </Card>

        <Card title={t('admin.user.ai')} icon={<Bot className="w-4 h-4 text-slate-500" aria-hidden />}>
          <p className="text-sm text-slate-700 dark:text-zinc-200 mb-3">{t('admin.user.ai30', { tokens: n(data.ai.tokens30d), requests: n(data.ai.requests30d) })}</p>
          <TrendChart
            points={data.ai.series.map((d) => ({ day: d.day, value: d.tokens }))}
            lang={lang}
            label={t('admin.trend.aria', { name: t('admin.trend.aiTokens'), n: n(data.ai.tokens30d) })}
            keysHint={t('admin.chart.keys')}
            emptyText={t('admin.trend.none')}
            detail={(i) => t('admin.calls', { n: data.ai.series[i].requests })}
          />
          {data.ai.recent.length > 0 && (
            <ul className="mt-4 divide-y divide-[var(--line)] text-xs">
              {data.ai.recent.slice(0, 6).map((c) => (
                <li key={c.id} className="py-1.5 flex flex-wrap gap-x-3 gap-y-0.5 items-baseline">
                  <span className="text-slate-500 dark:text-zinc-400 w-28 shrink-0">{formatDateTime(c.at, lang)}</span>
                  <span className="font-mono text-slate-700 dark:text-zinc-200">{c.route}</span>
                  <span className="text-slate-500 dark:text-zinc-400 truncate">{c.model}</span>
                  <span className="ml-auto tabular-nums text-slate-800 dark:text-zinc-100">
                    {n(c.totalTokens)}
                    {c.estimated ? '≈' : ''}
                  </span>
                  {!c.ok && <span className="ar-badge ar-badge-rose">{t('admin.ai.failed')}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('admin.limits.title')}>
          <form onSubmit={saveLimits} className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('admin.limits.hint')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="min-w-0">
                <span className="ar-label">{t('admin.limits.tokens')}</span>
                <input inputMode="numeric" value={tokens} onChange={(e) => setTokens(e.target.value.replace(/[^\d]/g, ''))} placeholder={t('admin.limits.default')} className="ar-input mt-1.5" />
              </label>
              <label className="min-w-0">
                <span className="ar-label">{t('admin.limits.requests')}</span>
                <input inputMode="numeric" value={requests} onChange={(e) => setRequests(e.target.value.replace(/[^\d]/g, ''))} placeholder={t('admin.limits.default')} className="ar-input mt-1.5" />
              </label>
            </div>
            <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-zinc-100 cursor-pointer">
              <input type="checkbox" checked={aiOff} onChange={(e) => setAiOff(e.target.checked)} className="w-4 h-4 accent-[var(--brand)]" />
              {t('admin.limits.disable')}
            </label>
            {u.aiLimits?.setBy && <p className="text-xs text-slate-500 dark:text-zinc-400">{t('admin.limits.setBy', { email: u.aiLimits.setBy, time: formatDateTime(u.aiLimits.setAt, lang) })}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy !== null} aria-busy={busy === 'limits'} className="ar-btn ar-btn-primary ar-btn-sm">
                {busy === 'limits' && <Loader2 className="w-4 h-4 animate-spin" />} {t('common.save')}
              </button>
              {u.aiLimits && (
                <button type="button" disabled={busy !== null} onClick={() => act('limits', () => adminApi.setAiLimits(u.id, null), t('admin.limits.resetDone'))} className="ar-btn ar-btn-secondary ar-btn-sm">
                  {t('admin.limits.reset')}
                </button>
              )}
            </div>
          </form>
        </Card>

        <Card title={t('admin.block.title')} icon={<Ban className="w-4 h-4 text-slate-500" aria-hidden />}>
          {u.blocked ? (
            <form onSubmit={unblock} className="space-y-3">
              <div className="ar-notice ar-notice-error text-sm space-y-1">
                <p className="font-semibold">{u.blocked.until ? t('admin.badge.blockedUntil', { until: formatDateTime(u.blocked.until, lang) }) : t('admin.block.forever')}</p>
                <p>{t('admin.block.reasonShown', { reason: u.blocked.reason })}</p>
                {u.blocked.publicReason && <p>{t('admin.block.publicShown', { reason: u.blocked.publicReason })}</p>}
                <p className="text-xs opacity-80">{formatDateTime(u.blocked.at, lang)}</p>
              </div>
              <label className="block">
                <span className="ar-label">{t('admin.unblock.reason')}</span>
                <input value={unblockReason} onChange={(e) => setUnblockReason(e.target.value)} maxLength={500} className="ar-input mt-1.5" />
              </label>
              <button type="submit" disabled={busy !== null} aria-busy={busy === 'unblock'} className="ar-btn ar-btn-secondary ar-btn-sm">
                {busy === 'unblock' ? <Loader2 className="w-4 h-4 animate-spin" /> : <LockOpen className="w-4 h-4" />} {t('admin.unblock.cta')}
              </button>
            </form>
          ) : isSelf ? (
            <p className="text-sm text-slate-500 dark:text-zinc-400">{t('admin.block.self')}</p>
          ) : (
            <form onSubmit={block} className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('admin.block.hint')}</p>
              <label className="block">
                <span className="ar-label">{t('admin.block.reason')}</span>
                <textarea value={blockReason} onChange={(e) => setBlockReason(e.target.value)} rows={2} maxLength={500} required minLength={5} className="ar-input mt-1.5 !h-auto py-2.5" />
              </label>
              <label className="block">
                <span className="ar-label">{t('admin.block.public')}</span>
                <input value={publicReason} onChange={(e) => setPublicReason(e.target.value)} maxLength={300} placeholder={t('admin.block.publicPh')} className="ar-input mt-1.5" />
              </label>
              <fieldset>
                <legend className="ar-label">{t('admin.block.duration')}</legend>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {BLOCK_DURATIONS.map((d) => (
                    <button key={d} type="button" aria-pressed={duration === d} onClick={() => setDuration(d)} className="ar-chip">
                      {t(`admin.block.d.${d}`)}
                    </button>
                  ))}
                </div>
              </fieldset>
              <button type="submit" disabled={busy !== null} aria-busy={busy === 'block'} className="ar-btn ar-btn-danger ar-btn-sm">
                {busy === 'block' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />} {t('admin.block.cta')}
              </button>
            </form>
          )}
          {data.blocks.length > 0 && (
            <div className="mt-5 pt-4 border-t border-[var(--line)]">
              <p className="ar-micro text-slate-500 dark:text-zinc-400 mb-2">{t('admin.block.history')}</p>
              <ul className="space-y-2">
                {data.blocks.map((b) => (
                  <li key={b.id} className="text-xs text-slate-700 dark:text-zinc-200 leading-relaxed">
                    <span className={`ar-badge mr-1.5 ${b.action === 'block' ? 'ar-badge-rose' : 'ar-badge-green'}`}>{t(`admin.block.action.${b.action}`)}</span>
                    {formatDateTime(b.at, lang)} · {b.byEmail}
                    {b.reason && <span className="block text-slate-500 dark:text-zinc-400 mt-0.5 [overflow-wrap:anywhere]">{b.reason}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card title={t('admin.notes.title')} icon={<StickyNote className="w-4 h-4 text-slate-500" aria-hidden />}>
          <form onSubmit={addNote} className="flex flex-col sm:flex-row gap-2">
            <label className="flex-1 min-w-0">
              <span className="sr-only">{t('admin.notes.placeholder')}</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder={t('admin.notes.placeholder')} className="ar-input" />
            </label>
            <button type="submit" disabled={busy !== null || note.trim().length < 2} aria-busy={busy === 'note'} className="ar-btn ar-btn-secondary !min-h-11 shrink-0">
              {t('admin.notes.add')}
            </button>
          </form>
          {data.notes.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-3">{t('admin.notes.empty')}</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--line)]">
              {data.notes.map((x) => (
                <li key={x.id} className="py-2.5 flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-800 dark:text-zinc-100 whitespace-pre-wrap [overflow-wrap:anywhere]">{x.text}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {x.byEmail} · {formatDateTime(x.at, lang)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => {
                      if (window.confirm(t('admin.notes.confirmDelete'))) void act('note', () => adminApi.deleteNote(x.id), t('admin.notes.deleted'));
                    }}
                    aria-label={t('common.delete')}
                    title={t('common.delete')}
                    className="ar-btn ar-btn-icon !w-8 !h-8 !min-h-0 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('admin.alerts.forUser')}>
          {data.alerts.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-zinc-400">{t('admin.alerts.noneUser')}</p>
          ) : (
            <ul className="space-y-3">
              {data.alerts.map((a) => (
                <AlertItem key={a.id} alert={a} compact onResolved={() => setReload((r) => r + 1)} />
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('admin.tests.title')}>
          {data.tests.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-zinc-400">{t('admin.tests.none')}</p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {data.tests.map((x) => (
                <li key={x.id} className="py-2 flex items-baseline gap-3 text-sm">
                  <span className="text-xs text-slate-500 dark:text-zinc-400 w-28 shrink-0">{formatDateTime(x.at, lang)}</span>
                  <span className="flex-1 min-w-0 truncate text-slate-800 dark:text-zinc-100">{x.subjects.map(subjectName).join(' + ')}</span>
                  <span className="tabular-nums font-medium text-slate-900 dark:text-white">
                    {x.percent}% <span className="font-normal text-slate-500 dark:text-zinc-400">({x.score}/{x.total})</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('admin.security.forUser')} className="lg:col-span-2">
          {data.security.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-zinc-400">{t('admin.empty.security')}</p>
          ) : (
            <ul className="divide-y divide-[var(--line)] -my-2">
              {data.security.slice(0, 30).map((e) => (
                <SecurityItem key={e.id} event={e} />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
};
