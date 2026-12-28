// «Заявки»: one card per university of the list — where the application stands, how the documents are
// submitted, the next important date, notes, and the official page to submit on.
import { uniName } from '../../utils/uniName';
import React, { useState } from 'react';
import { ExternalLink, MessageSquareText, Plus, StickyNote, Trash2 } from 'lucide-react';
import type { ApplicationStatus, SubmissionChannel } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { UniversityCrest } from '../ui/UniversityCrest';
import { TierBadge } from '../radar/parts';
import { EmptyState } from '../cabinet/ui';
import { StatTile, daysText, formatDate } from '../planner/ui';
import { APPLICATION_FLOW, APPLICATION_OUTCOMES, applicationOf, statusRank } from '../../utils/route';
import type { RouteActions } from './RouteSection';

const CHANNELS: SubmissionChannel[] = ['unknown', 'online', 'in_person', 'email', 'post'];
const ALL_STATUSES: ApplicationStatus[] = [...APPLICATION_FLOW, ...APPLICATION_OUTCOMES];

/** Progress of one application along the usual flow: filled dots up to its status. */
const Flow: React.FC<{ status: ApplicationStatus }> = ({ status }) => {
  const { t } = useI18n();
  const rank = statusRank(status);
  const outcome = APPLICATION_OUTCOMES.includes(status);
  return (
    <ol className="flex items-center gap-1" aria-label={t('route.app.flow')}>
      {APPLICATION_FLOW.map((s, i) => {
        const reached = statusRank(s) <= rank;
        return (
          <li key={s} className="flex items-center gap-1" title={t(`route.app.status.${s}`)}>
            <span className={`block w-2 h-2 rotate-45 ${reached ? (status === s && !outcome ? 'bg-[var(--signal)]' : 'bg-[var(--ink-strong)]') : 'border border-[var(--line-strong)]'}`} />
            {i < APPLICATION_FLOW.length - 1 && <span className={`block w-3 sm:w-5 h-px ${statusRank(APPLICATION_FLOW[i + 1]) <= rank ? 'bg-[var(--ink-strong)]' : 'bg-[var(--line-strong)]'}`} />}
          </li>
        );
      })}
      {outcome && <span className={`ml-1.5 ar-badge ${status === 'rejected' ? 'ar-badge-rose' : status === 'waitlist' ? 'ar-badge-amber' : 'ar-badge-green'}`}>{t(`route.app.status.${status}`)}</span>}
    </ol>
  );
};

export const ApplicationsTab: React.FC<RouteActions> = ({ view, route, updateApplication, setNote, openTab, openAddUniversity, removeUniversity }) => {
  const { t, tx, lang } = useI18n();
  const [notesOpen, setNotesOpen] = useState<Record<string, boolean>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const items = view.list.items;

  if (!items.length)
    return (
      <EmptyState icon={<Plus className="w-5 h-5" />} title={t('route.app.emptyTitle')} text={t('route.app.emptyText')} cta={t('uni.add.title')} onClick={openAddUniversity} />
    );

  const apps = items.map((it) => ({ it, app: applicationOf(route, it.uni.id) }));
  const submitted = apps.filter(({ app }) => statusRank(app.status) >= statusRank('submitted')).length;
  const waiting = apps.filter(({ app }) => ['submitted', 'verified', 'exam', 'waiting', 'waitlist'].includes(app.status)).length;
  const accepted = apps.filter(({ app }) => ['accepted', 'enrolled'].includes(app.status)).length;
  const unknownChannel = apps.filter(({ app }) => app.channel === 'unknown').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label={t('route.app.stat.submitted')} value={`${submitted} / ${items.length}`} />
        <StatTile label={t('route.app.stat.waiting')} value={waiting} />
        <StatTile label={t('route.app.stat.accepted')} value={accepted} tone={accepted ? 'text-emerald-700 dark:text-emerald-300' : undefined} />
        <StatTile label={t('route.app.stat.channel')} value={unknownChannel} tone={unknownChannel ? 'text-amber-700 dark:text-amber-300' : undefined} hint={unknownChannel ? t('route.app.stat.channelHint') : undefined} />
      </div>

      <ul className="space-y-3">
        {apps.map(({ it, app }) => {
          const id = it.uni.id;
          const note = drafts[id] ?? route.notes?.[id] ?? '';
          const isPrimary = route.primaryId === id;
          const isBackup = (route.backupIds || []).includes(id);
          return (
            <li key={id} className="ar-card p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <UniversityCrest uni={it.uni} size={40} rounded="rounded-lg" />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{uniName(it.uni)}</p>
                    {isPrimary && <span className="ar-badge ar-badge-signal">{t('route.app.primary')}</span>}
                    {isBackup && <span className="ar-badge">{t('route.app.backup')}</span>}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    {it.uni.flag} {it.uni.city || tx(it.uni.country)} · {it.known ? `≈${it.probability}%` : t('route.world.noChance')} ·{' '}
                    {it.deadline ? t('route.app.deadline', { date: formatDate(it.deadline, lang), days: daysText(t, it.daysLeft) }) : t(it.known ? 'dl.days.none' : 'route.world.noDate')}
                  </p>
                </div>
                <span className="hidden sm:block shrink-0">{it.known ? <TierBadge tier={it.tier} /> : <span className="ar-badge">{t('uni.world.badge')}</span>}</span>
              </div>

              <div className="mt-4">
                <Flow status={app.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
                <label className="min-w-0">
                  <span className="ar-label">{t('route.app.statusLabel')}</span>
                  <select value={app.status} onChange={(e) => updateApplication(id, { status: e.target.value as ApplicationStatus })} className="ar-input mt-1.5">
                    {ALL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`route.app.status.${s}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="ar-label">{t('route.app.channel')}</span>
                  <select value={app.channel} onChange={(e) => updateApplication(id, { channel: e.target.value as SubmissionChannel })} className="ar-input mt-1.5">
                    {CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {t(`route.app.channel.${c}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="ar-label">{t('route.app.nextDate')}</span>
                  <input type="date" value={app.nextDate || ''} onChange={(e) => updateApplication(id, { nextDate: e.target.value || null })} className="ar-input mt-1.5" />
                </label>
                <label className="min-w-0">
                  <span className="ar-label">{t('route.app.nextLabel')}</span>
                  <input defaultValue={app.nextLabel || ''} onBlur={(e) => e.target.value !== (app.nextLabel || '') && updateApplication(id, { nextLabel: e.target.value })} placeholder={t('route.app.nextLabelPh')} className="ar-input mt-1.5" />
                </label>
              </div>

              {app.channel === 'unknown' && (
                <p className="text-xs text-amber-800 dark:text-amber-200 mt-3 leading-relaxed">
                  {t('route.app.channelUnknown')}{' '}
                  <button type="button" onClick={() => openTab('check', id)} className="ar-link text-xs">
                    {t('route.app.ask')}
                  </button>
                </p>
              )}

              {notesOpen[id] && (
                <label className="block mt-3 animate-fadeIn">
                  <span className="ar-label">{t('route.app.note')}</span>
                  <textarea value={note} onChange={(e) => setDrafts((d) => ({ ...d, [id]: e.target.value }))} onBlur={() => drafts[id] !== undefined && setNote(id, drafts[id])} rows={3} placeholder={t('route.app.notePh')} className="ar-input mt-1.5 !h-auto py-2.5 leading-relaxed" />
                </label>
              )}

              <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-[var(--line)]">
                <a href={it.uni.links?.admissions || it.uni.officialPortalUrl} target="_blank" rel="noreferrer" className="ar-btn ar-btn-secondary ar-btn-sm">
                  <ExternalLink className="w-3.5 h-3.5" /> {t('route.app.portal')}
                </a>
                <button type="button" onClick={() => openTab('check', id)} className="ar-btn ar-btn-quiet ar-btn-sm">
                  <MessageSquareText className="w-3.5 h-3.5" /> {t('route.app.answers')}
                </button>
                <button type="button" onClick={() => setNotesOpen((o) => ({ ...o, [id]: !o[id] }))} aria-expanded={Boolean(notesOpen[id])} className="ar-btn ar-btn-quiet ar-btn-sm">
                  <StickyNote className="w-3.5 h-3.5" /> {note ? t('route.app.noteEdit') : t('route.app.noteAdd')}
                </button>
                <span className="flex-1" />
                {app.updatedAt && <span className="text-xs text-slate-400 dark:text-zinc-500">{t('route.app.updated', { date: formatDate(app.updatedAt.slice(0, 10), lang, { day: 'numeric', month: 'short' }) })}</span>}
                <button type="button" onClick={() => removeUniversity(id)} aria-label={t('uni.remove')} title={t('uni.remove')} className="ar-btn ar-btn-icon hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <button type="button" onClick={openAddUniversity} className="ar-btn ar-btn-primary">
        <Plus className="w-4 h-4" /> {t('uni.add.title')}
      </button>
    </div>
  );
};
