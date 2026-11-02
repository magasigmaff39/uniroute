import React, { useMemo, useState } from 'react';
import { CalendarPlus, ExternalLink, Plane, Save, ShieldCheck, Briefcase, Repeat, Clock } from 'lucide-react';
import type { ApplicantProfile, EnglishLevel, LanguagePlan } from '../../types';
import type { Planner } from '../../hooks/usePlanner';
import type { TasksStore } from '../../hooks/useTasks';
import type { TripGoal } from '../../../shared/data/programs';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { SectionHeader, SectionTabs } from '../cabinet/ui';
import { describeApiError } from '../planner/ui';
import { PlacementTest } from './PlacementTest';
import { ProgramCard } from '../programs/ProgramCard';
import { CEFR_LEVELS, DESTINATIONS, DESTINATION_BY_ID, EXAM_BY_ID, LANGUAGE_EXAMS, LANGUAGE_RESOURCES, STUDY_LANGUAGES, VISA_RULES } from '../../../shared/data/languages.js';
import type { HousingType } from '../../../shared/data/languages';
import { TRIP_GOALS } from '../../../shared/data/programs.js';
import { packageBudget, studyPlan } from '../../../shared/logic/language.js';
import { recommendPrograms } from '../../../shared/logic/programs.js';

export type LanguagesTab = 'test' | 'plan' | 'schools' | 'budget' | 'visa' | 'exams';

interface LanguagesSectionProps {
  profile: ApplicantProfile;
  planner: Planner;
  tasks: TasksStore;
  initialTab?: LanguagesTab;
  onSaveProfile: (patch: Partial<ApplicantProfile>) => void;
}

const INTENSITIES = [6, 10, 20, 30];
const HOUSING: HousingType[] = ['homestay', 'residence', 'apartment'];
const DEFAULT_RATE = 520;

const addWeeks = (weeks: number) => {
  const d = new Date();
  d.setDate(d.getDate() + weeks * 7);
  return d.toISOString().slice(0, 10);
};

/** «Изучение языков»: placement test → study time → schools → all-inclusive budget → visa → exams. */
export const LanguagesSection: React.FC<LanguagesSectionProps> = ({ profile, planner, tasks, initialTab, onSaveProfile }) => {
  const { t, tx } = useI18n();
  const { notify } = useToast();
  const saved = planner.planner.languagePlan;
  const [tab, setTab] = useState<LanguagesTab>(initialTab || (saved?.level || profile.englishLevel ? 'plan' : 'test'));

  // Study-time calculator
  const [language, setLanguage] = useState(saved?.language || 'en');
  const [level, setLevel] = useState<string>(saved?.level || profile.englishLevel || 'B1');
  const langInfo = STUDY_LANGUAGES.find((l) => l.id === language) || STUDY_LANGUAGES[0];
  const [examId, setExamId] = useState(saved?.exam && langInfo.exams.includes(saved.exam) ? saved.exam : langInfo.exams[0]);
  const exam = EXAM_BY_ID.get(examId) || EXAM_BY_ID.get(langInfo.exams[0])!;
  const targetOptions: (number | string)[] = exam.scale === 'band' ? exam.targets || [] : Object.keys(exam.levels || {});
  const [target, setTarget] = useState<number | string>(saved?.target ?? (exam.scale === 'band' ? (exam.targets || [])[3] : Object.keys(exam.levels || {})[2]));
  const [hours, setHours] = useState<number>(saved?.hoursPerWeek || 20);
  const safeTarget = targetOptions.includes(target) ? target : targetOptions[Math.min(3, targetOptions.length - 1)];
  // A handful of arithmetic operations — recomputed on every render.
  const plan = studyPlan({ language, fromLevel: level, exam: exam.id, target: safeTarget, hoursPerWeek: hours });

  // Schools
  const [trip, setTrip] = useState<TripGoal | 'all'>('all');
  const [schoolLang, setSchoolLang] = useState<string>('all');
  const [maxWeeks, setMaxWeeks] = useState<number>(52);
  const picks = useMemo(() => {
    const types = trip === 'all' ? [...TRIP_GOALS.short, ...TRIP_GOALS.exam, ...TRIP_GOALS.long, ...TRIP_GOALS.foundation] : TRIP_GOALS[trip];
    return recommendPrograms({ ...profile, languagePlan: saved }, { goal: profile.studyGoal || 'language', limit: 0, types })
      .filter((x) => schoolLang === 'all' || x.program.language === schoolLang)
      .filter((x) => x.program.weeks[0] <= maxWeeks);
  }, [profile, saved, trip, schoolLang, maxWeeks]);

  // Budget
  const [dest, setDest] = useState<string>(DESTINATIONS.find((d) => d.languages.includes(language))?.id || 'mt');
  const [weeks, setWeeks] = useState<number>(Math.min(52, Math.max(2, plan.weeks || 12)));
  const [intensity, setIntensity] = useState<20 | 30>(20);
  const [housing, setHousing] = useState<HousingType>('homestay');
  const [withFlight, setWithFlight] = useState(true);
  const [rate, setRate] = useState<number>(DEFAULT_RATE);
  const budget = useMemo(() => packageBudget({ destinationId: dest, weeks, intensity, housing, withFlight }), [dest, weeks, intensity, housing, withFlight]);

  // Visa: follows the country priced in the budget until the applicant picks another one.
  const [visaCountry, setVisaCountry] = useState<string>(dest);
  const pickDest = (id: string) => {
    setDest(id);
    setVisaCountry(id);
  };
  const visa = VISA_RULES.find((v) => v.country === visaCountry);

  const savePlan = () => {
    const next: LanguagePlan = { language, level, exam: exam.id, target: typeof safeTarget === 'number' ? safeTarget : undefined, hoursPerWeek: hours, testedAt: saved?.testedAt, testScore: saved?.testScore };
    planner.setLanguagePlan(next);
    if (language === 'en' && CEFR_LEVELS.includes(level as EnglishLevel)) onSaveProfile({ englishLevel: level as EnglishLevel });
    else notify(t('lang.plan.saved'), 'success');
  };

  const addTask = async () => {
    try {
      await tasks.create({
        title: t('lang.plan.taskTitle', { exam: exam.name, target: String(safeTarget) }),
        description: t('lang.plan.taskText', { hours: plan.hours, weeks: plan.weeks, perWeek: hours }),
        category: language === 'en' ? 'ielts' : 'other',
        dueDate: addWeeks(plan.weeks || 4),
        source: 'languages',
      });
      notify(t('olympiads.taskAdded'), 'success');
    } catch (err) {
      notify(describeApiError(t, err), 'error');
    }
  };

  const money = (usd: number) => `$${usd.toLocaleString('en-US')}`;
  const tenge = (usd: number) => `${Math.round(usd * (rate || DEFAULT_RATE)).toLocaleString('ru-RU')} ₸`;

  return (
    <div className="space-y-5 py-2 sm:py-4">
      <SectionHeader kicker={t('nav.section.languages')} title={t('lang.title')} subtitle={t('lang.subtitle')} />
      <SectionTabs<LanguagesTab>
        value={tab}
        onChange={setTab}
        items={(['test', 'plan', 'schools', 'budget', 'visa', 'exams'] as LanguagesTab[]).map((id) => ({ id, label: t(`lang.tab.${id}`) }))}
      />

      {tab === 'test' && (
        <PlacementTest
          savedLevel={saved?.testedAt ? saved.level : undefined}
          onResult={(lvl, right) => {
            const level = lvl === 'A0' ? 'A1' : lvl;
            planner.setLanguagePlan({ ...(saved || { language: 'en', level }), language: 'en', level, testedAt: new Date().toISOString(), testScore: right });
            onSaveProfile({ englishLevel: level as EnglishLevel });
            setLanguage('en');
            setLevel(level);
          }}
          onPlan={(lvl) => {
            setLevel(lvl);
            setTab('plan');
          }}
        />
      )}

      {tab === 'plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4 items-start animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-5">
            <div>
              <p className="ar-label">{t('lang.plan.language')}</p>
              <div className="flex flex-wrap gap-1.5">
                {STUDY_LANGUAGES.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={language === l.id}
                    onClick={() => {
                      setLanguage(l.id);
                      const first = EXAM_BY_ID.get(l.exams[0]);
                      setExamId(l.exams[0]);
                      setTarget(first?.scale === 'band' ? (first.targets || [])[3] : Object.keys(first?.levels || {})[1]);
                    }}
                    className="ar-chip"
                  >
                    {tx(l.label)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="ar-label">{t('lang.plan.level')}</p>
              <div className="flex flex-wrap gap-1.5">
                {['A0', ...CEFR_LEVELS].map((l) => (
                  <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)} className="ar-chip min-w-12 justify-center">
                    {l === 'A0' ? t('lang.plan.zero') : l}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="ar-label">{t('lang.plan.exam')}</span>
                <select
                  className="ar-input"
                  value={exam.id}
                  onChange={(e) => {
                    const next = EXAM_BY_ID.get(e.target.value);
                    setExamId(e.target.value);
                    if (next) setTarget(next.scale === 'band' ? (next.targets || [])[3] : Object.keys(next.levels || {})[1]);
                  }}
                >
                  {langInfo.exams.map((id) => (
                    <option key={id} value={id}>
                      {EXAM_BY_ID.get(id)?.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="ar-label">{t('lang.plan.target')}</span>
                <select className="ar-input" value={String(safeTarget)} onChange={(e) => setTarget(exam.scale === 'band' ? Number(e.target.value) : e.target.value)}>
                  {targetOptions.map((o) => (
                    <option key={String(o)} value={String(o)}>
                      {String(o)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div>
              <p className="ar-label">{t('lang.plan.intensity')}</p>
              <div className="flex flex-wrap gap-1.5">
                {INTENSITIES.map((h) => (
                  <button key={h} type="button" aria-pressed={hours === h} onClick={() => setHours(h)} className="ar-chip">
                    {t(`lang.plan.int.${h}`)}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{tx(exam.typical)}</p>
          </section>

          <aside className="ar-card p-5 sm:p-6 space-y-4 lg:sticky lg:top-24">
            {plan.reached ? (
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{t('lang.plan.reached', { level: plan.targetLevel })}</p>
            ) : (
              <>
                <div>
                  <p className="ar-kicker">{t('lang.plan.result')}</p>
                  <p className="font-display text-3xl font-bold text-slate-950 dark:text-white tabular-nums mt-1">{t('lang.plan.weeks', { n: plan.weeks })}</p>
                  <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('lang.plan.summary', { from: plan.fromLevel, to: plan.targetLevel, hours: plan.hours, perWeek: hours, months: plan.months })}</p>
                </div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-[var(--line)]">
                    {[10, 20, 30].map((h) => (
                      <tr key={h}>
                        <td className="py-1.5 text-slate-600 dark:text-zinc-400">{t(`lang.plan.int.${h}`)}</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">{t('lang.plan.weeks', { n: Math.ceil(plan.hours / h) })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {plan.factor !== 1 && <p className="text-xs text-slate-500 dark:text-zinc-400">{t('lang.plan.factor', { factor: plan.factor })}</p>}
              </>
            )}
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('lang.plan.note')}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={savePlan} className="ar-btn ar-btn-primary ar-btn-sm">
                <Save className="w-4 h-4" /> {t('lang.plan.save')}
              </button>
              {!plan.reached && (
                <button type="button" onClick={addTask} className="ar-btn ar-btn-secondary ar-btn-sm">
                  <CalendarPlus className="w-4 h-4" /> {t('olympiads.addTask')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setWeeks(Math.min(52, Math.max(2, plan.weeks || 4)));
                  setIntensity(hours >= 30 ? 30 : 20);
                  pickDest(DESTINATIONS.find((d) => d.languages.includes(language))?.id || dest);
                  setTab('budget');
                }}
                className="ar-btn ar-btn-quiet ar-btn-sm"
              >
                <Plane className="w-4 h-4" /> {t('lang.plan.toBudget')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {tab === 'schools' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="ar-card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 mr-1">{t('lang.schools.trip')}</span>
              {(['all', 'short', 'exam', 'long', 'foundation'] as const).map((g) => (
                <button key={g} type="button" aria-pressed={trip === g} onClick={() => setTrip(g)} className="ar-chip">
                  {t(`lang.trip.${g}`)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select className="ar-input min-h-10 py-2 w-auto" value={schoolLang} onChange={(e) => setSchoolLang(e.target.value)} aria-label={t('lang.plan.language')}>
                <option value="all">{t('lang.schools.allLanguages')}</option>
                {STUDY_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {tx(l.label)}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-zinc-300">
                <Clock className="w-4 h-4" /> {t('lang.schools.maxWeeks', { n: maxWeeks })}
                <input type="range" min={2} max={52} value={maxWeeks} onChange={(e) => setMaxWeeks(Number(e.target.value))} className="accent-blue-600" />
              </label>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">{t(`lang.trip.${trip}.hint`)}</p>
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {t('olympiads.found')}: <strong className="font-semibold tabular-nums text-slate-900 dark:text-white">{picks.length}</strong>
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {picks.map(({ program, fit, reasons, deadline }) => (
              <ProgramCard
                key={program.id}
                program={program}
                fit={fit}
                reasons={reasons}
                deadline={deadline}
                favorite={(planner.planner.favoriteProgramIds || []).includes(program.id)}
                onToggleFavorite={planner.toggleProgram}
                action={
                  program.countries[0] && DESTINATION_BY_ID.get(program.countries[0])
                    ? {
                        label: t('lang.schools.budget'),
                        onClick: () => {
                          pickDest(program.countries[0]);
                          setWeeks(Math.max(2, Math.min(52, program.weeks[0] * 2)));
                          setTab('budget');
                        },
                      }
                    : undefined
                }
              />
            ))}
          </div>
        </div>
      )}

      {tab === 'budget' && budget && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4 items-start animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-5">
            <label className="block">
              <span className="ar-label">{t('lang.budget.country')}</span>
              <select className="ar-input" value={dest} onChange={(e) => pickDest(e.target.value)}>
                {DESTINATIONS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.flag} {tx(d.label)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="ar-label">{t('lang.budget.weeks', { n: weeks })}</span>
              <input type="range" min={1} max={52} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} className="w-full accent-blue-600" />
            </label>
            <div>
              <p className="ar-label">{t('lang.plan.intensity')}</p>
              <div className="flex flex-wrap gap-1.5">
                {([20, 30] as const).map((h) => (
                  <button key={h} type="button" aria-pressed={intensity === h} onClick={() => setIntensity(h)} disabled={h === 30 && !budget.destination.course30} className="ar-chip">
                    {t(`lang.budget.int.${h}`)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="ar-label">{t('lang.budget.housing')}</p>
              <div className="flex flex-wrap gap-1.5">
                {HOUSING.map((h) => (
                  <button key={h} type="button" aria-pressed={budget.housing === h} onClick={() => setHousing(h)} disabled={!budget.destination[h]} className="ar-chip">
                    {t(`lang.housing.${h}`)}
                  </button>
                ))}
              </div>
              {budget.housingFallback && <p className="ar-hint">{t('lang.budget.fallback', { type: t(`lang.housing.${budget.housing}`) })}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={withFlight} onChange={(e) => setWithFlight(e.target.checked)} className="w-4 h-4 accent-blue-600" /> {t('lang.budget.flight')}
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-zinc-300">
                {t('lang.budget.rate')}
                <input type="number" min={100} max={2000} value={rate} onChange={(e) => setRate(Number(e.target.value) || DEFAULT_RATE)} className="ar-input min-h-9 py-1 w-24" />
              </label>
            </div>
          </section>
          <aside className="ar-card p-5 sm:p-6 space-y-4 lg:sticky lg:top-24">
            <div>
              <p className="ar-kicker">
                {budget.destination.flag} {tx(budget.destination.label)} · {t('lang.budget.weeks', { n: budget.weeks })}
              </p>
              <p className="font-display text-3xl font-bold text-slate-950 dark:text-white tabular-nums mt-1">{money(budget.total)}</p>
              <p className="text-sm text-slate-500 dark:text-zinc-400 tabular-nums">≈ {tenge(budget.total)}</p>
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-[var(--line)]">
                {(Object.entries(budget.lines) as [keyof typeof budget.lines, number][])
                  .filter(([, v]) => v > 0)
                  .map(([k, v]) => (
                    <tr key={k}>
                      <td className="py-1.5 text-slate-600 dark:text-zinc-400">{t(`lang.budget.line.${k}`)}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900 dark:text-white">{money(v)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <p className="text-xs text-slate-500 dark:text-zinc-400">{t('lang.budget.perWeek', { n: money(budget.perWeek) })}</p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('lang.budget.note')}</p>
            <button
              type="button"
              onClick={() => {
                setVisaCountry(dest);
                setTab('visa');
              }}
              className="ar-btn ar-btn-secondary ar-btn-sm"
            >
              <ShieldCheck className="w-4 h-4" /> {t('lang.budget.toVisa')}
            </button>
          </aside>
        </div>
      )}

      {tab === 'visa' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="flex flex-wrap gap-1.5">
            {VISA_RULES.map((v) => {
              const d = DESTINATION_BY_ID.get(v.country);
              return (
                <button key={v.country} type="button" aria-pressed={visaCountry === v.country} onClick={() => setVisaCountry(v.country)} className="ar-chip">
                  {d?.flag} {tx(d?.label || v.country)}
                </button>
              );
            })}
          </div>
          {visa && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                ['short', Plane, visa.short],
                ['long', ShieldCheck, visa.long],
                ['work', Briefcase, visa.work],
                ['switch', Repeat, visa.switch],
              ].map(([key, Icon, text]) => {
                const I = Icon as React.FC<{ className?: string }>;
                return (
                  <section key={key as string} className="ar-card p-4 sm:p-5">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="ar-icon-tile !w-8 !h-8">
                        <I className="w-4 h-4" />
                      </span>
                      {t(`lang.visa.${key as string}`)}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-zinc-400 mt-2.5 leading-relaxed">{tx(text as string)}</p>
                  </section>
                );
              })}
            </div>
          )}
          {visa && (
            <p className="ar-notice">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="min-w-0">
                {t('lang.visa.verify')}{' '}
                <a href={visa.url} target="_blank" rel="noreferrer" className="ar-link">
                  {visa.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]} <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </span>
            </p>
          )}
        </div>
      )}

      {tab === 'exams' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="ar-card overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-zinc-400 border-b border-[var(--line)]">
                  <th className="px-4 py-3 font-semibold">{t('lang.exams.exam')}</th>
                  <th className="px-4 py-3 font-semibold">{t('lang.exams.language')}</th>
                  <th className="px-4 py-3 font-semibold">{t('lang.exams.typical')}</th>
                  <th className="px-4 py-3 font-semibold">{t('lang.exams.validity')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {LANGUAGE_EXAMS.map((e) => (
                  <tr key={e.id} className="align-top">
                    <td className="px-4 py-3">
                      <a href={e.url} target="_blank" rel="noreferrer" className="ar-link">
                        {e.name} <ExternalLink className="w-3 h-3" />
                      </a>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-zinc-400">{tx(STUDY_LANGUAGES.find((l) => l.id === e.language)?.label || e.language)}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-zinc-300 leading-relaxed">{tx(e.typical)}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-zinc-400 whitespace-nowrap">{tx(e.validity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <section className="ar-card p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('lang.exams.resources')}</h3>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {STUDY_LANGUAGES.filter((l) => LANGUAGE_RESOURCES[l.id]?.length).map((l) => (
                <div key={l.id}>
                  <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400">{tx(l.label)}</p>
                  <ul className="mt-1 space-y-1">
                    {LANGUAGE_RESOURCES[l.id].map((r) => (
                      <li key={r.url}>
                        <a href={r.url} target="_blank" rel="noreferrer" className="ar-link text-sm font-medium">
                          {tx(r.title)} <ExternalLink className="w-3 h-3" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
