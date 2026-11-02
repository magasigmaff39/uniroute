import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, FileCheck2, Loader2, Wand2, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { ApplicantProfile, WritingKind } from '../../types';
import type { Planner } from '../../hooks/usePlanner';
import { writingApi, type WritingReview } from '../../lib/api';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { describeApiError } from '../planner/ui';
import { WRITING_TEMPLATES } from '../../../shared/data/graduate.js';

/** Form fields that fill the template's {placeholders}, per document. */
const FIELDS: Record<WritingKind, string[]> = {
  cold_email: ['professor', 'university', 'program', 'topic', 'paper', 'intake'],
  sop: ['university', 'program', 'interest'],
  research_proposal: ['interest'],
  academic_cv: ['email', 'degree', 'school'],
  recommendation: ['teacher', 'position', 'subject', 'school', 'years'],
  sponsor_letter: ['sponsor', 'relation', 'university', 'program', 'start', 'end', 'amount', 'employer', 'position'],
  brag_sheet: ['deadline', 'platform'],
};

interface WritingStudioProps {
  kinds: WritingKind[];
  profile: ApplicantProfile;
  planner: Planner;
  initialKind?: WritingKind;
}

const countWords = (s: string) => (s.match(/[\p{L}\p{N}'’-]+/gu) || []).length;

export const WritingStudio: React.FC<WritingStudioProps> = ({ kinds, profile, planner, initialKind }) => {
  const { t, tx, lang } = useI18n();
  const { notify } = useToast();
  const [kind, setKind] = useState<WritingKind>(initialKind && kinds.includes(initialKind) ? initialKind : kinds[0]);
  const tpl = WRITING_TEMPLATES[kind];
  const [fields, setFields] = useState<Record<string, string>>({});
  const [text, setText] = useState<string>(planner.planner.drafts?.[kind] || '');
  const [drafting, setDrafting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<WritingReview | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const saveTimer = useRef<number | null>(null);

  // Switching the document loads its saved draft.
  useEffect(() => {
    setText(planner.planner.drafts?.[kind] || '');
    setReview(null);
    setModel(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const edit = (value: string) => {
    setText(value);
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => planner.saveDraft(kind, value), 800);
  };
  useEffect(() => () => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
  }, []);

  const words = useMemo(() => countWords(text), [text]);
  const [min, max] = tpl.words;
  const wordTone = words === 0 ? 'text-slate-500' : words < min ? 'text-amber-700 dark:text-amber-300' : words > max * 1.15 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300';

  const draft = async () => {
    if (text.trim() && !window.confirm(t('write.replaceConfirm'))) return;
    setDrafting(true);
    try {
      const res = await writingApi.draft(kind, fields, profile, lang);
      edit(res.text);
      setModel(res.model);
      setReview(null);
    } catch (err) {
      notify(describeApiError(t, err), 'error');
    } finally {
      setDrafting(false);
    }
  };

  const check = async () => {
    setReviewing(true);
    try {
      setReview(await writingApi.review(kind, text, profile, lang));
    } catch (err) {
      notify(describeApiError(t, err), 'error');
    } finally {
      setReviewing(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      notify(t('write.copied'), 'success');
    } catch {
      notify(t('common.error'), 'error');
    }
  };

  const download = () => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${kind}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  return (
    <div className="space-y-4">
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {kinds.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className="ar-chip">
              {t(`write.kind.${k}`)}
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 items-start">
        <aside className="ar-card p-4 sm:p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{tx(tpl.title)}</h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">{t('write.words', { min, max })}</p>
          </div>
          <div className="space-y-2.5">
            {FIELDS[kind].map((f) => (
              <label key={f} className="block">
                <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">{t(`write.field.${f}`)}</span>
                <input className="ar-input min-h-9 py-1.5 mt-1" value={fields[f] || ''} onChange={(e) => setFields((s) => ({ ...s, [f]: e.target.value }))} />
              </label>
            ))}
          </div>
          <button type="button" onClick={draft} disabled={drafting} aria-busy={drafting} className="ar-btn ar-btn-primary w-full">
            {drafting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />} {t('write.draft')}
          </button>
          <div className="pt-3 border-t border-[var(--line)]">
            <p className="text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5">{t('write.structure')}</p>
            <ol className="space-y-1.5 list-decimal pl-4 marker:text-slate-400">
              {tpl.sections.map((s) => (
                <li key={s.id} className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  <span className="font-semibold text-slate-800 dark:text-zinc-200">{tx(s.title)}</span> — {tx(s.hint)}
                </li>
              ))}
            </ol>
          </div>
        </aside>

        <section className="space-y-3 min-w-0">
          <div className="ar-card p-3 sm:p-4">
            <textarea value={text} onChange={(e) => edit(e.target.value)} placeholder={t('write.placeholder')} aria-label={tx(tpl.title)} rows={16} className="ar-input font-mono text-[13px] leading-relaxed min-h-[22rem]" lang="en" />
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
              <span className={`text-xs font-semibold tabular-nums ${wordTone}`}>{t('write.count', { n: words, min, max })}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {model && <span className="text-[11px] text-slate-400 dark:text-zinc-500">{model === 'template' ? t('write.fromTemplate') : model}</span>}
                <button type="button" onClick={copy} disabled={!text.trim()} className="ar-btn ar-btn-quiet ar-btn-sm">
                  <Copy className="w-4 h-4" /> {t('write.copy')}
                </button>
                <button type="button" onClick={download} disabled={!text.trim()} className="ar-btn ar-btn-quiet ar-btn-sm">
                  <Download className="w-4 h-4" /> .txt
                </button>
                <button type="button" onClick={check} disabled={reviewing || countWords(text) < 5} aria-busy={reviewing} className="ar-btn ar-btn-secondary ar-btn-sm">
                  {reviewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />} {t('write.check')}
                </button>
              </div>
            </div>
          </div>

          {review && (
            <div className="ar-card p-4 sm:p-5 space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{tx(review.summary)}</p>
                <span className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">{review.score}/10</span>
              </div>
              {review.strengths.length > 0 && (
                <ul className="space-y-1">
                  {review.strengths.map((s, i) => (
                    <li key={i} className="text-sm text-emerald-800 dark:text-emerald-300 flex items-start gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> {tx(s)}
                    </li>
                  ))}
                </ul>
              )}
              {review.issues.length > 0 && (
                <ul className="space-y-1.5">
                  {review.issues.map((s, i) => (
                    <li key={i} className="text-sm text-slate-700 dark:text-zinc-300 flex items-start gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                      <span>
                        {tx(s.text)}
                        {s.fix && s.fix !== s.text && <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{tx(s.fix)}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {review.rewriteOpening && (
                <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--line)] p-3">
                  <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mb-1">{t('ai.essay.rewriteOpening')}</p>
                  <p className="text-sm text-slate-700 dark:text-zinc-300 italic leading-relaxed" lang="en">
                    {review.rewriteOpening}
                  </p>
                </div>
              )}
              <p className="text-[11px] text-slate-400 dark:text-zinc-500">{review.model === 'rules' ? t('write.rulesOnly') : review.model}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
