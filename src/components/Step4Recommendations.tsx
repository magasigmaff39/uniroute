// «Подбор»: the institutions of the base ranked for this applicant — the chosen kind and countries first, then the
// ones that teach the chosen profession. One number per card (the estimated chance), requirements in the words of
// the institution's own admission (the ЕНТ, a certificate, the grades), and a way out when the base has nothing.
import { uniAltName, uniName } from '../utils/uniName';
import { localCost } from '../utils/money';
import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowLeft, Coins, ExternalLink, GitCompare, Calendar, Check, Plus, ChevronDown, ChevronUp, Search, SearchX, Wallet, PencilLine, Radar as RadarIcon } from 'lucide-react';
import { parseRuDeadlineIso } from '../../shared/logic/dates.js';
import { estimateChance, needsLanguageCertificate } from '../../shared/logic/chance.js';
import { directionFit } from '../../shared/logic/match.js';
import { searchInstitutions } from '../../shared/logic/search.js';
import { ApplicantProfile, FitTier, TargetRegion, University } from '../types';
import { UniversityDetails } from './UniversityDetails';
import { UniversityCrest } from './ui/UniversityCrest';
import { useI18n } from '../i18n/I18nContext';
import { ProfileRadar } from './radar/ProfileRadar';
import { radarPool } from './radar/model';
import { ChanceScale, TierBadge } from './radar/parts';
import { EmptyState } from './cabinet/ui';

interface Step4RecommendationsProps {
  universities: University[];
  profile: ApplicantProfile;
  /** The applicant's selected universities: «Мой список» and the comparison are one and the same list */
  selectedForCompare: string[];
  /** Selects / deselects a university (it appears in / disappears from the comparison at once) */
  onToggleCompare: (uniId: string) => void;
  onNext: () => void;
  onBack: () => void;
  /** Opens the dialog where any institution can be found or typed in by hand */
  onAddOwn?: () => void;
}

export const Step4Recommendations: React.FC<Step4RecommendationsProps> = ({
  universities,
  profile,
  selectedForCompare,
  onToggleCompare,
  onNext,
  onBack,
  onAddOwn,
}) => {
  // The list opens on what the applicant is choosing — a college applicant sees colleges, not 130 universities.
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<'all' | 'university' | 'college' | 'school'>(profile.targetTrack && profile.targetTrack !== 'all' ? profile.targetTrack : 'all');
  const [activeTierFilter, setActiveTierFilter] = useState<'all' | FitTier>('all');
  const [activeRegionFilter, setActiveRegionFilter] = useState<'all' | TargetRegion>('all');
  const [query, setQuery] = useState('');
  const [grantOnly, setGrantOnly] = useState(profile.budgetTier === 'grant_only');
  const [majorOnly, setMajorOnly] = useState(false);
  const [maxCost, setMaxCost] = useState<number>(0);
  const [sort, setSort] = useState<'match' | 'cost' | 'acceptance' | 'deadline'>('match');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(12);
  // The list is what people come for; the chance map is one press away for those who want the picture.
  const [mapOpen, setMapOpen] = useState(false);
  const { t, tx } = useI18n();

  // Any filter change starts the list from the top again. A filter set by hand during a search stays after it.
  const refilter = <T,>(set: (v: T) => void) => (v: T) => {
    beforeSearch.current = null;
    set(v);
    setVisibleCount(12);
  };

  // A typed name is looked up in the whole base — a college is found even while the list shows universities only.
  // The filters step aside when the typing starts and come back when the field is cleared.
  const beforeSearch = useRef<null | { category: typeof activeCategoryFilter; tier: typeof activeTierFilter; region: typeof activeRegionFilter; grantOnly: boolean; majorOnly: boolean; maxCost: number }>(null);
  const searching = query.trim().length > 0;
  const onQuery = (text: string) => {
    const now = text.trim().length > 0;
    if (now && !searching) {
      beforeSearch.current = { category: activeCategoryFilter, tier: activeTierFilter, region: activeRegionFilter, grantOnly, majorOnly, maxCost };
      setActiveCategoryFilter('all');
      setActiveTierFilter('all');
      setActiveRegionFilter('all');
      setGrantOnly(false);
      setMajorOnly(false);
      setMaxCost(0);
    } else if (!now && searching && beforeSearch.current) {
      const was = beforeSearch.current;
      beforeSearch.current = null;
      setActiveCategoryFilter(was.category);
      setActiveTierFilter(was.tier);
      setActiveRegionFilter(was.region);
      setGrantOnly(was.grantOnly);
      setMajorOnly(was.majorOnly);
      setMaxCost(was.maxCost);
    }
    setQuery(text);
    setVisibleCount(12);
  };

  const myMajors = new Set(profile.targetMajors || []);
  // «Только моё направление»: institutions that name the profession when the base has them, the broad major otherwise.
  const bestLevel = useMemo(() => universities.reduce((best, u) => (u.category === 'school' ? best : Math.max(best, directionFit(profile, u))), 0), [universities, profile]);
  // The same search as everywhere: Russian names, abbreviations («КазНУ», «политех»), cities, typos, the wrong layout.
  // The place in the answer is kept: what was typed comes first, whatever kind of institution it is.
  const found = useMemo(() => (query.trim() ? new Map(searchInstitutions(universities, query).map((u, i) => [u.id, i] as const)) : null), [universities, query]);
  const filteredUnis = universities
    .filter((uni) => {
      if (activeCategoryFilter !== 'all' && (uni.category || 'university') !== activeCategoryFilter) return false;
      if (activeTierFilter !== 'all' && uni.fitTier !== activeTierFilter) return false;
      if (activeRegionFilter !== 'all' && uni.region !== activeRegionFilter) return false;
      if (grantOnly && !uni.hasFullGrantOrScholarship) return false;
      if (majorOnly && myMajors.size && directionFit(profile, uni) < (bestLevel === 2 ? 2 : 1)) return false;
      if (maxCost && uni.tuitionUSDPerYear + uni.livingCostUSDPerYear > maxCost && !uni.hasFullGrantOrScholarship) return false;
      if (found && !found.has(uni.id)) return false;
      return true;
    })
    .sort((a, b) => {
      if (sort === 'cost') return a.tuitionUSDPerYear + a.livingCostUSDPerYear - (b.tuitionUSDPerYear + b.livingCostUSDPerYear);
      if (sort === 'acceptance') return parseFloat(b.acceptanceRate) - parseFloat(a.acceptanceRate);
      if (sort === 'deadline') return (parseRuDeadlineIso(a.regularDeadline) || '9999').localeCompare(parseRuDeadlineIso(b.regularDeadline) || '9999');
      if (found) return (found.get(a.id) ?? 0) - (found.get(b.id) ?? 0); // a typed name: the closest match first
      return 0; // the engine's own order (track → regions → fit → chance)
    });

  const shownUnis = filteredUnis.slice(0, visibleCount);

  /** What admission there rests on — only what is really part of it (no «IELTS 4.0+» for a college). */
  const entryOf = (uni: University): string => {
    if (uni.category === 'school') return t('match.entry.exam');
    const parts: string[] = [];
    if (uni.minUnt) parts.push(t('match.entry.unt', { n: uni.minUnt }));
    if (needsLanguageCertificate(uni) && uni.minIelts > 0) parts.push(t('match.entry.ielts', { n: uni.minIelts }));
    if (uni.minSat) parts.push(t('match.entry.sat', { n: uni.minSat }));
    if (uni.category === 'college' && uni.region === 'kazakhstan') parts.unshift(t('match.entry.grades'));
    return parts.length ? parts.join(' · ') : t('match.entry.site');
  };

  // The base does not cover every profession: say so and offer the way out instead of a list that does not fit.
  const wantsDirection = (profile.targetMajors || []).length > 0 && activeCategoryFilter !== 'school';
  const coverage = useMemo(() => {
    if (!wantsDirection) return 2;
    const pool = universities.filter((u) => (activeCategoryFilter === 'all' || (u.category || 'university') === activeCategoryFilter) && (activeRegionFilter === 'all' ? !profile.targetRegions?.length || profile.targetRegions.includes(u.region) : u.region === activeRegionFilter));
    return pool.reduce((best, u) => Math.max(best, directionFit(profile, u)), 0);
  }, [universities, profile, activeCategoryFilter, activeRegionFilter, wantsDirection]);

  // The radar shows the whole category; what the filters leave out stays on the dial, faded.
  const radarUnis = useMemo(() => radarPool(universities, activeCategoryFilter !== 'all' ? activeCategoryFilter : profile.targetTrack), [universities, activeCategoryFilter, profile.targetTrack]);
  const kept = new Set(filteredUnis.map((u) => u.id));
  const dimIds = new Set(radarUnis.filter((u) => !kept.has(u.id)).map((u) => u.id));
  const clearFilters = () => {
    beforeSearch.current = null;
    setActiveCategoryFilter('all');
    setActiveTierFilter('all');
    setActiveRegionFilter('all');
    setQuery('');
    setGrantOnly(false);
    setMajorOnly(false);
    setMaxCost(0);
    setVisibleCount(12);
  };

  return (
    <div className="space-y-6 py-4">

      {/* Stage Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="min-w-0">
          <div className="ar-kicker mb-2">
            {t('steps.4.kicker')}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white [text-wrap:balance]">
            {t('steps.4.title')}
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
            {t('steps.4.subtitle')}
          </p>
        </div>

        {/* Compare count pill */}
        <div className="self-start sm:self-auto flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300">
            {t('steps.4.selected')} <strong className="font-mono font-medium tabular-nums text-slate-900 dark:text-white">{selectedForCompare.length}</strong>
          </div>
          {selectedForCompare.length >= 1 && (
            <button
              type="button"
              onClick={onNext}
              className="ar-btn ar-btn-primary ar-btn-sm"
            >
              <GitCompare className="w-4 h-4" />
              <span>{t('steps.4.compare')} ({selectedForCompare.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Nothing in the base teaches the chosen profession here: an honest note and the way to add one's own */}
      {coverage < 2 && (
        <div className="ar-callout flex flex-col sm:flex-row sm:items-center gap-3 animate-fadeIn">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('match.none.title')}</p>
            <p className="text-sm text-slate-600 dark:text-zinc-300 mt-0.5 leading-relaxed">{t('match.none.text')}</p>
          </div>
          {onAddOwn && (
            <button type="button" onClick={onAddOwn} className="ar-btn ar-btn-primary ar-btn-sm shrink-0 self-start sm:self-auto">
              <PencilLine className="w-4 h-4" /> {t('match.own')}
            </button>
          )}
        </div>
      )}

      <div className="space-y-3">
        <button type="button" onClick={() => setMapOpen((v) => !v)} aria-expanded={mapOpen} className="ar-btn ar-btn-quiet ar-btn-sm">
          <RadarIcon className="w-4 h-4" /> {t(mapOpen ? 'match.hideMap' : 'match.showMap')}
        </button>
        {mapOpen && (
          <div className="animate-fadeIn">
            <ProfileRadar
              profile={profile}
              universities={radarUnis}
              labelIds={selectedForCompare}
              dimIds={dimIds}
              actions={(point) => {
                const on = selectedForCompare.includes(point.id);
                return (
                  <>
                    <button type="button" onClick={() => onToggleCompare(point.id)} aria-pressed={on} className={`ar-btn flex-1 min-w-[10rem] ${on ? 'ar-btn-secondary' : 'ar-btn-primary'}`}>
                      {on ? <Check /> : <Plus />} {t(on ? 'uni.selected' : 'uni.select')}
                    </button>
                    <a href={point.uni.officialPortalUrl} target="_blank" rel="noreferrer" className="ar-btn ar-btn-quiet">
                      {t('common.officialPortal')} <ExternalLink />
                    </a>
                  </>
                );
              }}
            />
          </div>
        )}
      </div>

      {/* Filters Bar: Search, Categories, Tiers & Regions */}
      <div className="ar-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[var(--line)]">
          <div className="relative basis-full sm:basis-auto sm:flex-1 sm:min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input value={query} onChange={(e) => onQuery(e.target.value)} placeholder={t('unis.search')} aria-label={t('unis.search')} className="ar-input min-h-10 py-2 pl-9" />
          </div>
          <select value={maxCost} onChange={(e) => refilter(setMaxCost)(Number(e.target.value))} aria-label={t('unis.maxCost')} className="ar-input min-h-10 py-2 flex-1 min-w-[11rem] sm:flex-none sm:w-auto">
            <option value={0}>{t('unis.maxCost')}</option>
            {[5000, 15000, 30000, 50000].map((n) => (
              <option key={n} value={n}>
                {t('unis.upTo', { n: `$${n.toLocaleString('en-US')}` })}
              </option>
            ))}
          </select>
          <select value={sort} onChange={(e) => refilter(setSort)(e.target.value as typeof sort)} aria-label={t('unis.sort')} className="ar-input min-h-10 py-2 flex-1 min-w-[11rem] sm:flex-none sm:w-auto">
            {(['match', 'cost', 'acceptance', 'deadline'] as const).map((s) => (
              <option key={s} value={s}>
                {t(`unis.sort.${s}`)}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 min-h-10 px-1 text-sm text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={grantOnly} onChange={(e) => refilter(setGrantOnly)(e.target.checked)} className="w-4 h-4 accent-blue-600" /> {t('unis.grantOnly')}
          </label>
          {myMajors.size > 0 && (
            <label className="inline-flex items-center gap-2 min-h-10 px-1 text-sm text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={majorOnly} onChange={(e) => refilter(setMajorOnly)(e.target.checked)} className="w-4 h-4 accent-blue-600" /> {t('unis.majorOnly')}
            </label>
          )}
          <span className="text-xs text-slate-500 dark:text-zinc-400 ml-auto">
            {t('olympiads.found')}: <strong className="font-semibold tabular-nums text-slate-900 dark:text-white">{filteredUnis.length}</strong>
          </span>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-[var(--line)]">
          <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 mr-1">{t('steps.4.categoryFilter')}</span>
          {[
            { id: 'all', label: `${t('category.all')} (${universities.length})` },
            { id: 'university', label: `${t('category.university')} (${universities.filter(u => !u.category || u.category === 'university').length})` },
            { id: 'college', label: `${t('category.college')} (${universities.filter(u => u.category === 'college').length})` },
            { id: 'school', label: `${t('category.school')} (${universities.filter(u => u.category === 'school').length})` },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => refilter(setActiveCategoryFilter)(c.id as typeof activeCategoryFilter)}
              aria-pressed={activeCategoryFilter === c.id}
              className="ar-chip"
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          {/* Tier Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 mr-1">{t('steps.4.tierFilter')}</span>
            {[
              { id: 'all', label: t('steps.4.all') },
              { id: 'Safety', label: t('uni.tier.Safety') },
              { id: 'Target', label: t('uni.tier.Target') },
              { id: 'Dream', label: t('uni.tier.Dream') },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => refilter(setActiveTierFilter)(t.id as typeof activeTierFilter)}
                aria-pressed={activeTierFilter === t.id}
                className="ar-chip"
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Region Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 mr-1">{t('steps.4.regionFilter')}</span>
            {[
              { id: 'all', label: t('steps.4.all') },
              { id: 'kazakhstan', label: t('region.kazakhstan') },
              { id: 'europe', label: t('region.europe') },
              { id: 'asia', label: t('region.asia') },
              { id: 'usa_canada', label: t('region.usa_canada') },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => refilter(setActiveRegionFilter)(r.id as typeof activeRegionFilter)}
                aria-pressed={activeRegionFilter === r.id}
                className="ar-chip"
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t(searching ? 'match.searchAll' : 'match.tierHelp')}</p>

      </div>

      {filteredUnis.length === 0 && (
        <EmptyState icon={<SearchX className="w-5 h-5" />} title={query.trim() ? t('match.notFound') : t('radar.empty')} text={query.trim() ? t('match.notFoundText') : undefined} cta={t('radar.reset')} onClick={clearFilters}>
          {onAddOwn && query.trim() && (
            <button type="button" onClick={onAddOwn} className="ar-btn ar-btn-secondary mt-2.5">
              <PencilLine className="w-4 h-4" /> {t('match.own')}
            </button>
          )}
        </EmptyState>
      )}

      {/* University Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {shownUnis.map((uni) => {
          const isCompared = selectedForCompare.includes(uni.id);
          const isExpanded = expandedId === uni.id;
          const chance = estimateChance(profile, uni).probability;
          const yearCost = uni.tuitionUSDPerYear + uni.livingCostUSDPerYear;

          return (
            <div
              key={uni.id}
              className={`ar-card overflow-hidden flex flex-col justify-between min-w-0 ${isExpanded ? 'lg:col-span-2' : ''}
                ${isCompared ? '!border-[var(--brand)] shadow-[0_0_0_1px_var(--brand),0_18px_40px_-26px_rgb(11_14_22/0.35)]' : ''}`}
            >
              <div className="p-5 sm:p-6 space-y-4">

                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <UniversityCrest uni={uni} size={44} rounded="rounded-lg" />
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                        {uniName(uni)}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                        {uni.city}, {tx(uni.country)}
                        {uniAltName(uni) && <> · {uniAltName(uni)}</>}
                      </p>
                    </div>
                  </div>

                  <p className="shrink-0 font-display text-[26px] leading-none font-semibold tabular-nums text-slate-950 dark:text-white" title={t('uni.chance')}>
                    <span className="text-slate-400 dark:text-zinc-500 text-base align-[3px] mr-0.5">~</span>
                    {chance}
                    <span className="text-sm align-[5px] ml-0.5">%</span>
                  </p>
                </div>

                {/* The chance on the model's scale: the card's main reading */}
                <div className="flex items-center gap-3">
                  <TierBadge tier={uni.fitTier} className="shrink-0" />
                  <ChanceScale value={chance} className="flex-1 min-w-0 pt-0.5" />
                </div>

                {/* Badges: what it is and whether one can study there for free */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="ar-badge">{t(`pick.kind.${uni.category === 'school' || uni.category === 'college' ? uni.category : 'university'}`)}</span>
                  {uni.gradeLevel && <span className="ar-badge whitespace-normal">{tx(uni.gradeLevel)}</span>}
                  {uni.hasFullGrantOrScholarship && (
                    <span className="ar-badge ar-badge-green">
                      <Coins className="w-3 h-3" />
                      <span>{t('match.grant')}</span>
                    </span>
                  )}
                </div>

                {/* Human-language "Why it fits" */}
                <div className="space-y-1">
                  <div className="ar-micro text-slate-500 dark:text-zinc-400">{t('match.why')}</div>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
                    {tx(uni.whyItFits)}
                  </p>
                </div>

                {/* Financial & Academic Requirements Row: a ruled table, not boxes in a box */}
                <dl className="grid grid-cols-2 sm:grid-cols-3 border-y border-[var(--line)] divide-[var(--line)] sm:divide-x">
                  <div className="py-3 min-w-0 col-span-2 sm:col-span-1 sm:pr-3 border-b sm:border-b-0 border-[var(--line)]">
                    <dt className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                      {/* A basic record carries an estimate, not the institution's price list: the label says so. */}
                      <Wallet className="w-3 h-3" /> {t('unis.costYear')}
                      {uni.dataLevel === 'basic' && yearCost > 0 ? ` · ${t('unis.estimate')}` : ''}
                    </dt>
                    <dd>
                      {/* Tenge for Kazakhstan — the way a family counts; the dollars of the base stay next to it. */}
                      <span className="font-semibold text-slate-900 dark:text-white block text-sm mt-0.5 tabular-nums">
                        {localCost(yearCost, uni, t)}
                        {uni.region === 'kazakhstan' && yearCost > 0 && <span className="font-normal text-slate-500 dark:text-zinc-400"> ${yearCost.toLocaleString('en-US')}</span>}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {yearCost === 0 ? t('unis.costAid') : t('unis.costSplit', { tuition: localCost(uni.tuitionUSDPerYear, uni, t, true), living: localCost(uni.livingCostUSDPerYear, uni, t, true) })}
                      </span>
                    </dd>
                  </div>
                  <div className="py-3 pr-3 sm:px-3 min-w-0">
                    <dt className="text-xs text-slate-500 dark:text-zinc-400">{t('match.funding')}</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white truncate text-sm mt-0.5" title={tx(uni.scholarshipName)}>
                      {tx(uni.scholarshipName)}
                    </dd>
                  </div>

                  <div className="py-3 pl-3 min-w-0 border-l sm:border-l-0 border-[var(--line)]">
                    <dt className="text-xs text-slate-500 dark:text-zinc-400">{t('match.entry')}</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white text-sm mt-0.5">{entryOf(uni)}</dd>
                  </div>
                </dl>

                {/* Deadlines notice */}
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{t('match.deadline')}: <strong className="font-semibold text-slate-800 dark:text-zinc-200">{tx(uni.regularDeadline)}</strong></span>
                  </div>
                </div>

              </div>

              {/* Extended knowledge base: links, safety, equipment, projects, chance, AI news/social */}
              {isExpanded && <UniversityDetails uni={uni} profile={profile} />}

              {/* Bottom Action Footer */}
              <div className="px-5 sm:px-6 py-3 border-t border-[var(--line)] flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-4">
                  <a
                    href={uni.officialPortalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 min-h-8 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition"
                  >
                    <span>{t('common.officialPortal')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : uni.id)}
                    aria-expanded={isExpanded}
                    className="ar-link min-h-8 text-xs"
                  >
                    {isExpanded ? t('common.hide') : t('common.details')}
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* One choice: a selected university is on «Мой список» and in the comparison at the same time. */}
                <button
                  type="button"
                  onClick={() => onToggleCompare(uni.id)}
                  aria-pressed={isCompared}
                  title={t(isCompared ? 'uni.deselectHint' : 'uni.selectHint')}
                  className={`ar-btn ar-btn-sm ${isCompared ? 'ar-btn-primary' : 'ar-btn-secondary'}`}
                >
                  {isCompared ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{t(isCompared ? 'uni.selected' : 'uni.select')}</span>
                  {isCompared && <GitCompare className="w-4 h-4 opacity-80" />}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredUnis.length > visibleCount && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 12)}
            className="ar-btn ar-btn-secondary"
          >
            <ChevronDown className="w-4 h-4" />
            +{filteredUnis.length - visibleCount}
          </button>
        </div>
      )}

      {/* Bottom Navigation */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-5 border-t border-[var(--line)]">
        <button
          type="button"
          onClick={onBack}
          className="ar-btn ar-btn-secondary w-full sm:w-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('steps.4.back')}</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          className="ar-btn ar-btn-primary w-full sm:w-auto"
        >
          <span>{t('steps.4.next')}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

    </div>
  );
};
