// «Забыли пароль?»: a code to the e-mail, then the code with a new password. The server answers the first step the
// same way whether or not the address has an account, so the form never says «no such account».
import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, Check, KeyRound, Loader2, Mail } from 'lucide-react';
import { authApi } from '../../lib/api';
import { errorText } from '../../lib/errorText';
import { useI18n } from '../../i18n/I18nContext';
import { PasswordInput } from './PasswordInput';

export const MIN_PASSWORD = 8;

export const PasswordReset: React.FC<{ initialEmail: string; onDone: (email: string) => void; onCancel: () => void }> = ({ initialEmail, onDone, onCancel }) => {
  const { t, lang } = useI18n();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(t('auth.err.email'));
    setBusy(true);
    try {
      const res = await authApi.requestPasswordReset(email.trim().toLowerCase());
      setDevCode(res.devCode || null);
      setStep('code');
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(false);
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) return setError(t('auth.err.code6'));
    if (password.length < MIN_PASSWORD) return setError(t('auth.err.password'));
    if (password !== confirm) return setError(t('auth.err.mismatch'));
    setBusy(true);
    try {
      await authApi.confirmPasswordReset(email.trim().toLowerCase(), code.trim(), password);
      onDone(email.trim().toLowerCase());
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <button type="button" onClick={onCancel} className="ar-link text-sm min-h-9">
        <ArrowLeft className="w-4 h-4" /> {t('auth.reset.back')}
      </button>
      {error && (
        <p role="alert" className="ar-notice ar-notice-error animate-fadeIn">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </p>
      )}
      {step === 'email' ? (
        <form onSubmit={send} className="space-y-4" noValidate>
          <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">{t('auth.reset.lead')}</p>
          <div>
            <label htmlFor="reset-email" className="ar-label">
              {t('auth.email')}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input id="reset-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className="ar-input pl-10" />
            </div>
          </div>
          <button type="submit" disabled={busy} aria-busy={busy || undefined} className="ar-btn ar-btn-primary w-full">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />} {t('auth.reset.send')}
          </button>
        </form>
      ) : (
        <form onSubmit={confirmReset} className="space-y-4" noValidate>
          <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">{t('auth.reset.sent', { email: email.trim() })}</p>
          {devCode && <p className="ar-notice text-xs">{t('auth.reset.devCode', { code: devCode })}</p>}
          <div>
            <label htmlFor="reset-code" className="ar-label">
              {t('auth.reset.code')}
            </label>
            <input id="reset-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="ar-input font-mono tracking-[0.4em] text-center text-lg" />
          </div>
          <div>
            <label htmlFor="reset-pass" className="ar-label">
              {t('auth.reset.newPassword')}
            </label>
            <PasswordInput id="reset-pass" value={password} onChange={setPassword} placeholder={t('auth.passwordHint')} autoComplete="new-password" showLabel={t('auth.showPassword')} hideLabel={t('auth.hidePassword')} />
          </div>
          <div>
            <label htmlFor="reset-confirm" className="ar-label">
              {t('auth.reset.repeat')}
            </label>
            <PasswordInput id="reset-confirm" value={confirm} onChange={setConfirm} placeholder={t('auth.reset.repeat')} autoComplete="new-password" showLabel={t('auth.showPassword')} hideLabel={t('auth.hidePassword')} />
          </div>
          <button type="submit" disabled={busy} aria-busy={busy || undefined} className="ar-btn ar-btn-primary w-full">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} {t('auth.reset.save')}
          </button>
          <button type="button" onClick={() => setStep('email')} className="ar-btn ar-btn-quiet ar-btn-sm w-full">
            {t('auth.reset.resend')}
          </button>
        </form>
      )}
    </div>
  );
};
