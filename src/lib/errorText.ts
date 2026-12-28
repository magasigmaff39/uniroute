// One place that turns an API error into a sentence in the interface language. The server answers with a
// machine-readable code and a Russian message; for the codes below the interface shows its own translation, so a
// Kazakh or English page never shows a Russian sentence. An unknown code falls back to the server's message in the
// Russian interface and to a general message in the others.
import type { AppLanguage } from '../types';
import { ApiError } from './api';
import { formatKazakh, kazakhIntlWorks } from './kazakhDate';

type T = (key: string, vars?: Record<string, string | number>) => string;

const CODE_KEYS: Record<string, string> = {
  NETWORK: 'common.backendOffline',
  RATE_LIMITED: 'err.rateLimited',
  INVALID_CREDENTIALS: 'err.invalidCredentials',
  WRONG_PASSWORD: 'err.wrongPassword',
  LOGIN_LOCKED: 'err.loginLocked',
  ACCOUNT_BLOCKED: 'err.accountBlocked',
  EMAIL_TAKEN: 'err.emailTaken',
  WEAK_PASSWORD: 'err.weakPassword',
  UNAUTHORIZED: 'err.unauthorized',
  FORBIDDEN: 'err.forbidden',
  ADMIN_ONLY: 'err.adminOnly',
  PAYLOAD_TOO_LARGE: 'err.tooLarge',
  FILE_TOO_LARGE: 'err.tooLarge',
  BAD_JSON: 'err.badRequest',
  VALIDATION: 'err.badRequest',
  INTERNAL: 'err.internal',
  UPSTREAM_ERROR: 'err.upstream',
  AI_QUOTA: 'err.aiQuota',
  AI_THROTTLED: 'err.aiThrottled',
  AI_DISABLED: 'err.aiDisabled',
  AI_NOT_CONFIGURED: 'err.aiNotConfigured',
  AI_BLOCKED: 'err.aiBlocked',
  OTP_FORMAT: 'err.codeFormat',
  OTP_MISSING: 'err.codeExpired',
  OTP_EXPIRED: 'err.codeExpired',
  OTP_LOCKED: 'err.codeExpired',
  OTP_INVALID: 'err.codeInvalid',
  OTP_REQUIRED: 'err.otpRequired',
  RESET_INVALID: 'err.codeInvalid',
  RESET_EXPIRED: 'err.codeExpired',
  TEST_NO_SUBJECTS: 'err.testNoSubjects',
  TEST_TOO_MANY_SUBJECTS: 'err.testTooMany',
  TEST_EXPIRED: 'err.testExpired',
  TEST_NOT_FOUND: 'err.testExpired',
  TEST_EMPTY: 'err.testEmpty',
};

/** Minutes, date or reason that some errors carry in `details`. */
function varsOf(err: ApiError, lang: AppLanguage): Record<string, string | number> {
  const d = (err.details || {}) as { retryAfterMinutes?: number; until?: string | null; reason?: string | null };
  const untilDate = d.until ? new Date(d.until) : null;
  const until = !untilDate
    ? ''
    : lang === 'kk' && !kazakhIntlWorks()
      ? formatKazakh(untilDate, { year: true, month: true, day: true, time: true })
      : untilDate.toLocaleString(lang === 'kk' ? 'kk-KZ' : lang === 'en' ? 'en-GB' : 'ru-RU', { dateStyle: 'medium', timeStyle: 'short' });
  return { minutes: d.retryAfterMinutes ?? '', until, reason: d.reason || '' };
}

/** The interface language as the i18n provider set it on <html lang>, for helpers that have no hook. */
export function currentLanguage(): AppLanguage {
  const l = typeof document !== 'undefined' ? document.documentElement.lang : 'ru';
  return l === 'kk' || l === 'en' ? l : 'ru';
}

export function errorText(err: unknown, t: T, lang: AppLanguage, fallback?: string): string {
  if (err instanceof ApiError) {
    const key = CODE_KEYS[err.code];
    if (key) {
      const vars = varsOf(err, lang);
      if (err.code === 'ACCOUNT_BLOCKED') {
        // The reason an admin chose to show the person (optional) follows the sentence.
        const text = t(vars.until ? 'err.accountBlockedUntil' : 'err.accountBlocked', vars);
        return vars.reason ? `${text} ${t('err.blockReason', vars)}` : text;
      }
      return t(key, vars);
    }
    if (lang === 'ru' && err.message) return err.message;
    return fallback || t('common.error');
  }
  if (lang === 'ru' && err instanceof Error && err.message) return err.message;
  return fallback || t('common.error');
}
