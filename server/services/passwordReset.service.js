// Password reset by a one-time code sent to the account's e-mail. The answer to a request never says whether an
// account exists. The code is hashed at rest, valid 15 minutes, five wrong tries burn it. A successful reset sets
// the new password, signs the account out everywhere and lifts a sign-in lock left by failed attempts.
import crypto from 'node:crypto';
import { getStore, nowIso } from '../db/store.js';
import { config } from '../config.js';
import { badRequest } from '../utils/errors.js';
import { codeMail, sendMail } from './mail.service.js';
import { findUserByEmail, hashPassword, destroyAllSessions, MIN_PASSWORD } from './auth.service.js';
import { clearLoginLock, logSecurityEvent } from './security.service.js';

const TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const idOf = (email) => crypto.createHash('sha256').update(`reset:${String(email).toLowerCase()}`).digest('hex').slice(0, 40);
const hashCode = (email, code) => crypto.createHash('sha256').update(`${String(email).toLowerCase()}:reset:${code}`).digest('hex');

export async function requestPasswordReset(email, lang = 'ru') {
  email = String(email).toLowerCase();
  const answer = { success: true, ttlMinutes: TTL_MINUTES };
  const user = await findUserByEmail(email);
  if (!user) {
    await logSecurityEvent('password_reset_requested', { severity: 'info', email, result: 'unknown_email' });
    return answer;
  }
  const store = await getStore();
  const previous = await store.get('password_resets', idOf(email));
  if (previous && Date.parse(previous.createdAt) > Date.now() - RESEND_SECONDS * 1000) return answer;

  const code = crypto.randomInt(100000, 999999).toString();
  await store.set('password_resets', idOf(email), {
    email,
    userId: user.id,
    codeHash: hashCode(email, code),
    attempts: 0,
    createdAt: nowIso(),
    expiresAt: new Date(Date.now() + TTL_MINUTES * 60_000).toISOString(),
  });
  const mail = await sendMail({ to: email, ...codeMail('reset', { name: user.firstName || '', code, ttlMinutes: TTL_MINUTES, lang: user.preferredLanguage || lang }) });
  await logSecurityEvent('password_reset_requested', { severity: 'info', userId: user.id, email, result: mail.delivered ? 'sent' : 'not_delivered' });
  // Laptop without a mail server: the code is shown in development only, never in production.
  if (!mail.delivered && config.otp.devMode) return { ...answer, devCode: code };
  return answer;
}

export async function confirmPasswordReset(email, code, newPassword) {
  email = String(email).toLowerCase();
  const clean = String(code || '').trim();
  if (!/^\d{6}$/.test(clean)) throw badRequest('Код должен состоять из 6 цифр', 'OTP_FORMAT');
  if (!newPassword || String(newPassword).length < MIN_PASSWORD) throw badRequest(`Пароль должен содержать не менее ${MIN_PASSWORD} символов`, 'WEAK_PASSWORD');
  if (String(newPassword).length > 128) throw badRequest('Пароль слишком длинный', 'WEAK_PASSWORD');

  const store = await getStore();
  const id = idOf(email);
  const row = await store.get('password_resets', id);
  if (!row) throw badRequest('Код не найден или устарел. Запросите новый код.', 'RESET_INVALID');
  if (Date.parse(row.expiresAt) < Date.now() || row.attempts >= MAX_ATTEMPTS) {
    await store.remove('password_resets', id);
    throw badRequest('Код устарел. Запросите новый код.', 'RESET_EXPIRED');
  }
  const ok = crypto.timingSafeEqual(Buffer.from(row.codeHash, 'hex'), Buffer.from(hashCode(email, clean), 'hex'));
  if (!ok) {
    await store.update('password_resets', id, { attempts: row.attempts + 1 });
    await logSecurityEvent('password_reset_failed', { severity: 'warning', userId: row.userId, email, detail: { attempt: row.attempts + 1 }, result: 'rejected' });
    throw badRequest('Неверный код', 'RESET_INVALID');
  }
  const user = await findUserByEmail(email);
  if (!user) throw badRequest('Код не найден или устарел. Запросите новый код.', 'RESET_INVALID');
  const { hash, salt } = hashPassword(String(newPassword));
  await store.update('users', user.id, {
    passwordHash: hash,
    passwordSalt: salt,
    providers: Array.from(new Set([...(user.providers || []), 'password'])),
    // Receiving the code proves the address belongs to its owner.
    isEmailVerified: true,
  });
  await store.remove('password_resets', id);
  await destroyAllSessions(user.id);
  // A lock from failed sign-ins would otherwise keep the owner out after the reset.
  await clearLoginLock(email);
  await logSecurityEvent('password_reset_done', { severity: 'warning', userId: user.id, email, result: 'sessions_revoked' });
  return { success: true };
}
