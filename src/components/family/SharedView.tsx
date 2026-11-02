import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Circle, Copy, Loader2, MessageSquareText, Send, ShieldCheck, ExternalLink } from 'lucide-react';
import { shareApi, type SharedSnapshot } from '../../lib/api';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { BrandLogo } from '../ui/Brand';
import { Meter } from '../cabinet/ui';
import { describeApiError, daysText, formatDate } from '../planner/ui';
import { RECOMMENDER_GUIDES, WRITING_TEMPLATES } from '../../../shared/data/graduate.js';

/** What a parent, a teacher or a mentor sees by a guest link — read-only, plus comments where allowed. */
export const SharedView: React.FC<{ token: string }> = ({ token }) => {
  const { t, tx, lang, setLang, languages } = useI18n();
  const { notify } = useToast();
  const [data, setData] = useState<SharedSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [author, setAuthor] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    shareApi
      .view(token)
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(describeApiError(t, err)));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const send = async () => {
    if (text.trim().length < 2) return;
    setSending(true);
    try {
      await shareApi.comment(token, author.trim(), text.trim());
      setText('');
      notify(t('shared.comment.sent'), 'success');
      setData(await shareApi.view(token));
    } catch (err) {
      notify(describeApiError(t, err), 'error');
    } finally {
      setSending(false);
    }
  };

  const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)]">
      <header className="border-b border-[var(--line)] bg-[var(--surface)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <BrandLogo size="sm" />
          <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-zinc-800/80 p-0.5" role="group" aria-label={t('header.language')}>
            {languages.map((l) => (
              <button key={l.code} type="button" onClick={() => setLang(l.code)} aria-pressed={lang === l.code} className={`h-7 min-w-9 px-2 rounded-md text-xs font-semibold ${lang === l.code ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-700 dark:text-white' : 'text-slate-500 dark:text-zinc-400'}`}>
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {!data && !error && (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> {t('common.loading')}
          </p>
        )}
        {error && (
          <div className="ar-notice ar-notice-error" role="alert">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{error}</span>
          </div>
        )}
        {data && (
          <>
            <div>
              <p className="ar-kicker">{t(`family.scope.${data.scope}`)}</p>
              <h1 className="text-2xl sm:text-[28px] font-bold text-slate-950 dark:text-white leading-tight mt-1">{t(`shared.title.${data.scope}`, { name: data.student.firstName || '—' })}</h1>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mt-2">
                {[data.student.goal ? t(`goal.${data.student.goal}`) : null, data.student.targetYear ? t('shared.year', { year: data.student.targetYear }) : null].filter(Boolean).join(' · ')}
                {' · '}
                {t('family.link.until', { date: formatDate(data.expiresAt, lang, { day: 'numeric', month: 'short', year: 'numeric' }) })}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="ar-card p-5 space-y-3">
                <Meter value={data.documents.progress.percent} label={t('family.progress.docs', { done: data.documents.progress.uploadedRequired, total: data.documents.progress.required })} />
                <ul className="grid grid-cols-1 gap-1">
                  {data.documents.items
                    .filter((d) => d.required)
                    .map((d) => (
                      <li key={d.kind} className="text-xs text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
                        {d.uploaded ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Circle className="w-3.5 h-3.5 text-slate-300" />} {tx(d.title)}
                      </li>
                    ))}
                </ul>
              </section>
              <section className="ar-card p-5 space-y-3">
                <Meter value={data.tasks.total ? (data.tasks.done / data.tasks.total) * 100 : 0} tone="emerald" label={t('family.progress.tasks', { done: data.tasks.done, total: data.tasks.total })} />
                {data.tasks.overdue > 0 && <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{t('shared.overdue', { n: data.tasks.overdue })}</p>}
                <ul className="space-y-1">
                  {data.tasks.upcoming.map((x) => (
                    <li key={`${x.title}-${x.dueDate}`} className="text-xs text-slate-600 dark:text-zinc-400 flex justify-between gap-2">
                      <span className="min-w-0">{x.title}</span>
                      <span className="shrink-0 tabular-nums">{formatDate(x.dueDate, lang, { day: 'numeric', month: 'short' })}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {data.universities.length > 0 && (
              <section className="ar-card overflow-x-auto">
                <table className="w-full text-sm min-w-[620px]">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 dark:text-zinc-400 border-b border-[var(--line)]">
                      <th className="px-4 py-3 font-semibold">{t('family.budget.uni')}</th>
                      <th className="px-4 py-3 font-semibold">{t('prog.deadline')}</th>
                      {data.scope === 'parent' && <th className="px-4 py-3 font-semibold text-right">{t('family.budget.perYear')}</th>}
                      {data.scope === 'parent' && <th className="px-4 py-3 font-semibold text-right">{t('uni.safety')}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {data.universities.map((u) => (
                      <tr key={u.id} className="align-top">
                        <td className="px-4 py-2.5">
                          <a href={u.url} target="_blank" rel="noreferrer" className="font-semibold text-slate-900 dark:text-white hover:underline">
                            {u.flag} {u.shortName}
                          </a>
                          <p className="text-xs text-slate-500">{tx(u.country)}</p>
                          {u.grant && <p className="text-xs text-emerald-700 dark:text-emerald-300">{tx(u.grant)}</p>}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-zinc-300">
                          {u.deadline ? formatDate(u.deadline, lang, { day: 'numeric', month: 'short', year: 'numeric' }) : tx(u.deadlineText)}
                          <span className="block text-xs text-slate-500">{daysText(t, u.daysLeft)}</span>
                        </td>
                        {data.scope === 'parent' && <td className="px-4 py-2.5 text-right tabular-nums">{money(u.tuition + u.living)}</td>}
                        {data.scope === 'parent' && (
                          <td className="px-4 py-2.5 text-right">
                            <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" /> {u.safety ?? '—'}/10
                            </span>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {data.scope === 'recommender' && (
              <>
                <section className="ar-card p-5 sm:p-6 space-y-3">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('shared.rec.about')}</h2>
                  <ul className="text-sm text-slate-700 dark:text-zinc-300 space-y-1">
                    {data.student.school && <li>{t('shared.rec.school', { school: data.student.school })}</li>}
                    {data.student.careerGoal && <li>{t('shared.rec.goal', { goal: data.student.careerGoal })}</li>}
                    {data.student.olympiadDetails && <li>{data.student.olympiadDetails}</li>}
                  </ul>
                  {data.achievements && data.achievements.length > 0 && (
                    <ul className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-xl">
                      {data.achievements.map((a, i) => (
                        <li key={i} className="px-3 py-2 text-sm">
                          <span className="font-semibold text-slate-900 dark:text-white">{a.title}</span>
                          <span className="text-slate-500"> {[a.organization, a.role, a.startDate?.slice(0, 7)].filter(Boolean).join(' · ')}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {data.bragSheet && <pre className="whitespace-pre-wrap text-sm bg-[var(--surface-subtle)] border border-[var(--line)] rounded-xl p-3 font-sans">{data.bragSheet}</pre>}
                </section>
                <section className="ar-card p-5 sm:p-6 space-y-3">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('shared.rec.how')}</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {RECOMMENDER_GUIDES.map((g) => (
                      <div key={g.platform} className="rounded-xl border border-[var(--line)] p-3">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{tx(g.platform)}</p>
                        <ol className="mt-1.5 list-decimal pl-4 space-y-1 text-xs text-slate-600 dark:text-zinc-400">
                          {g.steps.map((s) => (
                            <li key={s}>{tx(s)}</li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-[var(--line)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{tx(WRITING_TEMPLATES.recommendation.title)}</p>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(WRITING_TEMPLATES.recommendation.skeleton).then(() => notify(t('write.copied'), 'success'), () => undefined)}
                        className="ar-btn ar-btn-quiet ar-btn-sm"
                      >
                        <Copy className="w-4 h-4" /> {t('write.copy')}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap text-xs text-slate-600 dark:text-zinc-400 mt-2 font-mono" lang="en">
                      {WRITING_TEMPLATES.recommendation.skeleton}
                    </pre>
                  </div>
                </section>
              </>
            )}

            {data.scope === 'mentor' && data.texts && (
              <section className="ar-card p-5 sm:p-6 space-y-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('shared.mentor.texts')}</h2>
                {(['sop', 'researchProposal', 'essay'] as const)
                  .filter((k) => data.texts?.[k])
                  .map((k) => (
                    <details key={k} className="rounded-xl border border-[var(--line)] p-3" open={k === 'sop' || !data.texts?.sop}>
                      <summary className="text-sm font-semibold text-slate-900 dark:text-white">{t(`shared.mentor.${k}`)}</summary>
                      <pre className="whitespace-pre-wrap text-sm text-slate-700 dark:text-zinc-300 mt-2 font-sans leading-relaxed">{data.texts?.[k]}</pre>
                    </details>
                  ))}
                {!data.texts.sop && !data.texts.researchProposal && !data.texts.essay && <p className="text-sm text-slate-500">{t('shared.mentor.none')}</p>}
              </section>
            )}

            {data.scope !== 'parent' && (
              <section className="ar-card p-5 sm:p-6 space-y-3">
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                  <MessageSquareText className="w-5 h-5 text-blue-600 dark:text-blue-300" /> {t('shared.comment.title')}
                </h2>
                {(data.comments || []).map((c) => (
                  <div key={c.id} className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3">
                    <p className="text-xs font-semibold text-slate-600 dark:text-zinc-400">
                      {c.author} · {formatDate(c.createdAt, lang, { day: 'numeric', month: 'short' })}
                    </p>
                    <p className="text-sm text-slate-800 dark:text-zinc-200 mt-1 whitespace-pre-line">{c.text}</p>
                  </div>
                ))}
                <input className="ar-input" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder={t('shared.comment.author')} aria-label={t('shared.comment.author')} maxLength={80} />
                <textarea className="ar-input" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('shared.comment.text')} aria-label={t('shared.comment.text')} maxLength={3000} />
                <button type="button" onClick={send} disabled={sending || text.trim().length < 2} aria-busy={sending} className="ar-btn ar-btn-primary">
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} {t('shared.comment.send')}
                </button>
              </section>
            )}

            <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> {t('shared.privacy')}{' '}
              <a href={window.location.pathname} className="ar-link">
                UniRoute <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </>
        )}
      </main>
    </div>
  );
};
