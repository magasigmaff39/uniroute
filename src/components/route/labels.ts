// Readable labels of «Мой путь»: decision values as a person reads them and yearly cost ranges.
// Kept apart from the components so fast refresh keeps working on the component files.
import type { RouteDecisionId } from '../../types';
import { UNIVERSITY_BY_ID } from '../../data/universities';
import { parseWhere } from '../../utils/route';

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
      return t(`quick.budget.${value}`);
    case 'major':
      return value
        .split(',')
        .filter(Boolean)
        .map((m) => t(`quick.major.${m}`))
        .join(', ');
    case 'primary':
      return UNIVERSITY_BY_ID.get(value)?.shortName || value;
  }
}

const money = (n: number, lang: string) => `$${Math.round(n).toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU')}`;

/** «$3 000 – $7 000» (or one sum when the range is a single value). */
export const costText = (range: [number, number] | null, t: T, lang: string) =>
  !range ? t('route.none') : range[0] === range[1] ? money(range[0], lang) : `${money(range[0], lang)} – ${money(range[1], lang)}`;
