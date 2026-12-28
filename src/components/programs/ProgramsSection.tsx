import React, { useMemo, useState } from 'react';
import { Search, Star, ShieldCheck } from 'lucide-react';
import type { ApplicantProfile, RouteStageId, StudyGoal } from '../../types';
import type { Planner } from '../../hooks/usePlanner';
import type { ProgramFunding, ProgramType } from '../../../shared/data/programs';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { SectionHeader, SectionTabs } from '../cabinet/ui';
import { ProgramCard } from './ProgramCard';
import { LearningAgreement } from './LearningAgreement';
import { CourseLibrary } from './library/CourseLibrary';
import { GUARDIANSHIP_GUIDE, HIGH_SCHOOL_PROGRAMMES, PROGRAM_DATABASE, PROGRAM_TYPES } from '../../../shared/data/programs.js';
import { COUNTRY_REGION, goalOf, recommendPrograms } from '../../../shared/logic/programs.js';

export type ProgramsTab = 'library' | 'forYou' | 'catalog' | 'favorites' | 'exchange' | 'school';

interface ProgramsSectionProps {
  profile: ApplicantProfile;
  planner: Planner;
  initialTab?: ProgramsTab;
}

const FUNDINGS: ProgramFunding[] = ['full', 'stipend', 'free', 'partial', 'paid'];
const REGIONS = ['kazakhstan', 'europe', 'usa_canada', 'asia'] as const;

/**
 * «Курсы и программы»: UniRoute's own courses as a bookcase («Курсы», the first tab), then summer schools, exchanges,
 * internships, volunteering, Foundation, online courses and vocational routes.
 */
export const ProgramsSection: React.FC<ProgramsSectionProps> = ({ profile, planner, initialTab }) => {
  const { t, tx } = useI18n();
  const goal: StudyGoal = goalOf(profile);
  const [tab, setTab] = useState<ProgramsTab>(initialTab || 'library');
  const [q, setQ] = useState('');
  const [type, setType] = useState<ProgramType | ''>('');
  const [funding, setFunding] = useState<ProgramFunding | 'funded' | ''>('');
  const [region, setRegion] = useState<string>('');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const favorites = planner.planner.favoriteProgramIds || [];
  const { notify } = useToast();
  // A book's preparation plan becomes the applicant's own steps of «Мой путь» — editable there like any other step.
  const plannedBooks = useMemo(() => Array.from(new Set((planner.planner.route?.customSteps || []).filter((s) => s.source === 'book' && s.ref).map((s) => s.ref as string))), [planner.planner.route?.customSteps]);
  const addBookPlan = (course: { id: string }, book: { plan: { what: string }[]; stage: RouteStageId }) => {
    const stamp = Date.now().toString(36);
    planner.updateRoute((r) => ({
      ...r,
      customSteps: [...(r.customSteps || []), ...book.plan.map((step, i) => ({ id: `cs_${stamp}${i}`, stage: book.stage, title: tx(step.what), done: false, source: 'book' as const, ref: course.id }))].slice(0, 120),
    }));
    notify(t('lib.plan.toast', { n: book.plan.length }), 'success');
  };
  const all = useMemo(() => recommendPrograms({ ...profile, languagePlan: planner.planner.languagePlan }, { goal, limit: 0 }), [profile, planner.planner.languagePlan, goal]);
  const byId = useMemo(() => new Map(all.map((x) => [x.program.id, x])), [all]);

  const forYou = all.slice(0, 12);
  const catalog = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return PROGRAM_DATABASE.filter((p) => {
      if (type && p.type !== type) return false;
      if (funding === 'funded' && !['full', 'stipend', 'free'].includes(p.funding)) return false;
      if (funding && funding !== 'funded' && p.funding !== funding) return false;
      if (region && !p.online && !p.countries.some((c) => COUNTRY_REGION[c] === region)) return false;
      if (onlineOnly && !p.online) return false;
      if (needle && !`${p.name} ${p.organizer} ${p.description}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [q, type, funding, region, onlineOnly]);

  const card = (id: string) => {
    const pick = byId.get(id);
    const program = pick?.program || PROGRAM_DATABASE.find((p) => p.id === id);
    if (!program) return null;
    return <ProgramCard key={id} program={program} fit={pick?.fit} reasons={pick?.reasons} deadline={pick?.deadline} favorite={favorites.includes(id)} onToggleFavorite={planner.toggleProgram} />;
  };

  const tabs: ProgramsTab[] = ['library', 'forYou', 'catalog', 'favorites', 'exchange', 'school'];
  return (
    <div className="space-y-5 py-2 sm:py-4">
      <SectionHeader kicker={t('nav.section.programs')} title={t('prog.title')} subtitle={t('prog.subtitle')} />
      <SectionTabs<ProgramsTab>
        value={tab}
        onChange={setTab}
        items={tabs.map((id) => ({ id, label: id === 'favorites' && favorites.length ? `${t('prog.tab.favorites')} · ${favorites.filter((f) => PROGRAM_DATABASE.some((p) => p.id === f)).length}` : t(`prog.tab.${id}`) }))}
      />

      {tab === 'library' && <CourseLibrary plannedIds={plannedBooks} onAddPlan={addBookPlan} />}

      {tab === 'forYou' && (
        <div className="space-y-4 animate-fadeIn">
          <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{t('prog.forYouHint', { goal: t(`goal.${goal}`) })}</p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{forYou.map((x) => card(x.program.id))}</div>
        </div>
      )}

      {tab === 'catalog' && (
        <div className="space-y-4 animate-fadeIn">
          <div className="ar-card p-3.5 sm:p-4 flex flex-wrap gap-2 items-center">
            <div className="relative basis-full sm:basis-auto sm:flex-1 sm:min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('prog.search')} aria-label={t('prog.search')} className="ar-input min-h-10 py-2 pl-9" />
            </div>
            <select className="ar-input min-h-10 py-2 flex-1 min-w-[9rem] sm:flex-none sm:w-auto" value={type} onChange={(e) => setType(e.target.value as ProgramType | '')} aria-label={t('prog.allTypes')}>
              <option value="">{t('prog.allTypes')}</option>
              {(Object.keys(PROGRAM_TYPES) as ProgramType[]).map((id) => (
                <option key={id} value={id}>
                  {t(`prog.type.${id}`)}
                </option>
              ))}
            </select>
            <select className="ar-input min-h-10 py-2 flex-1 min-w-[9rem] sm:flex-none sm:w-auto" value={funding} onChange={(e) => setFunding(e.target.value as ProgramFunding | 'funded' | '')} aria-label={t('prog.allFunding')}>
              <option value="">{t('prog.allFunding')}</option>
              <option value="funded">{t('prog.funding.funded')}</option>
              {FUNDINGS.map((f) => (
                <option key={f} value={f}>
                  {t(`prog.funding.${f}`)}
                </option>
              ))}
            </select>
            <select className="ar-input min-h-10 py-2 flex-1 min-w-[9rem] sm:flex-none sm:w-auto" value={region} onChange={(e) => setRegion(e.target.value)} aria-label={t('olympiads.allRegions')}>
              <option value="">{t('olympiads.allRegions')}</option>
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {t(`region.${r}`)}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 min-h-10 px-1 text-sm text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={onlineOnly} onChange={(e) => setOnlineOnly(e.target.checked)} className="w-4 h-4 accent-blue-600" /> {t('olympiads.onlineOnly')}
            </label>
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {t('olympiads.found')}: <strong className="font-semibold tabular-nums text-slate-900 dark:text-white">{catalog.length}</strong>
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{catalog.map((p) => card(p.id))}</div>
        </div>
      )}

      {tab === 'favorites' && (
        <div className="space-y-4 animate-fadeIn">
          <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{t('prog.favoritesHint')}</p>
          {favorites.filter((id) => PROGRAM_DATABASE.some((p) => p.id === id)).length ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{favorites.map((id) => card(id))}</div>
          ) : (
            <div className="ar-empty gap-3">
              <span className="ar-empty-mark">
                <Star className="w-6 h-6" />
              </span>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('prog.favoritesEmpty')}</p>
              <button type="button" onClick={() => setTab('forYou')} className="ar-btn ar-btn-secondary ar-btn-sm">
                {t('prog.tab.forYou')}
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'exchange' && (
        <div className="space-y-4 animate-fadeIn">
          <LearningAgreement rows={planner.planner.learningAgreement || []} onChange={planner.setLearningAgreement} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{PROGRAM_DATABASE.filter((p) => p.type === 'exchange').map((p) => card(p.id))}</div>
        </div>
      )}

      {tab === 'school' && (
        <div className="space-y-4 animate-fadeIn">
          <section className="ar-card overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-zinc-400 border-b border-[var(--line)]">
                  <th className="px-4 py-3 font-semibold">{t('prog.school.programme')}</th>
                  <th className="px-4 py-3 font-semibold">{t('prog.school.structure')}</th>
                  <th className="px-4 py-3 font-semibold">{t('prog.school.recognition')}</th>
                  <th className="px-4 py-3 font-semibold">{t('prog.school.bestFor')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {HIGH_SCHOOL_PROGRAMMES.map((h) => (
                  <tr key={h.id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{h.name}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{tx(h.years)}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-zinc-300 leading-relaxed">{tx(h.structure)}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-zinc-300 leading-relaxed">{tx(h.recognition)}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-zinc-300 leading-relaxed">{tx(h.bestFor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="ar-card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-300" /> {t('prog.school.guardianship')}
            </h2>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('prog.school.guardianshipText')}</p>
            <ul className="mt-3 space-y-2">
              {GUARDIANSHIP_GUIDE.map((g) => (
                <li key={g.country} className="text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">
                  <span className="font-semibold text-slate-900 dark:text-white">{tx(g.country)}:</span> {tx(g.rule)}
                </li>
              ))}
            </ul>
          </section>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{PROGRAM_DATABASE.filter((p) => p.type === 'school_abroad' || p.id === 'flex').map((p) => card(p.id))}</div>
        </div>
      )}
    </div>
  );
};
