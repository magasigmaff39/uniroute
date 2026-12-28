// Kazakh dates that do not depend on the engine's locale data. Browsers with full ICU (Chrome, Safari, Firefox)
// format kk-KZ themselves; trimmed builds (Electron shells, some WebViews) have no Kazakh month names and print
// «2026 M11 9». There the interface builds the date from the parts it asked for, in the CLDR order for Kazakh:
// «2026 ж. 9 қараша, 15:04».
const MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

let intlWorks: boolean | null = null;

/** Whether this engine knows Kazakh month names (checked once). */
export function kazakhIntlWorks(): boolean {
  if (intlWorks === null) {
    try {
      intlWorks = !/M\d/.test(new Intl.DateTimeFormat('kk-KZ', { month: 'long' }).format(new Date(Date.UTC(2026, 10, 9))));
    } catch {
      intlWorks = false;
    }
  }
  return intlWorks;
}

export interface KazakhParts {
  year?: boolean;
  month?: boolean;
  day?: boolean;
  time?: boolean;
  /** Read the parts in UTC (calendar dates stored as YYYY-MM-DD) instead of the viewer's time zone */
  utc?: boolean;
}

export function formatKazakh(date: Date, parts: KazakhParts): string {
  const get = (utc: () => number, local: () => number) => (parts.utc ? utc() : local());
  const y = get(() => date.getUTCFullYear(), () => date.getFullYear());
  const m = get(() => date.getUTCMonth(), () => date.getMonth());
  const d = get(() => date.getUTCDate(), () => date.getDate());
  const text = [parts.year ? `${y} ж.` : '', parts.day ? String(d) : '', parts.month ? MONTHS[m] : ''].filter(Boolean).join(' ');
  if (!parts.time) return text;
  const hh = String(get(() => date.getUTCHours(), () => date.getHours())).padStart(2, '0');
  const mm = String(get(() => date.getUTCMinutes(), () => date.getMinutes())).padStart(2, '0');
  return text ? `${text}, ${hh}:${mm}` : `${hh}:${mm}`;
}
