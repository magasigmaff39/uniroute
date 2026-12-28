// Readable labels of «Мой путь»: decision values as a person reads them and yearly cost ranges.
// Kept apart from the components so fast refresh keeps working on the component files.
import { nameLanguage, uniShort } from '../../utils/uniName';
import { budgetLabel } from '../../utils/money';
import { directionValueText, untLines } from '../../utils/direction';
import type { ApplicantProfile, RouteDecisionId } from '../../types';
import { UNIVERSITY_BY_ID } from '../../data/universities';
import { UNT_SUBJECTS, parseWhere } from '../../utils/route';

type T = (key: string, vars?: Record<string, string | number>) => string;

/** A decision value as a person reads it. */
export function decisionLabel(decision: RouteDecisionId, value: string, t: T): string {
  if (!value) return t('route.none');
  switch (decision) {
    case 'step':
      return t(`route.step.${value}`);
    case 'where': {
      const { mode, countries, regions } = parseWhere(value);
      const places = countries.length ? countries.map((c) => t(c)) : regions.map((r) => t(`region.${r}`));
      return places.length ? `${t(`route.where.${mode}`)}: ${places.join(', ')}` : t(`route.where.${mode}`);
    }
    case 'funding':
      return budgetLabel(value, t);
    case 'major':
      // Professions and spheres by name; a value kept from before the catalogue names its broad majors.
      if (value.includes('|')) return directionValueText(value, nameLanguage()) || t('route.none');
      return value
        .split(',')
        .filter(Boolean)
        .map((m) => t(`quick.major.${m}`))
        .join(', ');
    case 'primary':
      return uniShort(UNIVERSITY_BY_ID.get(value)) || value;
  }
}

const money = (n: number, lang: string) => `$${Math.round(n).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU')}`;

/** «$3 000 – $7 000» (or one sum when the range is a single value). */
export const costText = (range: [number, number] | null, t: T, lang: string) =>
  !range ? t('route.none') : range[0] === range[1] ? money(range[0], lang) : `${money(range[0], lang)} – ${money(range[1], lang)}`;

/**
 * The profile subjects of the ЕНТ for this applicant, one line per pair: by the chosen professions, and for a
 * profile with only broad majors — the usual pairs of those majors.
 */
export function untList(profile: ApplicantProfile, lang: string, t: T): string[] {
  const lines = untLines(profile, lang);
  if (lines.length) return lines.map((l) => (l.pair ? (lines.length > 1 ? `${l.pair} — ${l.names}` : l.pair) : t('dir.unt.open', { name: l.names })));
  return Array.from(new Set((profile.targetMajors || []).map((m) => UNT_SUBJECTS[m]))).map((key) => t(key));
}
