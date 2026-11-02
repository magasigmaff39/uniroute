import React, { useState } from 'react';
import { Plus, Trash2, Mail, CalendarClock, ExternalLink, Search } from 'lucide-react';
import type { OutreachContact, OutreachStatus } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { daysLeft } from '../../../shared/logic/dates.js';
import { formatDate } from '../planner/ui';

const STATUSES: OutreachStatus[] = ['draft', 'sent', 'read', 'interview', 'agreed', 'declined'];
const FOLLOW_UP_DAYS = 10;

const STATUS_TONE: Record<OutreachStatus, string> = {
  draft: '',
  sent: 'ar-badge-blue',
  read: 'ar-badge-blue',
  interview: 'ar-badge-amber',
  agreed: 'ar-badge-green',
  declined: 'ar-badge-rose',
};

const plusDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const today = () => new Date().toISOString().slice(0, 10);

interface OutreachTrackerProps {
  contacts: OutreachContact[];
  onSave: (c: Omit<OutreachContact, 'id' | 'updatedAt'> & { id?: string }) => void;
  onRemove: (id: string) => void;
  /** Keywords for the lab search links (the applicant's field) */
  field: string;
}

/** Letters to potential supervisors: Draft → Sent → Read → Interview → Agreed, with follow-up reminders. */
export const OutreachTracker: React.FC<OutreachTrackerProps> = ({ contacts, onSave, onRemove, field }) => {
  const { t, lang } = useI18n();
  const [form, setForm] = useState({ name: '', university: '', lab: '', email: '', topic: '' });
  const [query, setQuery] = useState(field);

  const add = () => {
    if (!form.name.trim()) return;
    onSave({ ...form, status: 'draft', sentAt: null, followUpAt: null, note: '' });
    setForm({ name: '', university: '', lab: '', email: '', topic: '' });
  };

  const setStatus = (c: OutreachContact, status: OutreachStatus) => {
    const sentAt = status === 'sent' && !c.sentAt ? today() : c.sentAt;
    const followUpAt = status === 'sent' ? plusDays(sentAt || today(), FOLLOW_UP_DAYS) : status === 'read' ? plusDays(today(), 7) : null;
    onSave({ ...c, status, sentAt, followUpAt });
  };

  const counts = STATUSES.map((s) => ({ s, n: contacts.filter((c) => c.status === s).length }));
  const q = encodeURIComponent(query.trim() || field || 'machine learning');

  return (
    <div className="space-y-4">
      <section className="ar-card p-5 sm:p-6 space-y-3">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('grad.outreach.findTitle')}</h3>
        <p className="text-sm text-slate-500 dark:text-zinc-400 leading-relaxed">{t('grad.outreach.findText')}</p>
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('grad.outreach.keywords')} aria-label={t('grad.outreach.keywords')} className="ar-input min-h-10 py-2 pl-9" />
          </div>
          <a href={`https://scholar.google.com/scholar?q=${q}`} target="_blank" rel="noreferrer" className="ar-btn ar-btn-secondary ar-btn-sm">
            Google Scholar <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a href={`https://www.semanticscholar.org/search?q=${q}`} target="_blank" rel="noreferrer" className="ar-btn ar-btn-secondary ar-btn-sm">
            Semantic Scholar <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a href={`https://www.findaphd.com/phds/?Keywords=${q}`} target="_blank" rel="noreferrer" className="ar-btn ar-btn-secondary ar-btn-sm">
            FindAPhD <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      <section className="ar-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('grad.outreach.tracker')}</h3>
          <div className="flex flex-wrap gap-1.5">
            {counts
              .filter((c) => c.n)
              .map(({ s, n }) => (
                <span key={s} className={`ar-badge ${STATUS_TONE[s]}`}>
                  {t(`grad.status.${s}`)} · {n}
                </span>
              ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {(['name', 'university', 'lab', 'email', 'topic'] as const).map((k) => (
            <input key={k} className="ar-input min-h-10 py-2" value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} placeholder={t(`grad.outreach.${k}`)} aria-label={t(`grad.outreach.${k}`)} />
          ))}
        </div>
        <button type="button" onClick={add} disabled={!form.name.trim()} className="ar-btn ar-btn-primary ar-btn-sm">
          <Plus className="w-4 h-4" /> {t('grad.outreach.add')}
        </button>

        {contacts.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-zinc-400">{t('grad.outreach.empty')}</p>
        ) : (
          <ul className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-xl overflow-hidden">
            {contacts.map((c) => {
              const due = c.followUpAt ? daysLeft(c.followUpAt) : null;
              const overdue = due !== null && due <= 0 && (c.status === 'sent' || c.status === 'read');
              return (
                <li key={c.id} className="p-3 sm:px-4 flex flex-col md:flex-row md:items-center gap-2 md:gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {c.name} {c.university && <span className="font-normal text-slate-500 dark:text-zinc-400">· {c.university}</span>}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">{[c.lab, c.topic].filter(Boolean).join(' · ') || '—'}</p>
                    {c.followUpAt && (c.status === 'sent' || c.status === 'read') && (
                      <p className={`text-xs mt-0.5 flex items-center gap-1 ${overdue ? 'text-rose-700 dark:text-rose-300 font-semibold' : 'text-slate-500 dark:text-zinc-400'}`}>
                        <CalendarClock className="w-3.5 h-3.5" /> {t(overdue ? 'grad.outreach.followUpNow' : 'grad.outreach.followUp', { date: formatDate(c.followUpAt, lang, { day: 'numeric', month: 'short' }) })}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {c.email && (
                      <a href={`mailto:${c.email}`} className="ar-btn ar-btn-icon w-9 h-9" title={c.email} aria-label={c.email}>
                        <Mail className="w-4 h-4" />
                      </a>
                    )}
                    <select value={c.status} onChange={(e) => setStatus(c, e.target.value as OutreachStatus)} className="ar-input min-h-9 py-1 w-auto text-sm" aria-label={t('grad.outreach.status')}>
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {t(`grad.status.${s}`)}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={() => onRemove(c.id)} className="ar-btn ar-btn-icon w-9 h-9 hover:!text-rose-600" aria-label={t('common.delete')} title={t('common.delete')}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-slate-500 dark:text-zinc-400">{t('grad.outreach.note', { n: FOLLOW_UP_DAYS })}</p>
      </section>
    </div>
  );
};
