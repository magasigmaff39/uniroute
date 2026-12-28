import { uniShort } from '../../utils/uniName';
import React, { useMemo, useState } from 'react';
import { ExternalLink, Star, CheckCircle2, AlertTriangle, Plus, Trash2, Search, FlaskConical, BookOpenCheck } from 'lucide-react';
import type { ApplicantProfile, IntendedMajor, TargetRegion } from '../../types';
import type { Planner } from '../../hooks/usePlanner';
import type { GraduateType } from '../../../shared/data/graduate';
import type { CreditSystem, GradeScale } from '../../../shared/logic/programs';
import { useI18n } from '../../i18n/I18nContext';
import { SectionHeader, SectionTabs } from '../cabinet/ui';
import { UniversityCrest } from '../ui/UniversityCrest';
import { WritingStudio } from '../writing/WritingStudio';
import { OutreachTracker } from './OutreachTracker';
import { UNIVERSITY_BY_ID } from '../../data/universities';
import { ACADEMIC_PORTFOLIO, GRADUATE_PROGRAMS, GRADUATE_SCHOLARSHIPS, PHD_PORTALS, POST_STUDY_WORK } from '../../../shared/data/graduate.js';
import { CREDIT_SYSTEMS, GRADE_SCALES, fundingBalance, prerequisiteCoverage, toGpa4 } from '../../../shared/logic/programs.js';

export type GraduateTab = 'programs' | 'scholarships' | 'outreach' | 'funding' | 'documents' | 'credits' | 'phd';

interface GraduateSectionProps {
  profile: ApplicantProfile;
  planner: Planner;
  initialTab?: GraduateTab;
  onSaveProfile: (patch: Partial<ApplicantProfile>) => void;
}

const REGIONS: TargetRegion[] = ['kazakhstan', 'europe', 'usa_canada', 'asia'];
type PrereqRow = { id: string; area: string; requiredEcts: number; credits: number; system: CreditSystem };

/** «Магистратура и PhD»: programmes, scholarships, supervisors, TA/RA funding, SOP and proposal, credits, PhD search. */
export const GraduateSection: React.FC<GraduateSectionProps> = ({ profile, planner, initialTab, onSaveProfile }) => {
  const { t, tx } = useI18n();
  const [tab, setTab] = useState<GraduateTab>(initialTab || 'programs');
  const majors = new Set<IntendedMajor>(profile.targetMajors || []);
  const favorites = planner.planner.favoriteProgramIds || [];

  // Programmes
  const [type, setType] = useState<GraduateType | 'all'>('all');
  const [region, setRegion] = useState<TargetRegion | 'all'>('all');
  const [fundedOnly, setFundedOnly] = useState(false);
  const [noGre, setNoGre] = useState(false);
  const [mineOnly, setMineOnly] = useState(majors.size > 0 && profile.studyGoal !== 'mba');
  const [level, setLevel] = useState<'all' | 'master' | 'mba' | 'phd'>(profile.studyGoal === 'mba' ? 'mba' : profile.studyGoal === 'phd' ? 'phd' : 'all');
  const programs = useMemo(
    () =>
      GRADUATE_PROGRAMS.filter((g) => level === 'all' || (level === 'mba' ? g.degree === 'MBA' : level === 'phd' ? g.degree === 'PhD' || g.type === 'research' : g.degree !== 'MBA' && g.degree !== 'PhD'))
        .filter((g) => type === 'all' || g.type === type)
        .filter((g) => region === 'all' || g.region === region)
        .filter((g) => !fundedOnly || g.funding.full || g.tuitionUSD === 0)
        .filter((g) => !noGre || g.requirements.gre !== 'required')
        .filter((g) => !mineOnly || !majors.size || g.majors.some((m) => majors.has(m)))
        .sort((a, b) => Number(b.funding.full) - Number(a.funding.full) || (a.tuitionUSD ?? 99999) - (b.tuitionUSD ?? 99999)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level, type, region, fundedOnly, noGre, mineOnly, profile.targetMajors],
  );

  // Scholarships
  const [experience, setExperience] = useState<number>(Number(profile.workExperienceYears) || 0);
  const [acceptObligations, setAcceptObligations] = useState(true);
  const [degree, setDegree] = useState<'master' | 'phd'>(profile.studyGoal === 'phd' ? 'phd' : 'master');
  const scholarships = useMemo(
    () => GRADUATE_SCHOLARSHIPS.filter((s) => s.degree.includes(degree)).filter((s) => acceptObligations || s.obligationType === 'none' || s.obligationType === 'assistantship'),
    [degree, acceptObligations],
  );

  // TA / RA funding
  const [fund, setFund] = useState({ tuition: 20000, waiverPct: 100, stipend: 2000, months: 12, living: 1500 });
  const balance = fundingBalance(fund);

  // Credits
  const [gpaValue, setGpaValue] = useState<string>('85');
  const [scale, setScale] = useState<GradeScale>('kz100');
  const gpa4 = toGpa4(gpaValue, scale);
  const [rows, setRows] = useState<PrereqRow[]>([
    { id: 'r1', area: 'Математика', requiredEcts: 30, credits: 20, system: 'kz_new' },
    { id: 'r2', area: 'Программирование', requiredEcts: 40, credits: 45, system: 'kz_new' },
  ]);
  const coverage = prerequisiteCoverage(rows);

  // PhD search
  const [keywords, setKeywords] = useState(profile.careerGoal || '');

  const money = (n: number) => `$${n.toLocaleString('en-US')}`;
  const tabs: GraduateTab[] = ['programs', 'scholarships', 'outreach', 'funding', 'documents', 'credits', 'phd'];

  return (
    <div className="space-y-5 py-2 sm:py-4">
      <SectionHeader kicker={t('nav.section.graduate')} title={t('grad.title')} subtitle={t('grad.subtitle')} />
      <SectionTabs<GraduateTab> value={tab} onChange={setTab} items={tabs.map((id) => ({ id, label: t(`grad.tab.${id}`) }))} />

      {tab === 'programs' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="ar-card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 mr-1">{t('grad.level')}</span>
              {(['all', 'master', 'mba', 'phd'] as const).map((x) => (
                <button key={x} type="button" aria-pressed={level === x} onClick={() => setLevel(x)} className="ar-chip">
                  {t(`grad.level.${x}`)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 mr-1">{t('grad.type')}</span>
              {(['all', 'course', 'research'] as const).map((x) => (
                <button key={x} type="button" aria-pressed={type === x} onClick={() => setType(x)} className="ar-chip">
                  {t(`grad.type.${x}`)}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('grad.type.hint')}</p>
            <div className="flex flex-wrap items-center gap-2">
              <select className="ar-input min-h-10 py-2 w-auto" value={region} onChange={(e) => setRegion(e.target.value as TargetRegion | 'all')} aria-label={t('olympiads.allRegions')}>
                <option value="all">{t('olympiads.allRegions')}</option>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {t(`region.${r}`)}
                  </option>
                ))}
              </select>
              {[
                [fundedOnly, setFundedOnly, 'grad.fundedOnly'],
                [noGre, setNoGre, 'grad.noGre'],
                [mineOnly, setMineOnly, 'grad.mineOnly'],
              ].map(([value, set, key]) => (
                <label key={key as string} className="inline-flex items-center gap-2 min-h-10 px-1 text-sm text-slate-700 dark:text-zinc-300 cursor-pointer">
                  <input type="checkbox" checked={value as boolean} onChange={(e) => (set as (v: boolean) => void)(e.target.checked)} className="w-4 h-4 accent-blue-600" /> {t(key as string)}
                </label>
              ))}
            </div>
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {t('olympiads.found')}: <strong className="font-semibold tabular-nums text-slate-900 dark:text-white">{programs.length}</strong>
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {programs.map((g) => {
              const uni = g.universityId ? UNIVERSITY_BY_ID.get(g.universityId) : undefined;
              return (
                <article key={g.id} className="ar-card p-4 sm:p-5 flex flex-col min-w-0">
                  <div className="flex items-start gap-3">
                    {uni ? <UniversityCrest uni={uni} size={40} rounded="rounded-xl" /> : <span className="ar-icon-tile !w-10 !h-10"><BookOpenCheck className="w-5 h-5" /></span>}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap gap-1.5 mb-1">
                        <span className={`ar-badge ${g.type === 'research' ? 'ar-badge-amber' : 'ar-badge-blue'}`}>
                          {g.type === 'research' ? <FlaskConical className="w-3 h-3" /> : <BookOpenCheck className="w-3 h-3" />} {t(`grad.type.${g.type}`)}
                        </span>
                        <span className="ar-badge">{g.degree}</span>
                        {g.funding.full && <span className="ar-badge ar-badge-green">{t('grad.funded')}</span>}
                      </div>
                      <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">{tx(g.name)}</h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                        {uni ? `${uniShort(uni)} · ` : ''}
                        {tx(g.country)} · {t('grad.years', { n: g.years })}
                      </p>
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs">
                    {[
                      [t('grad.tuition'), g.tuitionUSD === null ? t('grad.ask') : g.tuitionUSD === 0 ? t('grad.free') : `≈ ${money(g.tuitionUSD)}`],
                      ['IELTS', String(g.requirements.ielts)],
                      ['GRE', t(`grad.gre.${g.requirements.gre}`)],
                      [t('grad.experience'), g.requirements.workYears ? t('grad.yearsPlus', { n: g.requirements.workYears }) : '—'],
                    ].map(([label, value]) => (
                      <div key={label} className="min-w-0 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800/50">
                        <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{label}</dt>
                        <dd className="text-slate-800 dark:text-zinc-200 mt-0.5 font-medium">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-sm text-slate-600 dark:text-zinc-400 mt-2.5 leading-relaxed">{tx(g.funding.note)}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5">
                    {t('prog.deadline')}: {tx(g.deadline)}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-auto pt-3">
                    <a href={g.url} target="_blank" rel="noreferrer" className="ar-btn ar-btn-primary ar-btn-sm">
                      <ExternalLink className="w-4 h-4" /> {t('olympiads.site')}
                    </a>
                    {g.type === 'research' && (
                      <button type="button" onClick={() => setTab('outreach')} className="ar-btn ar-btn-secondary ar-btn-sm">
                        {t('grad.writeProfessor')}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{t('grad.disclaimer')}</p>
        </div>
      )}

      {tab === 'scholarships' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="ar-card p-3.5 sm:p-4 flex flex-wrap items-center gap-3">
            <div className="flex gap-1.5">
              {(['master', 'phd'] as const).map((d) => (
                <button key={d} type="button" aria-pressed={degree === d} onClick={() => setDegree(d)} className="ar-chip">
                  {t(`grad.degree.${d}`)}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-zinc-300">
              {t('grad.myExperience')}
              <input
                type="number"
                min={0}
                max={40}
                value={experience}
                onChange={(e) => setExperience(Math.max(0, Number(e.target.value) || 0))}
                onBlur={() => experience !== (profile.workExperienceYears || 0) && onSaveProfile({ workExperienceYears: experience })}
                className="ar-input min-h-9 py-1 w-20"
              />
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={acceptObligations} onChange={(e) => setAcceptObligations(e.target.checked)} className="w-4 h-4 accent-blue-600" /> {t('grad.acceptObligations')}
            </label>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {scholarships.map((s) => {
              const ok = experience >= s.workYears;
              const fav = favorites.includes(s.id);
              return (
                <article key={s.id} className="ar-card p-4 sm:p-5 flex flex-col min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap gap-1.5 mb-1">
                        <span className={`ar-badge ${s.coverageLevel === 'full' ? 'ar-badge-green' : 'ar-badge-blue'}`}>{t(`grad.coverage.${s.coverageLevel}`)}</span>
                        <span className={`ar-badge ${ok ? 'ar-badge-green' : 'ar-badge-amber'}`}>
                          {ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />} {s.workYears ? t('grad.needYears', { n: s.workYears }) : t('grad.noExperience')}
                        </span>
                      </div>
                      <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">{tx(s.name)}</h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{tx(s.country)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => planner.toggleProgram(s.id)}
                      aria-pressed={fav}
                      aria-label={fav ? t('prog.unfollow') : t('prog.follow')}
                      title={fav ? t('prog.unfollow') : t('prog.follow')}
                      className={`ar-btn ar-btn-icon w-9 h-9 -mt-1 -mr-1 ${fav ? 'text-amber-500 bg-amber-50 dark:text-amber-400 dark:bg-amber-500/10' : 'text-slate-400 hover:text-amber-500'}`}
                    >
                      <Star className="w-4 h-4" fill={fav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-zinc-300 mt-2.5 leading-relaxed">{tx(s.coverage)}</p>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-2 leading-relaxed">
                    <span className="font-semibold text-slate-800 dark:text-zinc-200">{t('grad.eligibility')}:</span> {tx(s.eligibility)}
                  </p>
                  {s.obligation && (
                    <p className="mt-2 text-xs rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
                      <span className="font-semibold">{t('grad.obligation')}:</span> {tx(s.obligation)}
                    </p>
                  )}
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2">
                    {t('prog.deadline')}: {tx(s.deadline)}
                  </p>
                  <p className="text-xs text-blue-900 dark:text-blue-100 mt-2 px-2.5 py-2 rounded-lg bg-blue-50/60 border border-blue-100 dark:bg-blue-500/10 dark:border-blue-500/20">{tx(s.tips)}</p>
                  <div className="mt-auto pt-3">
                    <a href={s.url} target="_blank" rel="noreferrer" className="ar-btn ar-btn-primary ar-btn-sm">
                      <ExternalLink className="w-4 h-4" /> {t('olympiads.site')}
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'outreach' && (
        <div className="space-y-4 animate-fadeIn">
          <OutreachTracker contacts={planner.planner.outreach || []} onSave={planner.saveOutreach} onRemove={planner.removeOutreach} field={profile.careerGoal || ''} />
          <section className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('grad.outreach.letter')}</h3>
            <WritingStudio kinds={['cold_email']} profile={profile} planner={planner} />
          </section>
        </div>
      )}

      {tab === 'funding' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4 items-start animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-4">
            <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{t('grad.funding.text')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  ['tuition', 0, 100000, 500],
                  ['waiverPct', 0, 100, 5],
                  ['stipend', 0, 6000, 50],
                  ['months', 0, 12, 1],
                  ['living', 0, 5000, 50],
                ] as const
              ).map(([key, min, max, step]) => (
                <label key={key} className="block">
                  <span className="ar-label">{t(`grad.funding.${key}`)}</span>
                  <input type="number" min={min} max={max} step={step} className="ar-input" value={fund[key]} onChange={(e) => setFund((f) => ({ ...f, [key]: Number(e.target.value) || 0 }))} />
                </label>
              ))}
            </div>
            <ul className="text-xs text-slate-500 dark:text-zinc-400 space-y-1 list-disc pl-4">
              <li>{t('grad.funding.ta')}</li>
              <li>{t('grad.funding.ra')}</li>
              <li>{t('grad.funding.tip')}</li>
            </ul>
          </section>
          <aside className="ar-card p-5 sm:p-6 space-y-3 lg:sticky lg:top-24">
            <p className="ar-kicker">{t('grad.funding.result')}</p>
            <p className={`font-display text-3xl font-bold tabular-nums ${balance.balance >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
              {balance.balance >= 0 ? '+' : '−'}
              {money(Math.abs(balance.balance))}
            </p>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-[var(--line)]">
                {[
                  [t('grad.funding.income'), money(balance.income)],
                  [t('grad.funding.tuitionPaid'), money(balance.tuitionPaid)],
                  [t('grad.funding.livingYear'), money(balance.living)],
                ].map(([l, v]) => (
                  <tr key={l}>
                    <td className="py-1.5 text-slate-600 dark:text-zinc-400">{l}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-sm text-slate-600 dark:text-zinc-400">{t('grad.funding.coverage', { n: balance.coverage })}</p>
          </aside>
        </div>
      )}

      {tab === 'documents' && (
        <div className="animate-fadeIn">
          <WritingStudio kinds={profile.studyGoal === 'phd' ? ['research_proposal', 'sop', 'academic_cv'] : ['sop', 'academic_cv', 'research_proposal']} profile={profile} planner={planner} />
        </div>
      )}

      {tab === 'credits' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('grad.credits.gpaTitle')}</h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="ar-label">{t('grad.credits.grade')}</span>
                <input className="ar-input" value={gpaValue} onChange={(e) => setGpaValue(e.target.value)} inputMode="decimal" />
              </label>
              <label className="block">
                <span className="ar-label">{t('grad.credits.scale')}</span>
                <select className="ar-input" value={scale} onChange={(e) => setScale(e.target.value as GradeScale)}>
                  {GRADE_SCALES.map((s) => (
                    <option key={s} value={s}>
                      {t(`grade.scale.${s}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="font-display text-3xl font-bold tabular-nums text-slate-950 dark:text-white">{gpa4 === null ? '—' : `${gpa4.toFixed(2)} / 4.0`}</p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('grad.credits.gpaNote')}</p>
          </section>
          <section className="ar-card p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('grad.credits.prereqTitle')}</h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('grad.credits.prereqText')}</p>
            {coverage.rows.map((r) => (
              <div key={r.id} className={`rounded-xl border p-2.5 grid grid-cols-[1fr_70px_70px_auto] gap-2 items-end ${r.ok ? 'border-[var(--line)]' : 'border-amber-300 bg-amber-50/50 dark:border-amber-500/40 dark:bg-amber-500/5'}`}>
                <label className="block min-w-0">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{t('grad.credits.area')}</span>
                  <input className="ar-input min-h-9 py-1.5" value={r.area} onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, area: e.target.value } : x)))} />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{t('grad.credits.need')}</span>
                  <input type="number" min={0} className="ar-input min-h-9 py-1.5" value={r.requiredEcts} onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, requiredEcts: Number(e.target.value) || 0 } : x)))} />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{t('grad.credits.have')}</span>
                  <input type="number" min={0} className="ar-input min-h-9 py-1.5" value={r.credits} onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, credits: Number(e.target.value) || 0 } : x)))} />
                </label>
                <div className="flex items-center gap-1">
                  <select className="ar-input min-h-9 py-1 w-auto text-xs" value={r.system} onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, system: e.target.value as CreditSystem } : x)))} aria-label={t('la.system')}>
                    {(Object.keys(CREDIT_SYSTEMS) as CreditSystem[]).map((s) => (
                      <option key={s} value={s}>
                        {t(`credits.${s}`)}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))} className="ar-btn ar-btn-icon w-8 h-8" aria-label={t('common.delete')}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className={`col-span-4 text-xs ${r.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-200'}`}>
                  {r.ok ? t('grad.credits.ok', { have: r.have }) : t('grad.credits.missing', { have: r.have, n: r.missing })}
                </p>
              </div>
            ))}
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setRows((rs) => [...rs, { id: `r${Date.now()}`, area: '', requiredEcts: 10, credits: 0, system: 'kz_new' }])} className="ar-btn ar-btn-secondary ar-btn-sm">
                <Plus className="w-4 h-4" /> {t('la.add')}
              </button>
              <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{t('grad.credits.coverage', { n: coverage.percent })}</span>
            </div>
          </section>
        </div>
      )}

      {tab === 'phd' && (
        <div className="space-y-4 animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('grad.phd.search')}</h3>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder={t('grad.outreach.keywords')} aria-label={t('grad.outreach.keywords')} className="ar-input pl-9" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {PHD_PORTALS.map((p) => (
                <a key={p.id} href={p.search.replace('{q}', encodeURIComponent(keywords.trim() || 'machine learning'))} target="_blank" rel="noreferrer" className="ar-card ar-card-interactive p-3.5 flex items-start justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">{p.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{tx(p.region)}</span>
                  </span>
                  <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          </section>
          <section className="ar-card p-5 sm:p-6">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('grad.phd.portfolio')}</h3>
            <ul className="mt-3 space-y-1.5">
              {ACADEMIC_PORTFOLIO.map((item) => (
                <li key={item} className="text-sm text-slate-700 dark:text-zinc-300 flex items-start gap-2 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-300 shrink-0 mt-0.5" /> {tx(item)}
                </li>
              ))}
            </ul>
          </section>
          <section className="ar-card overflow-x-auto">
            <h3 className="px-5 pt-5 text-base font-semibold text-slate-900 dark:text-white">{t('grad.phd.psw')}</h3>
            <table className="w-full text-sm min-w-[600px] mt-2">
              <tbody className="divide-y divide-[var(--line)]">
                {POST_STUDY_WORK.map((v) => (
                  <tr key={v.country} className="align-top">
                    <td className="px-5 py-2.5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{tx(v.country)}</td>
                    <td className="px-3 py-2.5">
                      <a href={v.url} target="_blank" rel="noreferrer" className="ar-link">
                        {v.name} <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                    <td className="px-5 py-2.5 text-slate-700 dark:text-zinc-300 leading-relaxed">{tx(v.duration)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
};
