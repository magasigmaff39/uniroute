import React, { useState } from 'react';
import { Download, Plus, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { LearningAgreementRow } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { CREDIT_SYSTEMS, creditsToEcts } from '../../../shared/logic/programs.js';
import type { CreditSystem } from '../../../shared/logic/programs';

interface LearningAgreementProps {
  rows: LearningAgreementRow[];
  onChange: (rows: LearningAgreementRow[]) => void;
}

const SEMESTER_ECTS = 30;
const newRow = (): LearningAgreementRow => ({ id: `la_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, homeCourse: '', homeCredits: 0, hostCourse: '', hostEcts: 0 });

/**
 * Learning Agreement builder for an exchange semester: each home course is matched with the host course that
 * replaces it, credits are converted to ECTS, and mismatches that would cost a re-sit are flagged.
 */
export const LearningAgreement: React.FC<LearningAgreementProps> = ({ rows, onChange }) => {
  const { t } = useI18n();
  const [system, setSystem] = useState<CreditSystem>('kz_new');
  const list = rows.length ? rows : [newRow()];

  const update = (id: string, patch: Partial<LearningAgreementRow>) => onChange(list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const remove = (id: string) => onChange(list.filter((r) => r.id !== id));
  const hostTotal = list.reduce((n, r) => n + (Number(r.hostEcts) || 0), 0);
  const homeTotal = list.reduce((n, r) => n + creditsToEcts(r.homeCredits, system), 0);

  const exportCsv = () => {
    const header = ['Home course', `Home credits (${system})`, 'Home ECTS', 'Host course', 'Host ECTS'];
    const lines = list.map((r) => [r.homeCourse, r.homeCredits, creditsToEcts(r.homeCredits, system), r.hostCourse, r.hostEcts].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const blob = new Blob([`﻿${[header.join(','), ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'learning_agreement.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  return (
    <section className="ar-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('la.title')}</h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed max-w-2xl">{t('la.text')}</p>
        </div>
        <label className="block shrink-0">
          <span className="ar-label">{t('la.system')}</span>
          <select className="ar-input min-h-10 py-2" value={system} onChange={(e) => setSystem(e.target.value as CreditSystem)}>
            {(Object.keys(CREDIT_SYSTEMS) as CreditSystem[]).map((s) => (
              <option key={s} value={s}>
                {t(`credits.${s}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-2">
        {list.map((r, i) => {
          const homeEcts = creditsToEcts(r.homeCredits, system);
          const mismatch = r.homeCourse && r.hostCourse && Math.abs(homeEcts - (Number(r.hostEcts) || 0)) > 1;
          return (
            <div key={r.id} className={`rounded-xl border p-3 grid grid-cols-1 md:grid-cols-[1.4fr_90px_1.4fr_90px_auto] gap-2 items-end ${mismatch ? 'border-amber-300 bg-amber-50/50 dark:border-amber-500/40 dark:bg-amber-500/5' : 'border-[var(--line)]'}`}>
              <label className="block min-w-0">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  {i + 1}. {t('la.home')}
                </span>
                <input className="ar-input min-h-10 py-2" value={r.homeCourse} onChange={(e) => update(r.id, { homeCourse: e.target.value })} placeholder={t('la.homePh')} />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{t('la.credits')}</span>
                <input type="number" min={0} max={60} step={0.5} className="ar-input min-h-10 py-2" value={r.homeCredits || ''} onChange={(e) => update(r.id, { homeCredits: Number(e.target.value) || 0 })} />
              </label>
              <label className="block min-w-0">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{t('la.host')}</span>
                <input className="ar-input min-h-10 py-2" value={r.hostCourse} onChange={(e) => update(r.id, { hostCourse: e.target.value })} placeholder={t('la.hostPh')} />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">ECTS</span>
                <input type="number" min={0} max={60} step={0.5} className="ar-input min-h-10 py-2" value={r.hostEcts || ''} onChange={(e) => update(r.id, { hostEcts: Number(e.target.value) || 0 })} />
              </label>
              <button type="button" onClick={() => remove(r.id)} aria-label={t('common.delete')} title={t('common.delete')} className="ar-btn ar-btn-icon justify-self-end hover:!text-rose-600">
                <Trash2 className="w-4 h-4" />
              </button>
              {mismatch && (
                <p className="md:col-span-5 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {t('la.mismatch', { home: homeEcts, host: r.hostEcts })}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => onChange([...list, newRow()])} className="ar-btn ar-btn-secondary ar-btn-sm">
          <Plus className="w-4 h-4" /> {t('la.add')}
        </button>
        <button type="button" onClick={exportCsv} className="ar-btn ar-btn-quiet ar-btn-sm">
          <Download className="w-4 h-4" /> CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--line)] px-3 py-2.5">
          <p className="text-xs text-slate-500 dark:text-zinc-400">{t('la.homeTotal')}</p>
          <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{Math.round(homeTotal * 10) / 10} ECTS</p>
        </div>
        <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--line)] px-3 py-2.5">
          <p className="text-xs text-slate-500 dark:text-zinc-400">{t('la.hostTotal')}</p>
          <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{hostTotal} ECTS</p>
        </div>
        <div className={`rounded-xl border px-3 py-2.5 ${hostTotal >= SEMESTER_ECTS - 2 ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10' : 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10'}`}>
          <p className="text-xs text-slate-600 dark:text-zinc-300 flex items-center gap-1.5">
            {hostTotal >= SEMESTER_ECTS - 2 ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />} {t('la.semester')}
          </p>
          <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {hostTotal}/{SEMESTER_ECTS}
          </p>
        </div>
      </div>
      <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('la.note')}</p>
    </section>
  );
};
