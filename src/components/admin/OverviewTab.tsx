// «Обзор» of the admin panel: one period filter scopes everything below it — headline figures, daily trends (with a
// table view), AI and API breakdowns, the heaviest AI users, security events, the state of the server and the latest
// errors. All of it comes from /api/admin/overview; while another period loads, the previous one stays on screen.
import React, { useState } from 'react';
import { BellRing, ChartLine, CircleCheck, CircleX, RefreshCw, Table2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { adminApi, type Overview } from '../../lib/adminApi';
import { errorText } from '../../lib/errorText';
import { useI18n } from '../../i18n/I18nContext';
import { ErrorState } from '../cabinet/ui';
import { formatDate, localeOf } from '../planner/ui';
import { RankedBars, Stat, TrendChart, type TrendPoint } from './charts';
import { formatCount, formatDateTime, formatDuration } from './format';
import { useAdminQuery } from './useAdminQuery';

const PERIODS = [1, 7, 30, 90] as const;
type Period = (typeof PERIODS)[number];
type SeriesKey = 'registrations' | 'tests' | 'aiRequests' | 'aiTokens' | 'apiRequests' | 'errors';
const TRENDS: SeriesKey[] = ['registrations', 'tests', 'aiRequests', 'aiTokens', 'apiRequests', 'errors'];

const Card: React.FC<{ title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }> = ({ title, aside, children, className = '' }) => (
  <section className={`ar-card p-4 sm:p-5 min-w-0 ${className}`}>
    <div className="flex items-start justify-between gap-3 mb-4">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
      {aside}
    </div>
    {children}
  </section>
);

/** One line of the server state: a status icon with its word, never colour alone. */
const HealthRow: React.FC<{ label: string; value: React.ReactNode; state?: 'good' | 'warning' | 'critical' }> = ({ label, value, state }) => {
  const Icon: LucideIcon | null = state === 'good' ? CircleCheck : state === 'warning' ? TriangleAlert : state === 'critical' ? CircleX : null;
  const cls = state === 'good' ? 'text-emerald-600 dark:text-emerald-300' : state === 'warning' ? 'text-amber-600 dark:text-amber-300' : 'text-rose-600 dark:text-rose-300';
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="text-slate-500 dark:text-zinc-400 shrink-0">{label}</dt>
      <dd className="text-right text-slate-800 dark:text-zinc-100 min-w-0 [overflow-wrap:anywhere] inline-flex items-center gap-1.5 justify-end">
        {Icon && <Icon className={`w-4 h-4 shrink-0 ${cls}`} aria-hidden />}
        {value}
      </dd>
    </div>
  );
};

export const OverviewTab: React.FC<{ onOpenUser: (id: string) => void; onOpenTab: (tab: 'alerts' | 'security' | 'errors') => void }> = ({ onOpenUser, onOpenTab }) => {
  const { t, lang } = useI18n();
  const [days, setDays] = useState<Period>(7);
  const [reload, setReload] = useState(0);
  const [table, setTable] = useState(false);
  const { data, error, loading, loadedAt } = useAdminQuery<Overview>(`${days}:${reload}`, () => adminApi.overview(days));

  const n = (v: number) => formatCount(v, lang);
  const filters = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('admin.period')}>
        {PERIODS.map((p) => (
          <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)} className="ar-chip">
            {t(`admin.period.${p}`)}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setReload((r) => r + 1)} disabled={loading} className="ar-btn ar-btn-quiet ar-btn-sm" aria-label={t('admin.refresh')}>
        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> <span className="hidden sm:inline">{t('admin.refresh')}</span>
      </button>
      {loadedAt && <span className="text-xs text-slate-500 dark:text-zinc-400">{t('admin.updated', { time: formatDateTime(loadedAt, lang) })}</span>}
    </div>
  );

  if (!data) {
    return (
      <div className="space-y-5">
        {filters}
        {error ? (
          <ErrorState title={t('admin.loadError')} text={errorText(error, t, lang)} retry={t('common.retry')} onRetry={() => setReload((r) => r + 1)} />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-busy>
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="skeleton h-24 rounded-2xl" />
            ))}
          </div>
        )}
      </div>
    );
  }

  const errorsTotal = data.errors.backend + data.errors.frontend;
  const series = (key: SeriesKey): TrendPoint[] => data.series.map((d) => ({ day: d.day, value: key === 'errors' ? d.errors5xx + d.frontendErrors : d[key] }));
  const total = (key: SeriesKey) => series(key).reduce((s, p) => s + p.value, 0);
  const h = data.health;
  const lagState = h.eventLoopLagMs.p99 > 200 ? 'warning' : 'good';

  return (
    <div className="space-y-5">
      {filters}
      {error ? (
        <p role="alert" className="ar-notice ar-notice-error">
          {errorText(error, t, lang)}
        </p>
      ) : null}

      <div className={`space-y-5 ${loading ? 'ar-viz-busy' : ''}`} aria-busy={loading}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label={t('admin.kpi.users')} value={n(data.users.total)} sub={t('admin.kpi.usersSub', { n: n(data.users.newInPeriod) })} />
          <Stat label={t('admin.kpi.active')} value={n(data.users.activeInPeriod)} sub={t('admin.kpi.activeSub', { n: n(data.users.activeDay) })} />
          <Stat label={t('admin.kpi.tests')} value={n(data.tests.inPeriod)} sub={t('admin.kpi.testsSub')} />
          <Stat label={t('admin.kpi.ai')} value={n(data.ai.requests)} sub={t('admin.kpi.aiSub', { n: n(data.ai.tokens) })} />
          <Stat label={t('admin.kpi.api')} value={n(data.api.requests)} sub={t('admin.kpi.apiSub', { ms: data.api.avgLatencyMs })} />
          <Stat
            label={t('admin.kpi.errors')}
            value={n(errorsTotal)}
            sub={t('admin.kpi.errorsSub', { server: n(data.errors.backend), browser: n(data.errors.frontend) })}
            status={errorsTotal ? { icon: TriangleAlert, tone: 'critical', label: t('admin.state.hasErrors') } : undefined}
            onClick={() => onOpenTab('errors')}
          />
          <Stat
            label={t('admin.kpi.alerts')}
            value={n(data.ai.openAlerts)}
            sub={t('admin.kpi.alertsSub')}
            status={data.ai.openAlerts ? { icon: BellRing, tone: 'warning', label: t('admin.state.needsReview') } : undefined}
            onClick={() => onOpenTab('alerts')}
          />
          <Stat label={t('admin.kpi.security')} value={n(data.security.total)} sub={t('admin.kpi.securitySub')} onClick={() => onOpenTab('security')} />
        </div>

        <section aria-labelledby="admin-trends">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 id="admin-trends" className="text-base font-semibold text-slate-900 dark:text-white">
              {t('admin.trends')}
            </h2>
            <button type="button" aria-pressed={table} onClick={() => setTable((v) => !v)} className="ar-btn ar-btn-secondary ar-btn-sm">
              {table ? <ChartLine className="w-4 h-4" /> : <Table2 className="w-4 h-4" />} {table ? t('admin.asCharts') : t('admin.asTable')}
            </button>
          </div>
          {table ? (
            <div className="ar-card overflow-auto max-h-[28rem]">
              <table className="w-full text-sm">
                <caption className="sr-only">{t('admin.trends')}</caption>
                <thead className="sticky top-0 bg-[var(--surface-raised)]">
                  <tr className="text-left text-xs text-slate-500 dark:text-zinc-400">
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      {t('admin.col.day')}
                    </th>
                    {TRENDS.map((k) => (
                      <th key={k} scope="col" className="px-4 py-2.5 font-medium text-right">
                        {t(`admin.trend.${k}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {[...data.series].reverse().map((d) => (
                    <tr key={d.day}>
                      <th scope="row" className="px-4 py-2 font-normal text-left text-slate-700 dark:text-zinc-200 whitespace-nowrap">
                        {formatDate(d.day, lang, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </th>
                      {TRENDS.map((k) => (
                        <td key={k} className="px-4 py-2 text-right tabular-nums text-slate-800 dark:text-zinc-100">
                          {k === 'errors' ? `${d.errors5xx + d.frontendErrors} (${d.errors5xx} / ${d.frontendErrors})` : d[k].toLocaleString(localeOf(lang))}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {TRENDS.map((k) => (
                <section key={k} className="ar-card p-4 min-w-0">
                  <div className="flex items-baseline justify-between gap-3 mb-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      {k === 'errors' && <TriangleAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-300" aria-hidden />}
                      {t(`admin.trend.${k}`)}
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-zinc-400">{t('admin.trend.total', { n: n(total(k)) })}</span>
                  </div>
                  <TrendChart
                    points={series(k)}
                    lang={lang}
                    label={t('admin.trend.aria', { name: t(`admin.trend.${k}`), n: n(total(k)) })}
                    keysHint={t('admin.chart.keys')}
                    tone={k === 'errors' ? 'critical' : 'series'}
                    emptyText={t('admin.trend.none')}
                    detail={k === 'errors' ? (i) => t('admin.kpi.errorsSub', { server: data.series[i].errors5xx, browser: data.series[i].frontendErrors }) : undefined}
                  />
                </section>
              ))}
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Card title={t('admin.ai.byRoute')} aside={<span className="text-xs text-slate-500 dark:text-zinc-400">{t('admin.ai.tokensCalls')}</span>}>
            <RankedBars
              items={data.ai.byRoute.map((r) => ({ key: r.route, label: <span className="font-mono text-[13px]">{r.route}</span>, value: r.tokens, note: t('admin.calls', { n: r.calls }) }))}
              format={n}
              empty={t('admin.empty.period')}
            />
          </Card>
          <Card title={t('admin.ai.byModel')} aside={<span className="text-xs text-slate-500 dark:text-zinc-400">{t('admin.ai.tokensCalls')}</span>}>
            <RankedBars
              items={data.ai.byModel.map((r) => ({ key: r.model, label: <span className="font-mono text-[13px]">{r.model}</span>, value: r.tokens, note: t('admin.calls', { n: r.calls }) }))}
              format={n}
              empty={t('admin.empty.period')}
            />
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-4 leading-relaxed">
              {t('admin.ai.quota', { tokens: n(data.ai.quota.userDailyTokens), requests: n(data.ai.quota.userDailyRequests), gTokens: n(data.ai.quota.guestDailyTokens), gRequests: n(data.ai.quota.guestDailyRequests) })}
              {data.ai.estimatedShare > 0 && ` ${t('admin.ai.estimated', { n: data.ai.estimatedShare })}`}
              {data.ai.failures > 0 && ` ${t('admin.ai.failures', { n: data.ai.failures })}`}
            </p>
          </Card>

          <Card title={t('admin.ai.top')} className="lg:col-span-2">
            {data.ai.topActors.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">{t('admin.empty.period')}</p>
            ) : (
              <div className="overflow-x-auto -mx-4 sm:-mx-5">
                <table className="w-full text-sm min-w-[32rem]">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 dark:text-zinc-400 border-b border-[var(--line)]">
                      <th scope="col" className="px-4 sm:px-5 py-2 font-medium">
                        {t('admin.col.who')}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium text-right">
                        {t('admin.col.tokens')}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium text-right">
                        {t('admin.col.requests')}
                      </th>
                      <th scope="col" className="px-4 sm:px-5 py-2">
                        <span className="sr-only">{t('admin.col.actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {data.ai.topActors.map((a) => (
                      <tr key={a.actorId}>
                        <td className="px-4 sm:px-5 py-2.5 min-w-0">
                          <span className="block truncate text-slate-800 dark:text-zinc-100">{a.kind === 'user' ? a.email || a.userId : t('admin.guest', { ip: a.ip || '—' })}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-900 dark:text-white">{n(a.tokens)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 dark:text-zinc-200">{n(a.requests)}</td>
                        <td className="px-4 sm:px-5 py-2.5 text-right">
                          {a.userId && (
                            <button type="button" onClick={() => onOpenUser(a.userId as string)} className="ar-link text-xs min-h-8">
                              {t('admin.openUser')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title={t('admin.api.byRoute')} aside={<span className="text-xs text-slate-500 dark:text-zinc-400">{t('admin.kpi.apiSub', { ms: data.api.avgLatencyMs })}</span>}>
            <RankedBars items={data.api.byRoute.map((r) => ({ key: r.route, label: <span className="font-mono text-[13px]">{r.route}</span>, value: r.requests }))} format={n} empty={t('admin.empty.period')} />
          </Card>
          <Card title={t('admin.security.byType')}>
            <RankedBars items={Object.entries(data.security.byType).map(([type, v]) => ({ key: type, label: t(`admin.sec.${type}`), value: v }))} format={n} empty={t('admin.empty.security')} />
          </Card>

          <Card title={t('admin.health')} aside={<span className="text-xs text-slate-500 dark:text-zinc-400 font-mono">{h.instance}</span>}>
            <dl className="divide-y divide-[var(--line)] -my-2.5">
              <HealthRow label={t('admin.health.db')} state={h.db.ok ? 'good' : 'critical'} value={h.db.ok ? t('admin.health.dbOk', { driver: h.db.driver, ms: h.db.latencyMs ?? '—' }) : t('admin.health.dbFail', { error: h.db.error || '—' })} />
              <HealthRow label={t('admin.health.uptime')} value={formatDuration(h.uptimeSec, t)} />
              <HealthRow label={t('admin.health.load')} value={t('admin.health.loadValue', { inFlight: h.load.inFlight, minute: h.load.lastMinute, five: h.load.last5Minutes })} />
              <HealthRow label={t('admin.health.lag')} state={lagState} value={t('admin.health.lagValue', { p50: h.eventLoopLagMs.p50, p99: h.eventLoopLagMs.p99 })} />
              <HealthRow label={t('admin.health.memory')} value={t('admin.health.memoryValue', { rss: h.memory.rssMb, heap: h.memory.heapUsedMb })} />
              <HealthRow
                label={t('admin.health.ai')}
                state={h.ai.gemini || h.ai.groq ? 'good' : 'warning'}
                value={h.ai.gemini || h.ai.groq ? [h.ai.gemini && 'Gemini', h.ai.groq && 'Groq'].filter(Boolean).join(' + ') : t('admin.health.aiNone')}
              />
              <HealthRow label={t('admin.health.mail')} state={h.mail.configured ? (h.mail.verified ? 'good' : 'warning') : 'warning'} value={h.mail.configured ? (h.mail.verified ? t('admin.health.mailOk') : t('admin.health.mailUnverified')) : t('admin.health.mailNone')} />
              <HealthRow label={t('admin.health.storage')} value={`${h.storage.db} · ${h.storage.files}`} />
              <HealthRow label={t('admin.health.runtime')} value={t('admin.health.runtimeValue', { node: h.node, admins: h.admins })} />
            </dl>
          </Card>

          <Card
            title={t('admin.errors.recent')}
            aside={
              <button type="button" onClick={() => onOpenTab('errors')} className="ar-link text-xs">
                {t('admin.all')}
              </button>
            }
          >
            {data.errors.recent.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400 inline-flex items-center gap-2">
                <CircleCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-300" aria-hidden /> {t('admin.errors.none')}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--line)] -my-2">
                {data.errors.recent.slice(0, 8).map((e) => (
                  <li key={e.id} className="py-2 min-w-0">
                    <p className="text-xs text-slate-500 dark:text-zinc-400 flex flex-wrap gap-x-2">
                      <span>{formatDateTime(e.at, lang)}</span>
                      <span>{t(`admin.source.${e.source}`)}</span>
                      {e.status && <span className="tabular-nums">{e.status}</span>}
                      {(e.route || e.url) && <span className="font-mono truncate max-w-full">{e.route || e.url}</span>}
                    </p>
                    <p className="text-sm text-slate-800 dark:text-zinc-100 truncate">{e.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
