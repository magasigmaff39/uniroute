// «AI-сигналы»: alerts the misuse detector raised (score ≥ 7 over 30 minutes) with the reasons and an excerpt. The
// admin reviews each one and records the decision. Limiting or blocking is done in the person's card — an alert never
// blocks anybody by itself.
import React, { useState } from 'react';
import { BellRing, CircleCheck, Loader2 } from 'lucide-react';
import { adminApi, type AiAlert } from '../../lib/adminApi';
import { errorText } from '../../lib/errorText';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { EmptyState, ErrorState } from '../cabinet/ui';
import { formatDateTime } from './format';
import { useAdminQuery } from './useAdminQuery';

const RESOLUTIONS = ['dismissed', 'warned', 'limited', 'blocked'] as const;
type Resolution = (typeof RESOLUTIONS)[number];

export const AlertItem: React.FC<{ alert: AiAlert; compact?: boolean; onResolved: () => void; onOpenUser?: (id: string) => void }> = ({ alert, compact, onResolved, onOpenUser }) => {
  const { t, lang } = useI18n();
  const { notify } = useToast();
  const [busy, setBusy] = useState<Resolution | null>(null);
  const resolve = async (resolution: Resolution) => {
    setBusy(resolution);
    try {
      await adminApi.resolveAlert(alert.id, resolution);
      notify(t('admin.alerts.resolvedToast'), 'success');
      onResolved();
    } catch (err) {
      notify(errorText(err, t, lang), 'error');
    } finally {
      setBusy(null);
    }
  };
  const who = alert.actorKind === 'user' ? alert.email || alert.userId || '—' : t('admin.guest', { ip: alert.ip || '—' });

  return (
    <li className={`rounded-xl border p-4 ${alert.status === 'open' ? 'border-amber-300/70 dark:border-amber-400/30' : 'border-[var(--line)]'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className={`ar-badge ${alert.status === 'open' ? 'ar-badge-amber' : ''}`}>
          {alert.status === 'open' ? <BellRing className="w-3 h-3" aria-hidden /> : <CircleCheck className="w-3 h-3" aria-hidden />}
          {alert.status === 'open' ? t('admin.alerts.open') : t(`admin.alerts.res.${alert.resolution || 'dismissed'}`)}
        </span>
        <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">{t('admin.alerts.score', { n: alert.score })}</span>
        {!compact && <span className="text-sm text-slate-800 dark:text-zinc-100 min-w-0 truncate">{who}</span>}
        <span className="text-xs text-slate-500 dark:text-zinc-400 ml-auto">{formatDateTime(alert.createdAt, lang)}</span>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-2.5">
        {alert.reasons.map((r) => (
          <span key={r} className="ar-badge">
            {t(`admin.reason.${r}`)}
          </span>
        ))}
        <span className="ar-badge font-mono">{alert.route}</span>
      </div>
      {alert.excerpt && (
        <blockquote className="mt-2.5 border-l-2 border-[var(--line-strong)] pl-3 text-xs text-slate-600 dark:text-zinc-300 leading-relaxed line-clamp-3 [overflow-wrap:anywhere]">
          {alert.excerpt}
        </blockquote>
      )}
      {alert.status === 'open' ? (
        <div className="mt-3.5 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {RESOLUTIONS.map((r) => (
              <button key={r} type="button" disabled={busy !== null} aria-busy={busy === r} onClick={() => resolve(r)} className="ar-btn ar-btn-secondary ar-btn-sm">
                {busy === r && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {t(`admin.alerts.do.${r}`)}
              </button>
            ))}
            {!compact && onOpenUser && alert.userId && (
              <button type="button" onClick={() => onOpenUser(alert.userId as string)} className="ar-btn ar-btn-quiet ar-btn-sm">
                {t('admin.openUser')}
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('admin.alerts.howTo')}</p>
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-3">{t('admin.alerts.closedBy', { email: alert.resolvedBy || '—', time: formatDateTime(alert.resolvedAt, lang) })}</p>
      )}
    </li>
  );
};

export const AlertsTab: React.FC<{ onOpenUser: (id: string) => void }> = ({ onOpenUser }) => {
  const { t, lang } = useI18n();
  const [status, setStatus] = useState<'open' | 'resolved' | 'all'>('open');
  const [reload, setReload] = useState(0);
  const { data: rows, error, loading } = useAdminQuery<AiAlert[]>(`${status}:${reload}`, () => adminApi.alerts(status));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('admin.alerts.filter')}>
        {(['open', 'resolved', 'all'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className="ar-chip">
            {t(`admin.alerts.f.${s}`)}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-3xl leading-relaxed">{t('admin.alerts.lead')}</p>
      {error && !rows ? (
        <ErrorState title={t('admin.loadError')} text={errorText(error, t, lang)} retry={t('common.retry')} onRetry={() => setReload((r) => r + 1)} />
      ) : rows === null ? (
        <div className="skeleton h-32 rounded-2xl" aria-busy />
      ) : rows.length === 0 ? (
        <EmptyState icon={<CircleCheck className="w-6 h-6" />} title={status === 'open' ? t('admin.alerts.noneOpen') : t('admin.alerts.none')} />
      ) : (
        <ul className={`space-y-3 ${loading ? 'ar-viz-busy' : ''}`} aria-busy={loading}>
          {rows.map((a) => (
            <AlertItem key={a.id} alert={a} onResolved={() => setReload((r) => r + 1)} onOpenUser={onOpenUser} />
          ))}
        </ul>
      )}
    </div>
  );
};
