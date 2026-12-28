// «Безопасность» and «Ошибки» of the admin panel: the security log (sign-ins, locks, blocks, admin actions, AI
// warnings) with filters by type and severity, and the server (5xx) and browser errors with their stacks.
import React, { useState } from 'react';
import { CircleCheck, Info, ShieldAlert, TriangleAlert } from 'lucide-react';
import { adminApi, type ErrorLog, type SecurityEvent } from '../../lib/adminApi';
import { errorText } from '../../lib/errorText';
import { useI18n } from '../../i18n/I18nContext';
import { EmptyState, ErrorState } from '../cabinet/ui';
import { formatDateTime } from './format';
import { useAdminQuery } from './useAdminQuery';

const SEVERITY_BADGE: Record<SecurityEvent['severity'], { cls: string; icon: typeof Info }> = {
  info: { cls: '', icon: Info },
  warning: { cls: 'ar-badge-amber', icon: TriangleAlert },
  critical: { cls: 'ar-badge-rose', icon: ShieldAlert },
};

/** «reason: …, until: …» — the event's details, flat and short; nested values as compact JSON. */
function detailText(detail: Record<string, unknown> | null) {
  if (!detail) return '';
  return Object.entries(detail)
    .filter(([, v]) => v !== null && v !== '' && v !== undefined)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ')
    .slice(0, 400);
}

export const SecurityItem: React.FC<{ event: SecurityEvent; showWho?: boolean }> = ({ event, showWho }) => {
  const { t, lang } = useI18n();
  const sev = SEVERITY_BADGE[event.severity] || SEVERITY_BADGE.info;
  const details = detailText(event.detail);
  return (
    <li className="py-2.5 min-w-0">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className={`ar-badge ${sev.cls}`}>
          <sev.icon className="w-3 h-3" aria-hidden /> {t(`admin.severity.${event.severity}`)}
        </span>
        <span className="text-sm font-medium text-slate-900 dark:text-white">{t(`admin.sec.${event.type}`)}</span>
        <span className="text-xs text-slate-500 dark:text-zinc-400 ml-auto">{formatDateTime(event.at, lang)}</span>
      </div>
      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
        {showWho && (event.email || event.userId) && <span className="text-slate-700 dark:text-zinc-200">{event.email || event.userId}</span>}
        {event.ip && <span className="font-mono">{event.ip}</span>}
        {event.route && <span className="font-mono">{event.route}</span>}
        {event.result && <span>{t('admin.result', { result: event.result })}</span>}
      </p>
      {details && <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 font-mono [overflow-wrap:anywhere]">{details}</p>}
    </li>
  );
};

export const SecurityTab: React.FC = () => {
  const { t, lang } = useI18n();
  const [type, setType] = useState('');
  const [severity, setSeverity] = useState('');
  const [reload, setReload] = useState(0);
  const { data, error, loading } = useAdminQuery<{ items: SecurityEvent[]; types: string[] }>(`${type}:${severity}:${reload}`, () => adminApi.securityLogs({ type, severity }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <label className="sm:w-72">
          <span className="sr-only">{t('admin.security.type')}</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="ar-input">
            <option value="">{t('admin.security.allTypes')}</option>
            {(data?.types || []).map((x) => (
              <option key={x} value={x}>
                {t(`admin.sec.${x}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('admin.security.severity')}>
          {(['', 'info', 'warning', 'critical'] as const).map((s) => (
            <button key={s || 'all'} type="button" aria-pressed={severity === s} onClick={() => setSeverity(s)} className="ar-chip">
              {s ? t(`admin.severity.${s}`) : t('admin.all')}
            </button>
          ))}
        </div>
      </div>
      {error && !data ? (
        <ErrorState title={t('admin.loadError')} text={errorText(error, t, lang)} retry={t('common.retry')} onRetry={() => setReload((r) => r + 1)} />
      ) : data === null ? (
        <div className="skeleton h-40 rounded-2xl" aria-busy />
      ) : data.items.length === 0 ? (
        <EmptyState icon={<CircleCheck className="w-6 h-6" />} title={t('admin.empty.security')} />
      ) : (
        <section className={`ar-card px-4 sm:px-5 py-1.5 ${loading ? 'ar-viz-busy' : ''}`} aria-busy={loading}>
          <ul className="divide-y divide-[var(--line)]">
            {data.items.map((e) => (
              <SecurityItem key={e.id} event={e} showWho />
            ))}
          </ul>
          <p className="text-xs text-slate-500 dark:text-zinc-400 py-3 border-t border-[var(--line)]">{t('admin.security.limit', { n: data.items.length })}</p>
        </section>
      )}
    </div>
  );
};

export const ErrorsTab: React.FC = () => {
  const { t, lang } = useI18n();
  const [source, setSource] = useState<'' | 'backend' | 'frontend'>('');
  const [reload, setReload] = useState(0);
  const { data: rows, error, loading } = useAdminQuery<ErrorLog[]>(`${source}:${reload}`, () => adminApi.errors(source));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('admin.errors.source')}>
        {(['', 'backend', 'frontend'] as const).map((s) => (
          <button key={s || 'all'} type="button" aria-pressed={source === s} onClick={() => setSource(s)} className="ar-chip">
            {s ? t(`admin.source.${s}`) : t('admin.all')}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-3xl leading-relaxed">{t('admin.errors.lead')}</p>
      {error && !rows ? (
        <ErrorState title={t('admin.loadError')} text={errorText(error, t, lang)} retry={t('common.retry')} onRetry={() => setReload((r) => r + 1)} />
      ) : rows === null ? (
        <div className="skeleton h-40 rounded-2xl" aria-busy />
      ) : rows.length === 0 ? (
        <EmptyState icon={<CircleCheck className="w-6 h-6" />} title={t('admin.errors.none')} />
      ) : (
        <ul className={`ar-card divide-y divide-[var(--line)] px-4 sm:px-5 ${loading ? 'ar-viz-busy' : ''}`} aria-busy={loading}>
          {rows.map((e) => (
            <li key={e.id} className="py-3 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className={`ar-badge ${e.source === 'backend' ? 'ar-badge-rose' : 'ar-badge-amber'}`}>
                  <TriangleAlert className="w-3 h-3" aria-hidden /> {t(`admin.source.${e.source}`)}
                </span>
                {e.status && <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-zinc-200">{e.status}</span>}
                {(e.route || e.url) && <span className="text-xs font-mono text-slate-500 dark:text-zinc-400 min-w-0 truncate max-w-full">{e.route || e.url}</span>}
                <span className="text-xs text-slate-500 dark:text-zinc-400 ml-auto">{formatDateTime(e.at, lang)}</span>
              </div>
              <p className="text-sm text-slate-800 dark:text-zinc-100 mt-1 [overflow-wrap:anywhere]">{e.message}</p>
              {e.userId && <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 font-mono">{e.userId}</p>}
              {e.stack && (
                <details className="mt-1.5">
                  <summary className="text-xs text-[var(--accent)] cursor-pointer select-none">{t('admin.errors.stack')}</summary>
                  <pre className="mt-1.5 text-[11px] leading-relaxed font-mono text-slate-600 dark:text-zinc-300 bg-[var(--surface-subtle)] border border-[var(--line)] rounded-lg p-3 overflow-x-auto whitespace-pre">{e.stack}</pre>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
