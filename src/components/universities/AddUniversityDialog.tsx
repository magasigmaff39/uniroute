// «+ Добавить учебное заведение»: find a university, a college or a school the way people call it («КазНУ»,
// «политех», «медколледж Караганда»), pick the programme and the intake year, add it to the applicant's list.
// Used by the analysis, the universities page and the profile. What the base does not know can be found in the
// open list of ~10 000 universities of the world — and whatever is in neither is added by hand, so the search
// never ends with «не найдено».
import { uniAltName, uniName, uniShort } from '../../utils/uniName';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, ArrowLeft, Check, ChevronRight, Globe, Loader2, ExternalLink, Info, PencilLine } from 'lucide-react';
import type { University, WorldUniversity } from '../../types';
import { UNIVERSITY_BY_ID, UNIVERSITY_DATABASE } from '../../data/universities';
import { buildWorldUniversity, COUNTRY_RU } from '../../../shared/logic/world.js';
import { universitiesApi, ApiError } from '../../lib/api';
import { useI18n } from '../../i18n/I18nContext';
import { UniversityCrest } from '../ui/UniversityCrest';
import { Chips, Field, TextInput } from '../profile/fields';
import { admissionYears } from '../../utils/years';
import { findElsewhere, findInstitutions, KindTabs, kindOf, ManualInstitutionForm, type KindFilter } from './pick';

interface AddUniversityDialogProps {
  open: boolean;
  onClose: () => void;
  existingIds: string[];
  defaultYear: string;
  onAdd: (id: string, plan: { program?: string; year?: string }) => void;
  /** A university of the open world list (not in the knowledge base), or an institution added by hand */
  onAddWorld?: (entry: WorldUniversity, plan: { program?: string; year?: string }) => void;
  /** What the applicant is choosing — the tab the dialog opens on */
  defaultKind?: KindFilter;
}

const COUNTRIES = Array.from(new Set(UNIVERSITY_DATABASE.map((u) => u.country))).sort((a, b) => a.localeCompare(b, 'ru'));
/** Country of the filter (as the base writes it) → ISO code for the world search. */
const CODE_BY_COUNTRY = new Map(Object.entries(COUNTRY_RU as Record<string, string>).map(([code, name]) => [name, code]));

/** «unimelb.edu.au»: the host of the official website (the list's first domain can be a shorter alias). */
function siteHost(entry: WorldUniversity): string {
  try {
    return new URL(entry.web).hostname.replace(/^www\./, '');
  } catch {
    return entry.domains[0] || '';
  }
}

export const AddUniversityDialog: React.FC<AddUniversityDialogProps> = ({ open, onClose, existingIds, defaultYear, onAdd, onAddWorld, defaultKind = 'all' }) => {
  const { t, tx } = useI18n();
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('');
  const [kind, setKind] = useState<KindFilter>(defaultKind);
  const [manual, setManual] = useState(false);
  const [picked, setPicked] = useState<University | null>(null);
  const [pickedWorld, setPickedWorld] = useState<WorldUniversity | null>(null);
  const [program, setProgram] = useState('');
  const [customProgram, setCustomProgram] = useState('');
  const [year, setYear] = useState(defaultYear);
  const [world, setWorld] = useState<{ key: string; items: WorldUniversity[]; total: number } | null>(null);
  const [worldLoading, setWorldLoading] = useState(false);
  const [worldError, setWorldError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCountry('');
    setKind(defaultKind);
    setManual(false);
    setPicked(null);
    setPickedWorld(null);
    setProgram('');
    setCustomProgram('');
    setYear(defaultYear);
    setWorld(null);
    setWorldError(null);
    const id = window.setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const results = useMemo(() => findInstitutions(query, { kind, country, limit: 40 }), [query, country, kind]);
  // A closer match under another tab («медколледж» typed while «Вузы» is open) is shown first, with its kind.
  const elsewhere = useMemo(() => findElsewhere(query, { kind, country, limit: 3 }), [query, country, kind]);

  // The world search answers for one query and country; a new query shows the «search the world» button again.
  const countryCode = CODE_BY_COUNTRY.get(country) || '';
  const worldKey = `${query.trim().toLowerCase()}|${countryCode}`;
  const showWorld = Boolean(world && world.key === worldKey);
  const canSearchWorld = Boolean(onAddWorld) && query.trim().length >= 2 && (kind === 'all' || kind === 'university');
  const canAddManually = Boolean(onAddWorld);

  /** One institution of the base in the list; `withKind` always names what it is (a hit from another tab). */
  const row = (u: University, withKind = false) => {
    const added = existingIds.includes(u.id);
    return (
      <li key={u.id}>
        <button
          type="button"
          disabled={added}
          onClick={() => {
            setPicked(u);
            setProgram(u.flagshipPrograms[0] || '');
          }}
          className="group w-full flex items-center gap-3 px-2.5 sm:px-3 py-2.5 rounded-xl text-left transition hover:bg-slate-50 dark:hover:bg-zinc-800/50 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
        >
          <UniversityCrest uni={u} size={36} rounded="rounded-lg" />
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">{uniName(u)}</span>
            <span className="block text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
              {(withKind || kindOf(u) !== 'university') && <>{t(`pick.kind.${kindOf(u)}`)} · </>}
              {u.city}, {tx(u.country)}
              {uniAltName(u) ? ` · ${uniAltName(u)}` : ''}
            </span>
          </span>
          {added ? (
            <span className="ar-badge ar-badge-green shrink-0">
              <Check className="w-3.5 h-3.5" /> {t('uni.add.already')}
            </span>
          ) : (
            <ChevronRight className="w-4 h-4 shrink-0 text-slate-300 group-hover:text-slate-500 dark:text-zinc-600 dark:group-hover:text-zinc-400 transition" />
          )}
        </button>
      </li>
    );
  };

  const searchWorld = async () => {
    const q = query.trim();
    if (q.length < 2) return;
    setWorldLoading(true);
    setWorldError(null);
    try {
      const res = await universitiesApi.worldSearch(q, countryCode || undefined);
      setWorld({ key: `${q.toLowerCase()}|${countryCode}`, items: res.items, total: res.total });
    } catch (e) {
      setWorldError(e instanceof ApiError ? (e.code === 'NETWORK' ? t('common.backendOffline') : e.code === 'WORLD_UNAVAILABLE' ? t('uni.world.unavailable') : e.message) : t('common.error'));
    } finally {
      setWorldLoading(false);
    }
  };

  // Nothing in the base: look in the world list right away (after a short pause in typing).
  useEffect(() => {
    if (!open || picked || manual || !canSearchWorld || results.length > 0 || showWorld || worldLoading) return;
    if (query.trim().length < 3) return;
    const id = window.setTimeout(() => void searchWorld(), 500);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, picked, query, countryCode, results.length]);

  if (!open) return null;

  /** A world-list result UniRoute knows in full opens the full record; any other one — the world record. */
  const pickWorld = (entry: WorldUniversity) => {
    const known = entry.inBase ? UNIVERSITY_BY_ID.get(entry.inBase) : undefined;
    if (known) {
      setPicked(known);
      setPickedWorld(null);
      setProgram(known.flagshipPrograms[0] || '');
      return;
    }
    setPicked(buildWorldUniversity(entry));
    setPickedWorld(entry);
    setProgram('');
  };

  /** Typed in by hand: straight to the programme and the year, like any other institution. */
  const pickManual = (entry: WorldUniversity) => {
    setPicked(buildWorldUniversity(entry));
    setPickedWorld(entry);
    setProgram('');
    setManual(false);
  };

  const add = () => {
    if (!picked) return;
    const finalProgram = program === '__other' ? customProgram.trim() : program;
    const plan = { program: finalProgram || undefined, year };
    if (pickedWorld && onAddWorld) onAddWorld(pickedWorld, plan);
    else onAdd(picked.id, plan);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 animate-fadeIn" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t('uni.add.title')} className="w-full sm:max-w-xl max-h-[calc(100dvh-2rem)] sm:max-h-[min(44rem,calc(100dvh-3rem))] flex flex-col overflow-hidden rounded-2xl bg-[var(--surface-raised)] border border-[var(--line)] shadow-[var(--shadow-overlay)] animate-popIn">
        <div className="pl-4 pr-2 sm:pl-5 sm:pr-3 py-2.5 border-b border-[var(--line)] flex items-center gap-1.5 shrink-0">
          {(picked || manual) && (
            <button
              type="button"
              onClick={() => {
                setPicked(null);
                setPickedWorld(null);
                setManual(false);
              }}
              aria-label={t('common.back')}
              className="ar-btn ar-btn-icon -ml-2 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <h2 className="flex-1 min-w-0 truncate text-lg font-semibold text-slate-900 dark:text-white">{picked ? uniShort(picked) : manual ? t('pick.manual.title') : t('uni.add.title')}</h2>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="ar-btn ar-btn-icon shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        {manual && !picked ? (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
            <ManualInstitutionForm initialName={query.trim()} initialKind={kind === 'all' ? 'university' : kind} onAdd={pickManual} onCancel={() => setManual(false)} submitLabel={t('common.next')} />
          </div>
        ) : !picked ? (
          <>
            <div className="p-4 sm:p-5 space-y-2.5 border-b border-[var(--line)] shrink-0">
              <KindTabs value={kind} onChange={setKind} />
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input ref={inputRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('pick.search')} aria-label={t('pick.search')} className="ar-input pl-10" />
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400">{t('pick.searchHint')}</p>
              <select value={country} onChange={(e) => setCountry(e.target.value)} className="ar-input" aria-label={t('uni.add.country')}>
                <option value="">{t('uni.add.allCountries')}</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <ul className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 sm:p-3 space-y-0.5">
              {elsewhere.length > 0 && (
                <>
                  <li className="px-2.5 sm:px-3 pt-1 pb-1 ar-micro text-slate-500 dark:text-zinc-400">{t('pick.elsewhere.also')}</li>
                  {elsewhere.map((u) => row(u, true))}
                  <li aria-hidden className="mx-2.5 sm:mx-3 my-2 border-t border-[var(--line)]" />
                </>
              )}
              {results.map((u) => row(u))}
              {results.length === 0 && elsewhere.length === 0 && (
                <li className="px-3 pt-5 pb-2 text-sm text-slate-600 dark:text-zinc-300">
                  <p className="font-medium text-slate-900 dark:text-white">{t('pick.nothing')}</p>
                </li>
              )}

              {/* Every university of the world: the open list, when the base has no match or the applicant asks for it */}
              {canSearchWorld && (
                <li className={`px-2.5 sm:px-3 pb-1 ${results.length ? 'pt-3 mt-2 border-t border-[var(--line)]' : 'pt-2'}`}>
                  <p className="ar-micro text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5" /> {t('uni.world.title')}
                  </p>
                  {results.length === 0 && <p className="text-sm text-slate-600 dark:text-zinc-300 mt-1.5">{t('uni.world.notInBase')}</p>}
                  {!showWorld && (
                    <button type="button" onClick={() => void searchWorld()} disabled={worldLoading} aria-busy={worldLoading} className="ar-btn ar-btn-secondary ar-btn-sm mt-2.5">
                      {worldLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                      {worldLoading ? t('uni.world.searching') : t('uni.world.search', { q: query.trim() })}
                    </button>
                  )}
                  {worldError && (
                    <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-300 mt-2">
                      {worldError}
                    </p>
                  )}
                  {showWorld && world && <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5">{t('uni.world.found', { n: world.total })}</p>}
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">{t('uni.world.hint')}</p>
                </li>
              )}
              {showWorld &&
                world?.items.map((entry) => {
                  const record = buildWorldUniversity(entry);
                  const added = existingIds.includes(entry.id) || Boolean(entry.inBase && existingIds.includes(entry.inBase));
                  const domain = siteHost(entry);
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        disabled={added}
                        onClick={() => pickWorld(entry)}
                        className="group w-full flex items-center gap-3 px-2.5 sm:px-3 py-2.5 rounded-xl text-left transition hover:bg-slate-50 dark:hover:bg-zinc-800/50 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent"
                      >
                        <UniversityCrest uni={record} size={36} rounded="rounded-lg" />
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">{entry.name}</span>
                          <span className="block text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                            {record.flag} {tx(record.country)}
                            {entry.city ? `, ${entry.city}` : ''}
                            {domain ? ` · ${domain}` : ''}
                          </span>
                        </span>
                        {added ? (
                          <span className="ar-badge ar-badge-green shrink-0">
                            <Check className="w-3.5 h-3.5" /> {t('uni.add.already')}
                          </span>
                        ) : entry.inBase ? (
                          <span className="ar-badge ar-badge-blue shrink-0">{t('uni.world.inBase')}</span>
                        ) : (
                          <ChevronRight className="w-4 h-4 shrink-0 text-slate-300 group-hover:text-slate-500 dark:text-zinc-600 dark:group-hover:text-zinc-400 transition" />
                        )}
                      </button>
                    </li>
                  );
                })}
              {showWorld && world && world.items.length === 0 && <li className="px-3 py-4 text-sm text-slate-500 dark:text-zinc-400">{t('uni.world.nothing')}</li>}

              {/* Neither the base nor the world list has it: the applicant adds the institution by hand */}
              {canAddManually && (
                <li className="px-2.5 sm:px-3 pt-3 mt-2 border-t border-[var(--line)]">
                  <button type="button" onClick={() => setManual(true)} className="group w-full flex items-center gap-3 px-2.5 sm:px-3 py-2.5 rounded-xl text-left border border-dashed border-[var(--line-strong)] hover:border-[var(--muted)] hover:bg-[var(--surface-subtle)] transition-colors">
                    <span className="w-9 h-9 rounded-lg bg-[var(--surface-soft)] flex items-center justify-center shrink-0 text-[var(--ink-strong)]">
                      <PencilLine className="w-4 h-4" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-slate-900 dark:text-white">{query.trim().length >= 3 ? t('pick.manual.openNamed', { q: query.trim() }) : t('pick.manual.open')}</span>
                      <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{t('pick.manual.openHint')}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-300 group-hover:text-slate-500 dark:text-zinc-600 dark:group-hover:text-zinc-400 transition" />
                  </button>
                </li>
              )}
            </ul>
          </>
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-5">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-[var(--line)]">
                <UniversityCrest uni={picked} size={44} rounded="rounded-xl" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{uniName(picked)}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    {picked.flag} {[picked.city, tx(picked.country)].filter(Boolean).join(', ')}
                  </p>
                </div>
              </div>
              {pickedWorld && (
                <div className="flex gap-2.5 rounded-xl border border-[var(--line)] p-3.5 text-sm text-slate-700 dark:text-zinc-200 leading-relaxed">
                  <Info className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p>{t(pickedWorld.manual ? 'pick.manual.note' : 'uni.world.note')}</p>
                    {pickedWorld.web && (
                      <a href={pickedWorld.web} target="_blank" rel="noreferrer" className="ar-link text-xs mt-2 min-h-8 break-all">
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" /> {t('uni.world.site')}: {siteHost(pickedWorld)}
                      </a>
                    )}
                  </div>
                </div>
              )}
              <Field label={t('uni.add.program')} hint={t('uni.add.programHint')} optional>
                <select value={program} onChange={(e) => setProgram(e.target.value)} className="ar-input">
                  <option value="">{t('uni.add.programAny')}</option>
                  {picked.flagshipPrograms.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                  <option value="__other">{t('uni.add.programOther')}</option>
                </select>
                {program === '__other' && <TextInput value={customProgram} onChange={setCustomProgram} placeholder={t('uni.add.programOtherPh')} />}
              </Field>
              <Field label={t('fact.targetYear')}>
                <Chips options={admissionYears(defaultYear)} value={year} onChange={setYear} label={(y) => y} />
              </Field>
            </div>
            <div className="shrink-0 px-4 sm:px-5 py-3.5 border-t border-[var(--line)] bg-[var(--surface-raised)]">
              <button type="button" onClick={add} className="ar-btn ar-btn-primary ar-btn-lg w-full">
                {t('uni.add.confirm')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
