// «Безопасность» in Settings: confirm the account's e-mail with a code, and change the password (which signs the
// account out on every device — the server revokes all sessions).
import React, { useState } from 'react';
import { BadgeCheck, KeyRound, Loader2, MailCheck, ShieldCheck } from 'lucide-react';
import type { UserAccount } from '../../lib/auth';
import { rememberUser } from '../../lib/auth';
import { authApi } from '../../lib/api';
import { errorText } from '../../lib/errorText';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { PasswordInput } from '../auth/PasswordInput';
import { MIN_PASSWORD } from '../auth/PasswordReset';

interface Props {
  user: UserAccount;
  onUserChange: (user: UserAccount) => void;
  onLogout: () => void;
}

export const AccountSecurity: React.FC<Props> = ({ user, onUserChange, onLogout }) => {
  const { t, lang } = useI18n();
  const { notify } = useToast();
  const [codeSent, setCodeSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | 'password' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const hasPassword = (user.providers || ['password']).includes('password');

  const send = async () => {
    setError(null);
    setBusy('send');
    try {
      const res = await authApi.sendVerifyEmail();
      if (res.alreadyVerified) {
        const me = await authApi.me();
        rememberUser(me.user);
        onUserChange(me.user);
        return;
      }
      setDevCode(res.devCode || null);
      setCodeSent(true);
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(null);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) return setError(t('auth.err.code6'));
    setBusy('verify');
    try {
      const res = await authApi.verifyEmail(code.trim());
      rememberUser(res.user);
      onUserChange(res.user);
      setCodeSent(false);
      setCode('');
      notify(t('settings.security.verified'), 'success');
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(null);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (next.length < MIN_PASSWORD) return setError(t('auth.err.password'));
    if (next !== repeat) return setError(t('auth.err.mismatch'));
    setBusy('password');
    try {
      await authApi.changePassword(current, next);
      notify(t('settings.security.passwordChanged'), 'success');
      onLogout();
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="ar-card px-4 sm:px-6 pt-5 pb-5 min-w-0 space-y-5">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2.5">
        <span className="ar-icon-tile w-8 h-8">
          <ShieldCheck className="w-4 h-4" />
        </span>
        {t('settings.security')}
      </h2>
      {error && (
        <p role="alert" className="ar-notice ar-notice-error">
          {error}
        </p>
      )}

      <div className="space-y-2.5">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('settings.security.email')}</p>
        {user.isEmailVerified ? (
          <p className="text-sm text-slate-600 dark:text-zinc-300 inline-flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-[var(--tier-safety)]" /> {t('settings.security.emailVerified', { email: user.gmail })}
          </p>
        ) : (
          <>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('settings.security.emailHint', { email: user.gmail })}</p>
            {!codeSent ? (
              <button type="button" onClick={send} disabled={busy !== null} aria-busy={busy === 'send'} className="ar-btn ar-btn-secondary">
                {busy === 'send' ? <Loader2 className="w-4 h-4 animate-spin" /> : <MailCheck className="w-4 h-4" />} {t('settings.security.sendCode')}
              </button>
            ) : (
              <form onSubmit={verify} className="flex flex-col sm:flex-row gap-2 sm:items-end">
                <label className="flex-1 min-w-0">
                  <span className="ar-label">{t('auth.reset.code')}</span>
                  <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="ar-input font-mono tracking-[0.3em]" />
                </label>
                <button type="submit" disabled={busy !== null} aria-busy={busy === 'verify'} className="ar-btn ar-btn-primary !min-h-11">
                  {busy === 'verify' && <Loader2 className="w-4 h-4 animate-spin" />} {t('settings.security.confirm')}
                </button>
              </form>
            )}
            {devCode && <p className="ar-notice text-xs">{t('auth.reset.devCode', { code: devCode })}</p>}
          </>
        )}
      </div>

      <form onSubmit={changePassword} className="space-y-2.5 border-t border-[var(--line)] pt-5">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{hasPassword ? t('settings.security.password') : t('settings.security.setPassword')}</p>
        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('settings.security.passwordHint')}</p>
        {hasPassword && (
          <PasswordInput value={current} onChange={setCurrent} placeholder={t('settings.security.current')} autoComplete="current-password" showLabel={t('auth.showPassword')} hideLabel={t('auth.hidePassword')} />
        )}
        <PasswordInput value={next} onChange={setNext} placeholder={t('auth.reset.newPassword')} autoComplete="new-password" showLabel={t('auth.showPassword')} hideLabel={t('auth.hidePassword')} />
        <PasswordInput value={repeat} onChange={setRepeat} placeholder={t('auth.reset.repeat')} autoComplete="new-password" showLabel={t('auth.showPassword')} hideLabel={t('auth.hidePassword')} />
        <button type="submit" disabled={busy !== null || !next} aria-busy={busy === 'password'} className="ar-btn ar-btn-secondary">
          {busy === 'password' ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />} {t('settings.security.change')}
        </button>
      </form>
    </section>
  );
};
