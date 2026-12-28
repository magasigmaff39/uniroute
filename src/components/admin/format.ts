// Number and date formatting of the admin panel, in the interface language.
import { localeOf } from '../planner/ui';
import { formatKazakh, kazakhIntlWorks } from '../../lib/kazakhDate';

/** Figures: in full under 10 000 (1 284), compact above (12,9 тыс.). */
export function formatCount(n: number, lang: string) {
  try {
    return new Intl.NumberFormat(localeOf(lang), Math.abs(n) >= 10_000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }).format(n);
  } catch {
    return String(n);
  }
}

/** Date and time of an event, in the viewer's time zone. */
export function formatDateTime(iso: string | null | undefined, lang: string) {
  if (!iso) return '—';
  if (lang === 'kk' && !kazakhIntlWorks()) return formatKazakh(new Date(iso), { day: true, month: true, time: true });
  try {
    return new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

/** «12 мин», «3 ч 5 мин», «2 д 4 ч» — for uptime and block durations. */
export function formatDuration(totalSeconds: number, t: (key: string, vars?: Record<string, string | number>) => string) {
  const s = Math.max(0, Math.round(totalSeconds));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3_600);
  const m = Math.floor((s % 3_600) / 60);
  if (d) return t('admin.dur.dh', { d, h });
  if (h) return t('admin.dur.hm', { h, m });
  return t('admin.dur.m', { m: Math.max(m, s ? 1 : 0) });
}
