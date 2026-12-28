// The platform dictionaries (errors, password reset, security, subject test, admin panel) must stay complete in
// all three languages: the same keys, the same {placeholders}, and no Cyrillic left in the English file. A missing
// key would otherwise show the raw key or fall back to Russian (or to run-time machine translation) in KK/EN.
// Node runs the .ts dictionaries directly (type stripping, Node 22.18+ / 23.6+).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_RU } from '../../src/i18n/translations.platform.ts';
import { PLATFORM_EN } from '../../src/i18n/translations.platform.en.ts';
import { PLATFORM_KK } from '../../src/i18n/translations.platform.kk.ts';
import { CATALOG_RU } from '../../src/i18n/translations.catalog.ts';
import { CATALOG_EN } from '../../src/i18n/translations.catalog.en.ts';
import { CATALOG_KK } from '../../src/i18n/translations.catalog.kk.ts';
import { SECURITY_EVENT_TYPES } from '../services/security.service.js';
import { formatKazakh } from '../../src/lib/kazakhDate.ts';

const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('platform dictionaries have the same keys in ru, en and kk', () => {
  const ru = Object.keys(PLATFORM_RU).sort();
  assert.deepEqual(Object.keys(PLATFORM_EN).sort(), ru);
  assert.deepEqual(Object.keys(PLATFORM_KK).sort(), ru);
});

test('every translation keeps the placeholders of the Russian string', () => {
  for (const [key, text] of Object.entries(PLATFORM_RU)) {
    assert.equal(placeholders(PLATFORM_EN[key]), placeholders(text), `en ${key}`);
    assert.equal(placeholders(PLATFORM_KK[key]), placeholders(text), `kk ${key}`);
  }
});

test('the English dictionary has no Cyrillic left and no empty strings', () => {
  for (const [key, text] of Object.entries(PLATFORM_EN)) {
    assert.doesNotMatch(text, /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/, key);
    assert.ok(text.trim(), key);
  }
  for (const [key, text] of Object.entries(PLATFORM_KK)) assert.ok(text.trim(), `kk ${key}`);
});

test('the catalogue dictionary (search, professions, plain wording) is complete in ru, en and kk', () => {
  const ru = Object.keys(CATALOG_RU).sort();
  assert.deepEqual(Object.keys(CATALOG_EN).sort(), ru);
  assert.deepEqual(Object.keys(CATALOG_KK).sort(), ru);
  for (const [key, text] of Object.entries(CATALOG_RU)) {
    assert.equal(placeholders(CATALOG_EN[key]), placeholders(text), `en ${key}`);
    assert.equal(placeholders(CATALOG_KK[key]), placeholders(text), `kk ${key}`);
    assert.doesNotMatch(CATALOG_EN[key], /[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]/, key);
    assert.ok(CATALOG_EN[key].trim() && CATALOG_KK[key].trim(), key);
  }
});

test('every security event type the server logs has a name in the admin panel', () => {
  for (const type of SECURITY_EVENT_TYPES) assert.ok(PLATFORM_RU[`admin.sec.${type}`], type);
});

test('Kazakh dates are built in the CLDR order when the engine has no Kazakh month names', () => {
  const d = new Date(Date.UTC(2026, 10, 9, 10, 4));
  assert.equal(formatKazakh(d, { year: true, month: true, day: true, utc: true }), '2026 ж. 9 қараша');
  assert.equal(formatKazakh(d, { day: true, month: true, time: true, utc: true }), '9 қараша, 10:04');
  assert.equal(formatKazakh(d, { year: true, month: true, utc: true }), '2026 ж. қараша');
  assert.equal(formatKazakh(new Date(Date.UTC(2026, 0, 31)), { day: true, month: true, utc: true }), '31 қаңтар');
});
