// «Что вам интересно — кем хотите стать»: the choice of a direction in the applicant's own words. First the sphere
// (medicine, law, pedagogy, arts, skilled trades…), then — when the applicant already knows — the profession.
// The broad majors the matching engine needs are derived from the choice (shared/data/professions.js), so a future
// pharmacist, psychologist or cook no longer has to find themselves among «Computer Science & AI» and «Data Science».
import React, { useMemo, useState } from 'react';
import { Search, Check, X, ArrowRight } from 'lucide-react';
import type { ApplicantProfile } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { SPHERES, SPHERE_BY_ID, PROFESSION_BY_ID, UNT_PAIRS, majorsFor, pickText, professionsOf, searchProfessions, untFor, type Profession } from '../../../shared/data/professions.js';
import { directionOf } from '../../utils/direction';

export { directionOf, directionText } from '../../utils/direction';

const MAX_SPHERES = 3;
const MAX_PROFESSIONS = 6;

interface Props {
  value: ApplicantProfile;
  set: (patch: Partial<ApplicantProfile>) => void;
}

export const DirectionPicker: React.FC<Props> = ({ value: v, set }) => {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const { spheres, professions } = directionOf(v);
  // A school applicant chooses among everything; a college or a university applicant — among what is taught there.
  const track = v.targetTrack === 'college' || v.targetTrack === 'university' ? v.targetTrack : undefined;
  /** Is the profession taught where the applicant is going (a cook — at a college, a doctor — at a university)? */
  const fits = (p: Profession) => (track === 'college' ? Boolean(p.college || p.collegeOnly) : track === 'university' ? !p.collegeOnly : true);
  const chosen = professions.map((id) => PROFESSION_BY_ID.get(id)).filter((p): p is Profession => Boolean(p));
  // Chosen through the search but taught at the other kind of institution: said plainly, with a way to switch.
  const offTrack = chosen.filter((p) => !fits(p));
  // A cook next to a chemist: no single kind of institution teaches both, so the way out is to look at both kinds.
  const mixed = offTrack.length > 0 && chosen.some((p) => (track === 'university' ? !(p.college || p.collegeOnly) : Boolean(p.collegeOnly)));
  const visibleSpheres = SPHERES.filter((s) => spheres.includes(s.id) || professionsOf(s.id, track).length > 0);
  // The search knows every profession, whatever the track: «повар» is found even while a university is chosen.
  const found = useMemo(() => (query.trim().length >= 2 ? searchProfessions(query, { limit: 8 }) : []), [query]);

  const apply = (nextSpheres: string[], nextProfessions: string[]) => {
    set({ targetSpheres: nextSpheres, targetProfessions: nextProfessions, targetMajors: majorsFor({ spheres: nextSpheres, professions: nextProfessions }) });
  };

  const toggleSphere = (id: string) => {
    if (spheres.includes(id)) {
      apply(spheres.filter((x) => x !== id), professions.filter((pid) => PROFESSION_BY_ID.get(pid)!.sphere !== id));
    } else if (spheres.length < MAX_SPHERES) apply([...spheres, id], professions);
  };

  const toggleProfession = (p: Profession) => {
    if (professions.includes(p.id)) return apply(spheres, professions.filter((x) => x !== p.id));
    if (professions.length >= MAX_PROFESSIONS) return;
    // A profession found by the search brings its sphere along (replacing the oldest one when three are chosen).
    const nextSpheres = spheres.includes(p.sphere) ? spheres : [...spheres.slice(-(MAX_SPHERES - 1)), p.sphere];
    apply(nextSpheres, [...professions.filter((pid) => nextSpheres.includes(PROFESSION_BY_ID.get(pid)!.sphere)), p.id]);
  };

  const unt = untFor(professions);
  const showUnt = track !== 'college' && v.targetTrack !== 'school' && (unt.pairs.length > 0 || unt.open.length > 0);
  const chip = 'ar-chip min-h-10 px-3.5 text-sm';

  return (
    <div className="space-y-4">
      {/* Quick search: «врач», «юрист», «дизайнер» — straight to the profession */}
      <div>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('dir.search')} aria-label={t('dir.search')} className="ar-input !pl-10" />
        </div>
        {query.trim().length >= 2 && (
          <div className="mt-2.5 animate-fadeIn">
            {found.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {found.map((p) => (
                  <button key={p.id} type="button" aria-pressed={professions.includes(p.id)} onClick={() => toggleProfession(p)} className={chip}>
                    {pickText(p.name, lang)}
                    {!fits(p) && <span className="font-normal opacity-70"> · {t(track === 'university' ? 'dir.atCollege' : 'dir.atUniversity')}</span>}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">{t('dir.searchNothing')}</p>
            )}
          </div>
        )}
      </div>

      {/* A profession of the other kind of institution: one press moves the whole search there */}
      {offTrack.length > 0 && (
        <div className="ar-callout flex flex-col sm:flex-row sm:items-center gap-3 animate-fadeIn">
          <p className="flex-1 min-w-0 text-sm text-slate-700 dark:text-zinc-200 leading-relaxed">
            {t(track === 'university' ? 'dir.offTrack.college' : 'dir.offTrack.university', { names: offTrack.map((p) => `«${pickText(p.name, lang)}»`).join(', ') })}
          </p>
          <button type="button" onClick={() => set({ targetTrack: mixed ? 'all' : track === 'university' ? 'college' : 'university' })} className="ar-btn ar-btn-primary ar-btn-sm shrink-0 self-start sm:self-auto">
            {t(mixed ? 'dir.switch.both' : track === 'university' ? 'dir.switch.college' : 'dir.switch.university')} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Spheres */}
      <div>
        <p className="ar-micro text-slate-500 dark:text-zinc-400 mb-2">
          {t('dir.spheres')} · {t('dir.max', { n: MAX_SPHERES })}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {visibleSpheres.map((s) => {
            const on = spheres.includes(s.id);
            const locked = !on && spheres.length >= MAX_SPHERES;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                disabled={locked}
                onClick={() => toggleSphere(s.id)}
                className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-[border-color,background-color,box-shadow] duration-150 disabled:opacity-45 disabled:cursor-not-allowed ${
                  on ? 'border-[var(--brand)] shadow-[0_0_0_1px_var(--brand)]' : 'border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <span className={`mt-0.5 w-5 h-5 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${on ? 'bg-[var(--brand)] border-[var(--brand)] text-white' : 'border-[var(--line-strong)] text-transparent'}`}>
                  <Check className="w-3 h-3" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white leading-snug">{pickText(s.name, lang)}</span>
                  <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">{pickText(s.hint, lang)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Professions of the chosen spheres */}
      {spheres.map((id) => {
        const sphere = SPHERE_BY_ID.get(id);
        const list = professionsOf(id).filter((p) => fits(p) || professions.includes(p.id));
        if (!sphere || !list.length) return null;
        return (
          <div key={id} className="rounded-xl border border-[var(--line)] p-3.5 animate-fadeIn">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                {pickText(sphere.name, lang)}
                <span className="block sm:inline text-xs font-normal text-slate-500 dark:text-zinc-400 sm:ml-2">{t('dir.refine')}</span>
              </p>
              <button type="button" onClick={() => toggleSphere(id)} aria-label={`${t('pf.remove')} ${pickText(sphere.name, lang)}`} className="ar-btn ar-btn-icon !w-8 !h-8 !min-h-8 -mt-1 -mr-1 shrink-0">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2 mt-2.5">
              {list.map((p) => (
                <button key={p.id} type="button" aria-pressed={professions.includes(p.id)} onClick={() => toggleProfession(p)} className={chip}>
                  {pickText(p.name, lang)}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      {/* What it means for the national test — the question every applicant to Kazakhstan's universities asks first */}
      {showUnt && (
        <div className="ar-callout text-sm animate-fadeIn">
          <p className="font-semibold text-slate-900 dark:text-white">{t('dir.unt.title')}</p>
          <ul className="mt-1.5 space-y-1 text-slate-700 dark:text-zinc-200">
            {unt.pairs.map((x) => (
              <li key={x.key}>
                <span className="font-medium">{pickText(UNT_PAIRS[x.key], lang)}</span>
                <span className="text-slate-500 dark:text-zinc-400"> — {x.professions.map((p) => pickText(p.name, lang)).join('; ')}</span>
              </li>
            ))}
            {unt.open.map((p) => (
              <li key={p.id} className="text-slate-600 dark:text-zinc-300">
                {t('dir.unt.open', { name: pickText(p.name, lang) })}
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2 leading-relaxed">{t('route.unt.check')}</p>
        </div>
      )}
      {track === 'college' && spheres.length > 0 && <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('dir.college')}</p>}
    </div>
  );
};
