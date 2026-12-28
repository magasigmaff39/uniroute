// «Проверка информации»: official sources of each university and how fresh its data is, the questions worth
// asking the admissions office, a log of the answers (answers that disagree are flagged) and the official
// registries of every country on the route.
import { uniShort } from '../../utils/uniName';
import React, { useMemo, useState } from 'react';
import { AlertTriangle, BadgeCheck, Check, ClipboardCopy, ExternalLink, FileCheck2, Info, PhoneCall, Plus, Trash2, X } from 'lucide-react';
import type { AnswerSource, University } from '../../types';
import { UNIVERSITY_BY_ID } from '../../data/universities';
import { OFFICIAL_KINDS, OFFICIAL_SOURCES } from '../../../shared/data/sources.js';
import { useI18n } from '../../i18n/I18nContext';
import { formatDate } from '../planner/ui';
import { OfficialLinks, Sub } from './parts';
import { CLARIFY_TOPICS, freshness, groupAnswers, topicsFor, type AnswerGroup } from '../../utils/route';
import type { RouteActions } from './RouteSection';

const SOURCES: AnswerSource[] = ['phone', 'visit', 'website', 'instagram', 'email', 'chat', 'other'];
const today = () => new Date().toISOString().slice(0, 10);
const isTopic = (s: string) => (CLARIFY_TOPICS as readonly string[]).includes(s);

/** «Записать ответ»: what was answered, by whom, through which channel, and whether it is confirmed in writing. */
const AnswerForm: React.FC<{ topic?: string; universityId: string | null; onSave: RouteActions['addAnswer']; onCancel: () => void }> = ({ topic, universityId, onSave, onCancel }) => {
  const { t } = useI18n();
  const [question, setQuestion] = useState(topic || '');
  const [answer, setAnswer] = useState('');
  const [source, setSource] = useState<AnswerSource>('phone');
  const [who, setWho] = useState('');
  const [date, setDate] = useState(today());
  const [written, setWritten] = useState(false);
  const ready = question.trim() && answer.trim();
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    onSave({ universityId, topic: question.trim(), answer: answer.trim(), source, who: who.trim(), date, written });
    onCancel();
  };
  return (
    <form onSubmit={save} className="rounded-xl border border-[var(--line-strong)] bg-[var(--surface-subtle)] p-4 space-y-3 animate-fadeIn">
      {!topic && (
        <label className="block">
          <span className="ar-label">{t('route.check.form.question')}</span>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t('route.check.form.questionPh')} className="ar-input mt-1.5" />
        </label>
      )}
      <label className="block">
        <span className="ar-label">{t('route.check.form.answer')}</span>
        <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={3} placeholder={t('route.check.form.answerPh')} className="ar-input mt-1.5 !h-auto py-2.5 leading-relaxed" autoFocus />
      </label>
      <div>
        <span className="ar-label">{t('route.check.form.source')}</span>
        <div className="flex flex-wrap gap-1.5 mt-1.5" role="radiogroup" aria-label={t('route.check.form.source')}>
          {SOURCES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={source === s} onClick={() => setSource(s)} className="ar-chip">
              {t(`route.source.${s}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="ar-label">{t('route.check.form.who')}</span>
          <input value={who} onChange={(e) => setWho(e.target.value)} placeholder={t('route.check.form.whoPh')} className="ar-input mt-1.5" />
        </label>
        <label className="block">
          <span className="ar-label">{t('route.check.form.date')}</span>
          <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} className="ar-input mt-1.5" />
        </label>
      </div>
      <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-200 cursor-pointer">
        <input type="checkbox" checked={written} onChange={(e) => setWritten(e.target.checked)} className="mt-0.5 w-4 h-4 accent-[var(--brand)]" />
        <span>
          {t('route.check.form.written')}
          <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{t('route.check.form.writtenHint')}</span>
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={!ready} className="ar-btn ar-btn-primary ar-btn-sm">
          <Check className="w-3.5 h-3.5" /> {t('common.save')}
        </button>
        <button type="button" onClick={onCancel} className="ar-btn ar-btn-quiet ar-btn-sm">
          <X className="w-3.5 h-3.5" /> {t('common.cancel')}
        </button>
      </div>
    </form>
  );
};

/** One question with all its answers; disagreeing answers get the advice how to settle them. */
const GroupCard: React.FC<{ group: AnswerGroup; onToggleWritten: (id: string, written: boolean) => void; onRemove: (id: string) => void }> = ({ group, onToggleWritten, onRemove }) => {
  const { t, lang } = useI18n();
  const uni = group.universityId ? UNIVERSITY_BY_ID.get(group.universityId) : null;
  return (
    <li className={`rounded-xl border p-4 ${group.conflict ? 'border-amber-300 dark:border-amber-500/40' : 'border-[var(--line)]'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-white min-w-0">
          {isTopic(group.topic) ? t(`route.topic.${group.topic}`) : group.topic}
          <span className="font-normal text-slate-500 dark:text-zinc-400"> · {uni ? uniShort(uni) : t('route.check.general')}</span>
        </p>
        {group.conflict ? (
          <span className="ar-badge ar-badge-amber">{t('route.check.conflictBadge')}</span>
        ) : group.resolved ? (
          <span className="ar-badge ar-badge-green">{t('route.check.resolvedBadge')}</span>
        ) : group.confirmed?.written ? (
          <span className="ar-badge ar-badge-green">{t('route.check.writtenBadge')}</span>
        ) : null}
      </div>
      {group.conflict && (
        <div className="mt-2.5 flex gap-2 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-px" />
          <span>{t('route.check.conflictHow')}</span>
        </div>
      )}
      <ul className="mt-3 space-y-2.5">
        {group.answers.map((a) => (
          <li key={a.id} className="flex items-start gap-3">
            <span className="font-mono text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums shrink-0 w-16 mt-0.5">{formatDate(a.date, lang, { day: 'numeric', month: 'short' })}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-800 dark:text-zinc-100 leading-relaxed break-words">{a.answer}</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                {t(`route.source.${a.source}`)}
                {a.who ? ` · ${a.who}` : ''}
                {a.written ? ` · ${t('route.check.writtenBadge')}` : ''}
              </p>
            </div>
            <span className="flex shrink-0">
              <button type="button" onClick={() => onToggleWritten(a.id, !a.written)} aria-pressed={a.written} title={t('route.check.markWritten')} aria-label={t('route.check.markWritten')} className={`ar-btn ar-btn-icon ${a.written ? '!text-emerald-600 dark:!text-emerald-300' : ''}`}>
                <FileCheck2 className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => onRemove(a.id)} title={t('common.delete')} aria-label={t('common.delete')} className="ar-btn ar-btn-icon hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-300">
                <Trash2 className="w-4 h-4" />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
};

export const CheckTab: React.FC<RouteActions> = ({ view, profile, route, addAnswer, updateAnswer, removeAnswer, focus }) => {
  const { t, lang } = useI18n();
  const list = view.list.items.map((it) => it.uni);
  const focusUni = focus && UNIVERSITY_BY_ID.has(focus) ? focus : null;
  const [selected, setSelected] = useState<string | null>(() => focusUni || route.primaryId || list[0]?.id || null);
  // Opened from «how are the documents submitted?»: that question starts open (the tab remounts on every opening).
  const [formTopic, setFormTopic] = useState<string | null>(() => (focus && isTopic(focus) ? focus : null));
  const [copied, setCopied] = useState(false);

  const uni: University | null = selected ? UNIVERSITY_BY_ID.get(selected) || null : null;
  const groups = useMemo(() => groupAnswers(route.answers || []), [route.answers]);
  const groupsHere = groups.filter((g) => (g.universityId || null) === (selected || null));
  const topics = topicsFor(uni, view.step);
  const byTopic = new Map(groupsHere.map((g) => [g.topic, g]));
  const clarified = topics.filter((tp) => byTopic.get(tp)?.confirmed).length;
  const openTopics = topics.filter((tp) => !byTopic.get(tp)?.confirmed);
  const conflicts = groups.filter((g) => g.conflict).length;
  const fresh = uni ? freshness(uni) : null;

  const regions = new Set<string>([...(profile.targetRegions || []), 'world']);
  const countries = new Set(view.countries);
  const sources = OFFICIAL_SOURCES.filter((s) => regions.has(s.region) && (s.region === 'kazakhstan' || s.region === 'world' || !countries.size || countries.has(s.country)));
  const sourceCountries = Array.from(new Set(sources.map((s) => s.country)));

  const script = [t('route.check.script.hello', { name: uni ? uniShort(uni) : '' }), ...openTopics.map((tp, i) => `${i + 1}. ${t(`route.topic.${tp}`)}`), t('route.check.script.end')].join('\n');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(script);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500 dark:text-zinc-400 max-w-3xl leading-relaxed">{t('route.check.lead')}</p>

      {conflicts > 0 && (
        <div role="status" className="rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 flex gap-2.5 text-sm text-amber-900 dark:text-amber-100">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {t('route.check.conflicts', { n: conflicts })}
        </div>
      )}

      {/* Whose information */}
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('route.check.whose')}>
        <button type="button" role="radio" aria-checked={selected === null} onClick={() => setSelected(null)} className="ar-chip">
          {t('route.check.general')}
        </button>
        {list.map((u) => (
          <button key={u.id} type="button" role="radio" aria-checked={selected === u.id} onClick={() => setSelected(u.id)} className="ar-chip">
            {uniShort(u)}
          </button>
        ))}
      </div>

      {/* Official sources and freshness of the record */}
      {uni && fresh && (
        <section className="ar-card p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-[var(--signal-ink)]" /> {t('route.check.official', { name: uniShort(uni) })}
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('route.check.officialText')}</p>
          <div className="mt-3">
            <OfficialLinks uni={uni} />
          </div>
          <ul className="mt-4 space-y-1.5 text-sm">
            <li className="flex gap-2 text-slate-700 dark:text-zinc-200">
              <Info className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0 mt-0.5" />
              {uni.dataLevel === 'world' ? t('route.check.world') : fresh.verifiedAt ? t('route.check.verified', { date: formatDate(`${fresh.verifiedAt}-01`, lang, { month: 'long', year: 'numeric' }) }) : t('route.check.kb')}
            </li>
            {uni.dataLevel === 'basic' && (
              <li className="flex gap-2 text-slate-700 dark:text-zinc-200">
                <Info className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0 mt-0.5" /> {t('route.check.basic')}
              </li>
            )}
            {fresh.deadlinePassed && (
              <li className="flex gap-2 text-amber-800 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {t('route.check.oldDeadline', { date: uni.regularDeadline })}
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Questions to clarify */}
      <section className="ar-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('route.check.ask', { name: uni ? uniShort(uni) : t('route.check.generalLower') })}</h2>
          <span className="font-mono text-xs text-slate-500 dark:text-zinc-400 tabular-nums">{t('route.check.progress', { done: clarified, total: topics.length })}</span>
        </div>
        <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('route.check.askText')}</p>
        <ul className="mt-4 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {topics.map((tp) => {
            const g = byTopic.get(tp);
            return (
              <li key={tp} className="py-3">
                <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white leading-snug">{t(`route.topic.${tp}`)}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">{t(`route.topic.${tp}.hint`)}</p>
                    {g && (
                      <p className={`text-xs mt-1.5 leading-relaxed ${g.conflict ? 'text-amber-800 dark:text-amber-200' : 'text-slate-700 dark:text-zinc-200'}`}>
                        {g.conflict ? t('route.check.conflictShort', { n: g.answers.length }) : `${t('route.check.answer')}: ${(g.confirmed || g.answers[0]).answer}`}
                      </p>
                    )}
                  </div>
                  <span className="flex items-center gap-2 shrink-0">
                    {g?.confirmed?.written ? <span className="ar-badge ar-badge-green">{t('route.check.writtenBadge')}</span> : g?.confirmed ? <span className="ar-badge ar-badge-blue">{t('route.check.clarified')}</span> : null}
                    <button type="button" onClick={() => setFormTopic(formTopic === tp ? null : tp)} aria-expanded={formTopic === tp} className="ar-btn ar-btn-secondary ar-btn-sm">
                      <Plus className="w-3.5 h-3.5" /> {t('route.check.record')}
                    </button>
                  </span>
                </div>
                {formTopic === tp && (
                  <div className="mt-3">
                    <AnswerForm topic={tp} universityId={selected} onSave={addAnswer} onCancel={() => setFormTopic(null)} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-3">
          {formTopic === '__custom' ? (
            <AnswerForm universityId={selected} onSave={addAnswer} onCancel={() => setFormTopic(null)} />
          ) : (
            <button type="button" onClick={() => setFormTopic('__custom')} className="ar-btn ar-btn-quiet ar-btn-sm">
              <Plus className="w-3.5 h-3.5" /> {t('route.check.custom')}
            </button>
          )}
        </div>
      </section>

      {/* One call instead of many trips */}
      {openTopics.length > 0 && (
        <section className="ar-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-slate-500 dark:text-zinc-400" /> {t('route.check.script.title')}
            </h2>
            <button type="button" onClick={copy} className="ar-btn ar-btn-secondary ar-btn-sm">
              {copied ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />} {copied ? t('route.check.script.copied') : t('route.check.script.copy')}
            </button>
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('route.check.script.text')}</p>
          <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-4 text-sm text-slate-800 dark:text-zinc-100 font-sans leading-relaxed">{script}</pre>
        </section>
      )}

      {/* Log */}
      <section className="ar-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('route.check.log')}</h2>
        {groups.length ? (
          <ul className="mt-4 space-y-2.5">
            {[...groups]
              .sort((a, b) => Number(b.conflict) - Number(a.conflict))
              .map((g) => (
                <GroupCard key={g.key} group={g} onToggleWritten={(id, written) => updateAnswer(id, { written })} onRemove={removeAnswer} />
              ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-2">{t('route.check.logEmpty')}</p>
        )}
      </section>

      {/* Official registries */}
      <section className="ar-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('route.sources.title')}</h2>
        <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('route.sources.text')}</p>
        <div className="mt-4 space-y-4">
          {sourceCountries.map((country) => (
            <div key={country}>
              <Sub className="mb-2">{t(country)}</Sub>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {sources
                  .filter((s) => s.country === country)
                  .map((s) => {
                    const official = OFFICIAL_KINDS.includes(s.kind);
                    return (
                      <li key={s.id}>
                        <a href={s.url} target="_blank" rel="noreferrer" className="h-full flex items-start gap-3 rounded-xl border border-[var(--line)] p-3.5 hover:border-[var(--line-strong)] hover:bg-[var(--surface-subtle)] transition-colors">
                          <span className="flex-1 min-w-0">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-slate-900 dark:text-white">{s.name}</span>
                              <span className={`ar-badge ${official ? 'ar-badge-green' : ''}`}>{t(official ? 'route.sources.official' : 'route.sources.helper')}</span>
                            </span>
                            <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">{t(s.what)}</span>
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0 mt-1" />
                        </a>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-xl border border-[var(--line)] p-4">
          <Sub>{t('route.rules.title')}</Sub>
          <ol className="mt-2 space-y-1.5">
            {[1, 2, 3, 4].map((n) => (
              <li key={n} className="text-sm text-slate-700 dark:text-zinc-200 leading-relaxed flex gap-2">
                <span className="font-mono text-xs text-slate-400 dark:text-zinc-500 mt-0.5 w-4 shrink-0">{n}</span> {t(`route.rules.${n}`)}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
};
