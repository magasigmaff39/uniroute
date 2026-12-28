// Outbound email through Gmail SMTP (nodemailer). Falls back gracefully when SMTP is not configured:
// callers receive `{ delivered: false, reason }` instead of an exception so the UX can degrade cleanly.
import nodemailer from 'nodemailer';
import { needsLanguageCertificate } from '../../shared/logic/chance.js';
import { config } from '../config.js';

let transporter = null;
let verified = null; // null = not checked yet, true/false afterwards

export function isMailConfigured() {
  return Boolean(config.smtp.user && config.smtp.pass);
}

function getTransporter() {
  if (!isMailConfigured()) return null;
  if (!transporter) {
    const isGmail = config.smtp.host === 'smtp.gmail.com';
    const transportOptions = isGmail
      ? {
          service: 'gmail',
          auth: { user: config.smtp.user, pass: config.smtp.pass },
          connectionTimeout: 15_000,
        }
      : {
          host: config.smtp.host,
          port: config.smtp.port,
          secure: config.smtp.port === 465,
          auth: { user: config.smtp.user, pass: config.smtp.pass },
          connectionTimeout: 15_000,
          greetingTimeout: 15_000,
          socketTimeout: 25_000,
        };
    transporter = nodemailer.createTransport(transportOptions);
  }
  return transporter;
}

/** Verify SMTP credentials once at startup (non-fatal). */
export async function verifyMailTransport() {
  const t = getTransporter();
  if (!t) {
    verified = false;
    console.log('[mail] SMTP не настроен (GMAIL_USER / GMAIL_APP_PASSWORD пустые) — письма не отправляются, OTP в dev-режиме');
    return false;
  }
  try {
    await t.verify();
    verified = true;
    console.log(`[mail] SMTP готов: ${config.smtp.host}:${config.smtp.port} как ${config.smtp.user}`);
  } catch (err) {
    verified = false;
    console.warn(`[mail] SMTP недоступен (${err.message}) — переключаюсь на dev-режим OTP`);
  }
  return verified;
}

export function mailStatus() {
  return { configured: isMailConfigured(), verified: verified === true, user: isMailConfigured() ? config.smtp.user : null };
}

/**
 * @returns {Promise<{delivered: boolean, messageId?: string, reason?: string}>}
 */
export async function sendMail({ to, subject, html, text }) {
  const t = getTransporter();
  if (!t) return { delivered: false, reason: 'SMTP не настроен' };
  try {
    const info = await t.sendMail({ from: `"${config.smtp.from}" <${config.smtp.user}>`, to, subject, html, text });
    return { delivered: true, messageId: info.messageId };
  } catch (err) {
    console.warn(`[mail] Ошибка отправки на ${to}: ${err.message}`);
    return { delivered: false, reason: err.message };
  }
}

// ---------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------

const SHELL_TEXT = {
  ru: { tagline: 'НАВИГАЦИЯ В ОБРАЗОВАНИИ', footer: 'Индивидуальная стратегия поступления' },
  kk: { tagline: 'БІЛІМ НАВИГАЦИЯСЫ', footer: 'Түсудің жеке стратегиясы' },
  en: { tagline: 'EDUCATION NAVIGATION', footer: 'A personal admission strategy' },
};

const shell = (title, body, lang = 'ru') => {
  const s = SHELL_TEXT[lang] || SHELL_TEXT.ru;
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"></head>
<body style="background:#09090b;color:#fff;font-family:-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:40px 20px;">
  <div style="max-width:520px;margin:0 auto;background:#000;border:1px solid #27272a;border-radius:20px;padding:36px;">
    <div style="font-size:20px;font-weight:900;letter-spacing:2px;margin-bottom:24px;border-bottom:1px solid #18181b;padding-bottom:20px;">UNIROUTE
      <span style="font-size:11px;color:#a1a1aa;font-weight:500;margin-left:8px;">• ${s.tagline}</span></div>
    <h1 style="font-size:18px;font-weight:700;margin:0 0 14px;">${title}</h1>
    ${body}
    <div style="font-size:11px;color:#52525b;border-top:1px solid #18181b;padding-top:20px;margin-top:28px;">UniRoute © 2026 • ${s.footer}</div>
  </div></body></html>`;
};

/** Texts of the one-time-code e-mails, in the recipient's language. */
const CODE_MAIL = {
  verify: {
    ru: { subject: 'Код подтверждения UniRoute: {code}', title: 'Подтверждение адреса', hello: 'Здравствуйте', lead: 'Ваш 6-значный код для подтверждения адреса в UniRoute:', ttl: 'Срок действия кода — {ttl} минут.', ignore: 'Если вы не запрашивали код, просто проигнорируйте это письмо.' },
    kk: { subject: 'UniRoute растау коды: {code}', title: 'Мекенжайды растау', hello: 'Сәлеметсіз бе', lead: 'UniRoute-та мекенжайды растауға арналған 6 таңбалы кодыңыз:', ttl: 'Кодтың жарамдылық мерзімі — {ttl} минут.', ignore: 'Егер сіз код сұрамаған болсаңыз, бұл хатты елемеңіз.' },
    en: { subject: 'Your UniRoute confirmation code: {code}', title: 'Confirm your address', hello: 'Hello', lead: 'Your 6-digit code to confirm your address on UniRoute:', ttl: 'The code is valid for {ttl} minutes.', ignore: 'If you did not ask for a code, just ignore this e-mail.' },
  },
  reset: {
    ru: { subject: 'Сброс пароля UniRoute: код {code}', title: 'Сброс пароля', hello: 'Здравствуйте', lead: 'Для вашего аккаунта UniRoute запрошен сброс пароля. Ваш код:', ttl: 'Код действует {ttl} минут.', ignore: 'Если это были не вы, ничего не делайте: пароль останется прежним.' },
    kk: { subject: 'UniRoute құпиясөзін қалпына келтіру: код {code}', title: 'Құпиясөзді қалпына келтіру', hello: 'Сәлеметсіз бе', lead: 'UniRoute аккаунтыңыздың құпиясөзін қалпына келтіру сұралды. Сіздің кодыңыз:', ttl: 'Код {ttl} минут жарамды.', ignore: 'Егер бұл сіз болмасаңыз, ештеңе істемеңіз: құпиясөз бұрынғыдай қалады.' },
    en: { subject: 'UniRoute password reset: code {code}', title: 'Password reset', hello: 'Hello', lead: 'A password reset was requested for your UniRoute account. Your code:', ttl: 'The code is valid for {ttl} minutes.', ignore: 'If it was not you, do nothing: your password stays the same.' },
  },
};

/** A one-time-code e-mail («verify» — confirm the address, «reset» — reset the password) in ru, kk or en. */
export function codeMail(kind, { name, code, ttlMinutes, lang = 'ru' }) {
  const l = ['ru', 'kk', 'en'].includes(lang) ? lang : 'ru';
  const m = CODE_MAIL[kind][l];
  const fill = (s) => s.replace('{code}', code).replace('{ttl}', String(ttlMinutes));
  const html = shell(
    m.title,
    `<p style="font-size:14px;line-height:1.6;color:#a1a1aa;">${m.hello}, <strong style="color:#fff;">${escapeHtml(name)}</strong>!<br>${m.lead}</p>
     <div style="background:#09090b;border:1px solid #3f3f46;border-radius:14px;padding:24px;text-align:center;margin:26px 0;">
       <div style="font-size:38px;font-weight:800;letter-spacing:10px;font-family:Courier New,monospace;">${code}</div></div>
     <p style="font-size:12px;color:#71717a;">${fill(m.ttl)}</p>
     <p style="font-size:12px;color:#71717a;">${m.ignore}</p>`,
    l,
  );
  return { subject: fill(m.subject), html, text: `${m.lead} ${code}. ${fill(m.ttl)} ${m.ignore}` };
}

export function roadmapTemplate({ recipientName, score, matchedUnis = [], roadmap = [] }) {
  const unis = matchedUnis
    .slice(0, 4)
    .map(
      (u) => `<div style="border-bottom:1px solid #27272a;padding:12px 0;">
        <strong style="font-size:13px;">${escapeHtml(u.name)}</strong> <span style="color:#a1a1aa;">(${escapeHtml(u.city)}, ${escapeHtml(u.country)})</span><br>
        <span style="font-size:11px;color:#10b981;font-weight:600;">${u.hasFullGrantOrScholarship ? 'Доступно 100% финансирование' : 'Платное обучение / частичные стипендии'}</span><br>
        <span style="font-size:11px;color:#a1a1aa;">Срок подачи: ${escapeHtml(u.regularDeadline)}${u.minIelts && needsLanguageCertificate(u) ? ` • IELTS ${u.minIelts}+` : u.minUnt ? ` • ЕНТ ${u.minUnt}+` : ''}</span></div>`,
    )
    .join('');
  const steps = roadmap
    .slice(0, 5)
    .map((s) => `<div style="padding:6px 0;border-bottom:1px solid #27272a;font-size:12px;color:#a1a1aa;"><strong style="color:#fff;">${escapeHtml(s.title)}</strong> — ${escapeHtml(s.targetDate)}</div>`)
    .join('');
  return shell(
    `Маршрутная карта: ${escapeHtml(recipientName)}`,
    `<p style="font-size:13px;color:#a1a1aa;">Индекс готовности: <strong style="color:#fff;">${score}%</strong></p>
     <div style="background:#121216;border:1px solid #27272a;border-radius:12px;padding:16px;margin-bottom:16px;"><h3 style="margin:0 0 8px;font-size:14px;">🏛️ Рекомендованные университеты</h3>${unis}</div>
     <div style="background:#121216;border:1px solid #27272a;border-radius:12px;padding:16px;"><h3 style="margin:0 0 8px;font-size:14px;">📅 Контрольные этапы</h3>${steps}</div>`,
  );
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
