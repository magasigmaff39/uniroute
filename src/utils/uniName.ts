// How an institution is called on the screen. The base keeps `name` in English and `nativeName` in the language of
// the country; people in Kazakhstan know their universities by the Russian or Kazakh name and by the everyday short
// one («КазНУ», «ЕНУ», «Политех»). Every place that shows an institution goes through these two functions.
import type { AppLanguage, University } from '../types';

type Named = Pick<University, 'name'> & Partial<Pick<University, 'shortName' | 'nativeName' | 'ruName' | 'ruShort' | 'region'>>;

let current: AppLanguage = 'ru';

/** Called by the language provider: the names follow the language of the interface. */
export function setNameLanguage(lang: AppLanguage): void {
  current = lang;
}

/** The language of the interface, for code outside React (labels built in plain functions). */
export function nameLanguage(): AppLanguage {
  return current;
}

/** The full name: Russian in the Russian interface, Kazakh for Kazakhstan's institutions in the Kazakh one, English otherwise. */
export function uniName(u: Named | null | undefined, lang: AppLanguage = current): string {
  if (!u) return '';
  if (lang === 'ru') return u.ruName || u.name;
  if (lang === 'kk' && u.region === 'kazakhstan') return u.nativeName || u.ruName || u.name;
  return u.name;
}

/** The short everyday name («КазНУ им. аль-Фараби», «НИШ», «MIT»). */
export function uniShort(u: Named | null | undefined, lang: AppLanguage = current): string {
  if (!u) return '';
  if (lang === 'en') return u.shortName || u.name;
  return u.ruShort || u.shortName || u.ruName || u.name;
}

/** The second line under a name: the official name in the other language, when it says something new. */
export function uniAltName(u: Named | null | undefined, lang: AppLanguage = current): string {
  if (!u) return '';
  const shown = uniName(u, lang);
  const alt = lang === 'en' ? u.ruName || u.nativeName || '' : u.name;
  return alt && alt !== shown ? alt : '';
}
