import React, { useState } from 'react';
import { CalendarClock, ChevronDown, ChevronUp, ExternalLink, Info, Star, Wifi, Wallet } from 'lucide-react';
import type { Program } from '../../../shared/data/programs';
import { DESTINATION_BY_ID } from '../../../shared/data/languages.js';
import { daysLeft } from '../../../shared/logic/dates.js';
import { useI18n } from '../../i18n/I18nContext';
import { daysText, formatDate } from '../planner/ui';

const FUNDING_TONE: Record<Program['funding'], string> = {
  full: 'ar-badge-green',
  stipend: 'ar-badge-green',
  free: 'ar-badge-green',
  partial: 'ar-badge-blue',
  paid: '',
};

interface ProgramCardProps {
  program: Program;
  fit?: number;
  reasons?: { key: string; vars?: Record<string, string | number> }[];
  deadline?: string | null;
  favorite?: boolean;
  onToggleFavorite?: (id: string) => void;
  /** Extra action, e.g. «Рассчитать бюджет» in the language section */
  action?: { label: string; onClick: () => void };
}

/** One course or programme: type, where, how long, how much, funding, the next registration date and why it fits. */
export const ProgramCard: React.FC<ProgramCardProps> = ({ program: p, fit, reasons, deadline, favorite, onToggleFavorite, action }) => {
  const { t, tx, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const left = daysLeft(deadline ?? null);
  const flags = p.countries.map((c) => DESTINATION_BY_ID.get(c)?.flag).filter(Boolean).join(' ');

  return (
    <article className="ar-card p-4 sm:p-5 min-w-0 flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <span className="ar-badge ar-badge-blue">{t(`prog.type.${p.type}`)}</span>
            <span className={`ar-badge ${FUNDING_TONE[p.funding]}`}>{t(`prog.funding.${p.funding}`)}</span>
            {p.online && (
              <span className="ar-badge">
                <Wifi className="w-3 h-3" /> {t('prog.online')}
              </span>
            )}
            {flags && <span className="text-sm leading-none">{flags}</span>}
          </div>
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug break-words">{p.name}</h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{tx(p.organizer)}</p>
        </div>
        <div className="flex items-start gap-1.5 shrink-0">
          {fit !== undefined && (
            <div className="text-right">
              <div className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white leading-none">
                {fit}
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">%</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">{t('prog.fit')}</div>
            </div>
          )}
          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(p.id)}
              aria-pressed={favorite}
              aria-label={favorite ? t('prog.unfollow') : t('prog.follow')}
              title={favorite ? t('prog.unfollow') : t('prog.follow')}
              className={`ar-btn ar-btn-icon w-9 h-9 -mt-1 -mr-1 ${favorite ? 'text-amber-500 bg-amber-50 dark:text-amber-400 dark:bg-amber-500/10' : 'text-slate-400 hover:text-amber-500 dark:text-zinc-500'}`}
            >
              <Star className="w-4 h-4" fill={favorite ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </div>

      <p className="text-sm text-slate-600 dark:text-zinc-400 mt-2.5 leading-relaxed">{tx(p.description)}</p>

      {reasons && reasons.length > 0 && (
        <ul className="mt-2 space-y-1">
          {reasons.slice(0, 3).map((r) => (
            <li key={r.key} className="text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-1.5 leading-relaxed">
              <span className="mt-1.5 w-1 h-1 rounded-full bg-emerald-500 shrink-0" />
              {t(r.key, r.vars)}
            </li>
          ))}
        </ul>
      )}

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 text-xs">
        {[
          [t('prog.duration'), tx(p.duration)],
          [t('prog.cost'), tx(p.cost)],
          [t('prog.deadline'), tx(p.deadline)],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800/50">
            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{label}</dt>
            <dd className="text-slate-800 dark:text-zinc-200 mt-0.5 break-words">{value}</dd>
          </div>
        ))}
      </dl>

      {deadline && (
        <p className={`mt-2.5 text-xs flex items-start gap-1.5 ${left !== null && left <= 21 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-zinc-400'}`}>
          <CalendarClock className="w-3.5 h-3.5 shrink-0 mt-px" />
          <span>
            {t('prog.nextDate')}: <strong className="font-semibold">{formatDate(deadline, lang)}</strong> · {daysText(t, left)} <span className="text-slate-500">({t('dl.src.approximate').toLowerCase()})</span>
          </span>
        </p>
      )}

      {p.eligibility && (
        <p className="mt-2.5 text-xs flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
          <Info className="w-3.5 h-3.5 shrink-0 mt-px" />
          <span>{tx(p.eligibility)}</span>
        </p>
      )}

      {open && (
        <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed border-t border-[var(--line)] pt-3 animate-fadeIn">
          {p.intensity && (
            <p>
              <span className="font-semibold text-slate-800 dark:text-zinc-200">{t('prog.intensity')}:</span> {p.intensity[0] === p.intensity[1] ? p.intensity[0] : `${p.intensity[0]}–${p.intensity[1]}`} {t('common.hoursPerWeek')}
            </p>
          )}
          {p.housing?.length ? (
            <p>
              <span className="font-semibold text-slate-800 dark:text-zinc-200">{t('prog.housing')}:</span> {p.housing.map((h) => t(`lang.housing.${h}`)).join(', ')}
            </p>
          ) : null}
          <p className="px-3 py-2.5 rounded-xl border border-blue-100 bg-blue-50/60 text-blue-900 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-100">
            <span className="font-semibold">{t('olympiads.tips')}:</span> {tx(p.tips)}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 mt-auto pt-4">
        <a href={p.url} target="_blank" rel="noreferrer" className="ar-btn ar-btn-primary ar-btn-sm">
          <ExternalLink className="w-4 h-4" /> {t('olympiads.site')}
        </a>
        {action && (
          <button type="button" onClick={action.onClick} className="ar-btn ar-btn-secondary ar-btn-sm">
            <Wallet className="w-4 h-4" /> {action.label}
          </button>
        )}
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="ar-btn ar-btn-quiet ar-btn-sm ml-auto">
          {open ? (
            <>
              {t('common.hide')} <ChevronUp className="w-4 h-4" />
            </>
          ) : (
            <>
              {t('common.details')} <ChevronDown className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </article>
  );
};
