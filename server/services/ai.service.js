// AI advisor. Gemini (large context) is the primary model, Groq the fallback. Every call is grounded in the
// shared knowledge base (77 universities, olympiad catalogue, admissions know-how) and in everything the
// platform knows about the applicant: profile, portfolio, tasks, documents, previous analyses, screen state.
import crypto from 'node:crypto';
import { UNIVERSITY_DATABASE, UNIVERSITY_BY_ID } from '../../shared/data/universities/index.js';
import { UNIVERSAL_LIKES, UNIVERSAL_DISLIKES, COMMON_INCONVENIENCES, DOCUMENT_CHECKLIST, ADMISSIONS_CALENDAR, checklistFor } from '../../shared/data/admissionsKnowledge.js';
import { OLYMPIAD_DATABASE, OLYMPIAD_BY_ID } from '../../shared/data/olympiads.js';
import { FIELD_RUBRICS, PORTFOLIO_CRITERIA, fieldForMajors } from '../../shared/data/portfolioRubrics.js';
import { estimateWithProjections, needsLanguageCertificate } from '../../shared/logic/chance.js';
import { pickTargetUniversities } from '../../shared/logic/match.js';
import { complete, completeJson, isLlmConfigured, llmStatus } from './llm.js';
import { geminiStatus, inlineFilePart, GEMINI_READABLE_MIME, isGeminiConfigured } from './gemini.client.js';
import { aiStatus as groqStatus } from './groq.client.js';
import { getUniversityNews } from './news.service.js';
import { getSocialSignals } from './social.service.js';
import { getStore, nowIso, cacheGet, cacheSet } from '../db/store.js';
import { buildUserContext, renderContext, describeProfile, chanceTable } from './context.service.js';
import { scorePortfolio, tierForScore, scoreItem, recommendationForScore, saveItemRatings } from './portfolio.service.js';
import { recommendOlympiads, askOptions, offlineOlympiadAdvice, adviceFromModel, stageOf, labelSubject, mentionedCompetitions, wishesOf } from './olympiad.service.js';
import { withDeadline } from '../utils/deadline.js';
import { topicsOf, gradeFromText } from '../../shared/logic/competitions.js';
import { matchPortfolio, rankRelevantItems, developmentAreas, universitySignals } from '../../shared/logic/portfolioMatch.js';
import { parseRuDeadlineIso, daysLeft, opensAdmission } from '../../shared/logic/dates.js';
import { PROGRAM_DATABASE, PROGRAM_TYPES } from '../../shared/data/programs.js';
import { GRADUATE_PROGRAMS, GRADUATE_SCHOLARSHIPS, POST_STUDY_WORK, WRITING_TEMPLATES } from '../../shared/data/graduate.js';
import { LANGUAGE_EXAMS, DESTINATIONS, VISA_RULES } from '../../shared/data/languages.js';
import { studyPlan } from '../../shared/logic/language.js';
import { config } from '../config.js';

export { describeProfile };

import { persona, langName } from './persona.js';
export { persona, langName };

export function aiStatus() {
  return { ...llmStatus(), gemini: geminiStatus(), groq: groqStatus() };
}

function safeInput(input) {
  try {
    const json = JSON.stringify(input ?? null);
    return json.length > 60_000 ? { truncated: true, keys: Object.keys(input || {}) } : JSON.parse(json);
  } catch {
    return null;
  }
}

/** Keep every structured analysis so the advisor (and the user) can refer back to it. */
async function persistAnalysis(userId, kind, input, output) {
  try {
    const store = await getStore();
    const id = `an_${crypto.randomUUID()}`;
    await store.set('ai_analyses', id, { userId: userId || null, kind, input: safeInput(input), output, createdAt: nowIso() });
    return id;
  } catch (err) {
    console.warn('[ai] persistAnalysis failed:', err.message?.slice(0, 100));
    return null;
  }
}

// ---------------------------------------------------------------------------
// Knowledge base rendering
// ---------------------------------------------------------------------------

/**
 * The language threshold as a fact for the model and the offline answers: universities of Kazakhstan that admit
 * by the ЕНТ, and local schools and colleges, do not ask for a certificate — saying «IELTS 4.5» about them sent
 * applicants to an exam they do not need.
 */
const asksIelts = (u) => Boolean(u.minIelts) && needsLanguageCertificate(u);
const ieltsFact = (u) => (asksIelts(u) ? `IELTS ${u.minIelts}` : 'IELTS не требуется');

/** Short fact sheet (~120 tokens). */
export function summarizeUniversityCompact(u) {
  const env = u.environment;
  const categoryLabel = u.category === 'school' ? 'Школа/лицей' : u.category === 'college' ? 'Колледж' : 'Университет';
  return [
    `- [${categoryLabel}] ${u.name} [${u.id}] — ${u.city}, ${u.country}${u.gradeLevel ? ` (${u.gradeLevel})` : ''}. Приём ${u.acceptanceRate}; GPA ${u.minGpa}, ${ieltsFact(u)}${u.minSat ? `, SAT ${u.minSat}` : ''}${u.minUnt ? `, ЕНТ ${u.minUnt}` : ''}; тесты: ${u.admissions?.testPolicy || '—'}.`,
    `  Финансы: $${u.tuitionUSDPerYear}/год; ${u.scholarshipName}. Дедлайн: ${u.regularDeadline}. Сильное: ${u.flagshipPrograms.slice(0, 3).join(', ')}.`,
    `  Район ${u.campus?.neighborhoodSafety ?? '—'}/10. ${env ? `Климат: ${env.climate.split(':')[0]}; аллергены: ${env.allergyNotes.split('.')[0]}.` : ''} Ценят: ${u.admissions?.likes.slice(0, 2).join('; ') || '—'}. Портал: ${u.officialPortalUrl}`,
  ].join('\n');
}

/** Full fact sheet the model can cite without hallucinating. */
export function summarizeUniversity(u, { full = false } = {}) {
  const categoryLabel = u.category === 'school' ? 'Школа / Лицей' : u.category === 'college' ? 'Колледж' : 'Университет';
  const lines = [
    `### [${categoryLabel}] ${u.name} (${u.shortName}) — ${u.city}, ${u.country} [id: ${u.id}]`,
    `Категория: ${categoryLabel}${u.gradeLevel ? ` (${u.gradeLevel})` : ''}. Рейтинг: ${u.worldRank || '—'}; ${u.nationalRank || ''}. Тип: ${u.type || '—'}, основан ${u.founded || '—'}.`,
    `Приём: ${u.acceptanceRate}. Пороги: GPA ${u.minGpa}/4.0, ${ieltsFact(u)}${u.minSat ? `, SAT ${u.minSat}` : ''}${u.minUnt ? `, ЕНТ ${u.minUnt}` : ''}. Политика тестов: ${u.admissions?.testPolicy || '—'}${u.admissions?.interview ? ', есть интервью' : ''}.`,
    `Стоимость: обучение $${u.tuitionUSDPerYear}/год, проживание $${u.livingCostUSDPerYear}/год. Финансирование: ${u.scholarshipName} — ${u.scholarshipDescription}`,
    `Дедлайны: ${u.earlyDeadline ? `ранний ${u.earlyDeadline}; ` : ''}основной ${u.regularDeadline}. Портал: ${u.officialPortalUrl}`,
    `Сильные программы: ${u.flagshipPrograms.join(', ')}.`,
    `Официальные требования: ${(u.admissionRequirements || []).join('; ') || '—'}.`,
    `Документы для подачи: ${(u.requiredDocuments || []).join(', ') || '—'}. Тип помощи: ${u.financialAidType || '—'}.`,
    `Описание: ${u.description || ''}`,
  ];
  if (u.campus) {
    lines.push(`Район/безопасность: ${u.campus.neighborhoodSafety}/10 — ${u.campus.neighborhoodNotes}`);
    lines.push(`Оборудование: ${u.campus.equipment.slice(0, full ? 10 : 4).join('; ')}. Общежитие: ${u.campus.dormitories}`);
    lines.push(`Внутренние проекты: ${u.campus.internalProjects.slice(0, full ? 10 : 4).join('; ')}.`);
  }
  if (u.environment) {
    lines.push(`Климат: ${u.environment.climate}. Аллергены/здоровье: ${u.environment.allergyNotes} Воздух: ${u.environment.airQuality}. Еда: ${u.environment.foodOptions.join(', ')}. Языки обучения: ${u.environment.languagesOfInstruction.join(', ')}.`);
  }
  if (u.admissions) {
    lines.push(`Комиссия ценит: ${u.admissions.likes.slice(0, full ? 10 : 4).join('; ')}. Не любит: ${u.admissions.dislikes.slice(0, full ? 10 : 4).join('; ') || '—'}. Типичные сложности: ${u.admissions.commonPitfalls.slice(0, full ? 10 : 3).join('; ')}.`);
  }
  if (u.stats) {
    lines.push(`Статистика: студентов ${u.stats.totalStudents ?? '—'}, иностранцев ${u.stats.internationalShare ?? '—'}, SAT зачисленных ${u.stats.avgSat ?? '—'}, трудоустройство ${u.stats.graduateEmployment ?? '—'}.`);
  }
  if (u.links) {
    const l = u.links;
    lines.push(`Ссылки: сайт ${l.website}; приём ${l.admissions}${l.instagram ? `; Instagram ${l.instagram}` : ''}${l.youtube ? `; YouTube ${l.youtube}` : ''}${l.telegram ? `; Telegram ${l.telegram}` : ''}`);
  }
  lines.push(`Плюсы: ${u.advantages.join('; ')}. Минусы: ${u.cautions.join('; ')}.`);
  return lines.join('\n');
}

const FORMAT_RU = { individual: 'лично', team: 'команда', project: 'проект' };

export function summarizeOlympiadCompact(o) {
  const classes = o.audience === 'college' ? 'студенты колледжей' : `классы ${o.grades[0]}–${o.grades[o.grades.length - 1]}`;
  const who = o.onlyFor ? `${classes}, ${o.onlyFor.toLowerCase()}` : classes;
  return `- ${o.shortName} [${o.id}] — ${o.level}, ${o.subjects.join('/')}, ${who}, ${FORMAT_RU[o.format] || o.format}${o.online ? ', онлайн' : ''}; регистрация: ${o.timeline.registration}; финал: ${o.timeline.finals}; ${o.cost}; ${o.benefits[0]}.${o.fromKazakhstan?.note ? ` Из Казахстана: ${o.fromKazakhstan.note}.` : ''} ${o.officialUrl}`;
}

/** Pick the universities most relevant to the conversation: mentioned by name, targeted, compared, or best matches. */
export function selectRelevantUniversities(profile, text, { limit = 8, extraIds = [] } = {}) {
  const lower = (text || '').toLowerCase();
  const picked = new Map();
  for (const u of UNIVERSITY_DATABASE) {
    const names = [u.name, u.shortName, u.nativeName, u.id].filter(Boolean).map((s) => s.toLowerCase());
    if (names.some((n) => n.length >= 3 && lower.includes(n))) picked.set(u.id, u);
  }
  for (const id of [...extraIds, ...(profile?.targetUniversityIds || [])]) {
    const u = UNIVERSITY_BY_ID.get(id);
    if (u) picked.set(u.id, u);
  }
  if (picked.size < limit && profile) {
    const scored = UNIVERSITY_DATABASE.filter((u) => !picked.has(u.id))
      .map((u) => ({ u, score: quickMatchScore(profile, u) }))
      .sort((a, b) => b.score - a.score);
    for (const { u } of scored) {
      if (picked.size >= limit) break;
      picked.set(u.id, u);
    }
  }
  return [...picked.values()].slice(0, limit);
}

function quickMatchScore(profile, u) {
  let s = 0;
  if ((u.supportedMajors || []).some((m) => (profile.targetMajors || []).includes(m))) s += 30;
  if ((profile.targetRegions || []).includes(u.region)) s += 25;
  if (profile.budgetTier === 'grant_only' && u.hasFullGrantOrScholarship) s += 20;
  if (profile.budgetTier === 'grant_only' && !u.hasFullGrantOrScholarship) s -= 40;
  const gpa = profile.gpaScale === '5.0' ? (profile.gpa / 5) * 4 : profile.gpa;
  if (gpa >= u.minGpa) s += 10;
  if (profile.hasIelts && profile.ieltsScore >= u.minIelts) s += 8;
  if (profile.hasUnt && u.minUnt) s += 8;
  return s;
}

const FUNDING_RU = { full: 'полностью финансируется', stipend: 'участнику платят', partial: 'есть финансовая помощь', free: 'бесплатно', paid: 'платно' };

/**
 * Knowledge beyond the bachelor's base, picked by the study goal: language exams, course costs and visa rules,
 * programmes (summer schools, exchanges, internships…), graduate programmes and scholarships, post-study work.
 */
export function pathwaysKnowledge(goal) {
  const parts = [];
  const programTypes = Object.entries(PROGRAM_TYPES).filter(([, t]) => t.goals.includes(goal || 'bachelor')).map(([id]) => id);
  const programs = PROGRAM_DATABASE.filter((p) => programTypes.includes(p.type));
  if (programs.length) {
    parts.push(
      `## Курсы и программы для цели «${goal || 'bachelor'}» (${programs.length})\n${programs
        .map((p) => `- ${p.name} [${p.id}] — ${PROGRAM_TYPES[p.type].label}; ${p.duration}; ${p.cost} (${FUNDING_RU[p.funding]}); сроки: ${p.deadline}${p.eligibility ? `; ограничения: ${p.eligibility}` : ''}. ${p.url}`)
        .join('\n')}`,
    );
  }
  if (goal === 'language' || goal === 'short' || goal === 'bachelor') {
    parts.push(
      `## Языковые экзамены и CEFR\n${LANGUAGE_EXAMS.map((e) => `- ${e.name}: ${e.typical} Срок действия: ${e.validity}. ${e.url}`).join('\n')}\nЧасы до уровня (Cambridge, английский): A2 ≈ 190, B1 ≈ 375, B2 ≈ 550, C1 ≈ 750, C2 ≈ 1100; корейский/японский/китайский ≈ ×1.8–2, турецкий для казахоязычных ≈ ×0.8.`,
    );
    if (goal !== 'bachelor') {
      parts.push(
        `## Стоимость языкового курса (ориентир, USD/нед: курс 20 ч / жильё)\n${DESTINATIONS.map((d) => `- ${d.label}: курс $${d.course20}, homestay ${d.homestay ? `$${d.homestay}` : '—'}, резиденция ${d.residence ? `$${d.residence}` : '—'}; виза ≈ $${d.visa}, перелёт ≈ $${d.flight}`).join('\n')}`,
      );
      parts.push(`## Визы для языковых курсов (граждане РК)\n${VISA_RULES.map((v) => `- ${v.country}: ${v.short} ${v.long} Работа: ${v.work} ${v.url}`).join('\n')}`);
    }
  }
  if (goal === 'master' || goal === 'phd' || goal === 'mba') {
    parts.push(
      `## Магистерские и PhD-программы\n${GRADUATE_PROGRAMS.map((g) => `- ${g.name} — ${g.country} [${g.id}], ${g.type === 'research' ? 'research-based' : 'course-based'}, ${g.degree}, ${g.years} г.; обучение ${g.tuitionUSD === null ? 'уточняйте' : `≈ $${g.tuitionUSD}/год`}; ${g.funding.note} Требования: IELTS ${g.requirements.ielts}, GRE ${g.requirements.gre}, опыт ${g.requirements.workYears} г.; дедлайн: ${g.deadline}. ${g.url}`).join('\n')}`,
    );
    parts.push(
      `## Стипендии для магистратуры и PhD\n${GRADUATE_SCHOLARSHIPS.map((s) => `- ${s.name} (${s.country}): ${s.coverage}; опыт работы от ${s.workYears} лет; обязательства: ${s.obligation || 'нет'}; сроки: ${s.deadline}. ${s.url}`).join('\n')}`,
    );
    parts.push(`## Право на работу после учёбы\n${POST_STUDY_WORK.map((v) => `- ${v.country} — ${v.name}: ${v.duration}`).join('\n')}`);
  }
  return parts.join('\n\n');
}

/** Everything the model may cite. `focus` universities get the full sheet, the rest the compact one. */
export function knowledgeBase({ focusIds = [], includeAllUniversities = true, includeOlympiads = true, olympiadPicks = null, universe = null, goal = null } = {}) {
  const focus = new Set(focusIds);
  const parts = [];
  const pool = Array.isArray(universe) && universe.length ? universe : UNIVERSITY_DATABASE;
  if (focus.size) parts.push(`## Университеты в фокусе (полные данные)\n${[...focus].map((id) => UNIVERSITY_BY_ID.get(id)).filter(Boolean).map((u) => summarizeUniversity(u)).join('\n\n')}`);
  if (includeAllUniversities) {
    const title = pool === UNIVERSITY_DATABASE ? `Вся база университетов (${pool.length})` : `Университеты целевых регионов (${pool.length} из ${UNIVERSITY_DATABASE.length})`;
    parts.push(`## ${title} — краткие карточки\n${pool.filter((u) => !focus.has(u.id)).map(summarizeUniversityCompact).join('\n')}`);
  }
  // A question that is not about competitions gets the applicant's own short list instead of the whole catalogue.
  if (Array.isArray(olympiadPicks)) {
    if (olympiadPicks.length) parts.push(`## Олимпиады и соревнования: подбор для этого абитуриента (${olympiadPicks.length} из ${OLYMPIAD_DATABASE.length} в каталоге)\n${olympiadPicks.map(summarizeOlympiadCompact).join('\n')}`);
  } else if (includeOlympiads) parts.push(`## Каталог олимпиад и соревнований (${OLYMPIAD_DATABASE.length})\n${OLYMPIAD_DATABASE.map(summarizeOlympiadCompact).join('\n')}`);
  if (goal) {
    const extra = pathwaysKnowledge(goal);
    if (extra) parts.push(extra);
  }
  parts.push(
    `## Что ценят приёмные комиссии\n${UNIVERSAL_LIKES.map((x) => `- ${x.title}: ${x.desc || ''}`).join('\n')}\n\n## Что не любят\n${UNIVERSAL_DISLIKES.map((x) => `- ${x.title}: ${x.desc || ''}`).join('\n')}\n\n## Типичные сложности при поступлении и как их решать\n${COMMON_INCONVENIENCES.map((x) => `- ${x.title}: ${x.fix}`).join('\n')}`,
  );
  return parts.join('\n\n');
}

// ---------------------------------------------------------------------------
// Persona
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Express verdict after the 7-question test (fast tier, ~3 sentences)
// ---------------------------------------------------------------------------

/**
 * Preliminary AI conclusion for the express test. The profile holds band estimates, not exact scores,
 * so the prompt is compact, the model tier is `fast` and the answer is explicitly hedged; the detailed
 * questionnaire → `analyzeApplicant` is the precise version.
 */
export async function quickVerdict({ userId, profile, language = 'ru' }) {
  const p = profile;
  const picks = pickTargetUniversities(p, UNIVERSITY_DATABASE, { limit: 3 }).map((x) => ({
    id: x.id,
    name: x.name,
    shortName: x.shortName,
    probability: x.probability,
    tier: x.tier,
    reasons: x.reasons,
  }));
  const base = { picks, confidence: 'low' };
  if (!isLlmConfigured()) return { ...base, verdict: '', focus: [], model: 'offline-rules' };

  const system = `${persona(language)}
Это ЭКСПРЕСС-ОЦЕНКА: абитуриент ответил на 7 быстрых вопросов, баллы указаны диапазонами, портфолио и предпочтения ещё не заполнены. Дай предварительный вывод — честный, конкретный, без воды — и подчеркни, что точный прогноз появится после подробной анкеты. Верни СТРОГО JSON (все строки — на ${langName(language)} языке):
{
  "verdict": string,      // 3–4 предложения: где абитуриент сейчас, какие вузы из подбора реалистичны, главный разрыв
  "focus": string[],      // ровно 3 коротких пункта (до 12 слов): что усилить в первую очередь
  "confidence": "low"|"medium"
}`;
  const user = `# ОТВЕТЫ ЭКСПРЕСС-ТЕСТА (оценочно)
${describeProfile(p)}

# ПРЕДВАРИТЕЛЬНЫЙ ПОДБОР СИСТЕМЫ
${picks.map((x) => `- ${x.name} — ${x.tier}, шанс ~${x.probability}%; ${x.reasons.slice(0, 2).join('; ')}`).join('\n') || '—'}

# КРАТКО О ВУЗАХ ПОДБОРА
${picks.map((x) => UNIVERSITY_BY_ID.get(x.id)).filter(Boolean).map(summarizeUniversityCompact).join('\n')}`;

  let data = null;
  let model = 'offline-rules';
  try {
    const res = await completeJson({
      system,
      messages: [{ role: 'user', content: user }],
      tier: 'fast',
      maxTokens: 900,
      temperature: 0.4,
      timeoutMs: 35_000,
      fallback: { system, messages: [{ role: 'user', content: `${describeProfile(p)}\n\nПодбор: ${picks.map((x) => `${x.shortName} (${x.tier}, ~${x.probability}%)`).join(', ')}` }] },
    });
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    console.warn('[ai] quickVerdict failed:', err.message);
  }
  if (!data) return { ...base, verdict: '', focus: [], model };
  const output = {
    ...base,
    verdict: String(data.verdict || '').trim(),
    focus: Array.isArray(data.focus) ? data.focus.map((x) => String(x).trim()).filter(Boolean).slice(0, 3) : [],
    confidence: data.confidence === 'medium' ? 'medium' : 'low',
    model,
  };
  await persistAnalysis(userId, 'quick_verdict', { language }, output);
  return output;
}

// ---------------------------------------------------------------------------
// Deep applicant analysis → ranked universities (JSON)
// ---------------------------------------------------------------------------

export async function analyzeApplicant({ userId, profile, freeText = '', language = 'ru', limit = 6, uiState }) {
  const ctx = await buildUserContext({ userId, profile, uiState });
  const p = ctx.profile || profile;
  const candidates = UNIVERSITY_DATABASE.map((u) => ({ u, score: quickMatchScore(p, u) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 14)
    .map(({ u }) => u);
  const chances = Object.fromEntries(candidates.map((u) => [u.id, estimateWithProjections(p, u)]));

  const fallback = () => ({
    summary: 'AI недоступен — показаны детерминированные оценки шансов.',
    ranked: candidates.slice(0, limit).map((u) => ({
      id: u.id,
      name: u.name,
      fitScore: chances[u.id].probability,
      chance: chances[u.id].probability,
      tier: chances[u.id].tier,
      reasons: chances[u.id].factors.filter((f) => f.impact > 0).map((f) => f.note),
      risks: chances[u.id].factors.filter((f) => f.impact < 0).map((f) => f.note),
      healthAndLifestyle: u.environment?.allergyNotes || '',
      estimate: chances[u.id],
      links: u.links,
    })),
    redFlags: [],
    nextSteps: [],
    testStrategy: '',
    model: 'offline-rules',
  });
  if (!isLlmConfigured()) return fallback();

  const system = `${persona(language)}
Ты выступаешь как приёмный аналитик. Верни СТРОГО JSON по схеме (все строки — на ${langName(language)} языке):
{
  "summary": string,            // 4–6 предложений: сильные стороны, главный риск, стратегия подачи; упомяни портфолио и документы, если они есть
  "ranked": [                   // ровно ${limit} университетов из списка кандидатов, по убыванию соответствия
    { "id": string, "name": string, "fitScore": number, "chance": number /* не выше расчётного + 5 */, "tier": "Dream"|"Target"|"Safety",
      "reasons": string[] /* 3–4 конкретных причины с фактами из базы */, "risks": string[] /* 1–3 */,
      "healthAndLifestyle": string /* климат, аллергены, питание, город — применительно к этому человеку */ }
  ],
  "redFlags": string[],         // что в профиле/портфолио отпугнёт комиссии и как исправить
  "nextSteps": [{ "title": string, "deadline": string, "category": "sat"|"ielts"|"unt"|"documents"|"essay"|"application"|"olympiad"|"portfolio"|"other" }], // 5–7 задач
  "testStrategy": string        // какие тесты сдавать, в каком порядке, целевые баллы и даты
}`;
  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'full', language })}

## Дополнительно от абитуриента
${(freeText || '—').slice(0, 3000)}

## Расчётные шансы (поле chance не должно превышать их более чем на 5 п.п.)
${candidates.map((u) => `- ${u.id}: ${chances[u.id].probability}% (${chances[u.id].tier}); факторы: ${chances[u.id].factors.slice(0, 3).map((f) => f.note).join('; ')}`).join('\n')}

# КАНДИДАТЫ (полные данные)
${candidates.map((u) => summarizeUniversity(u)).join('\n\n')}

# ОБЩИЕ ЗНАНИЯ
${knowledgeBase({ includeAllUniversities: false, includeOlympiads: false })}`;

  const fallbackPrompt = {
    system,
    messages: [{ role: 'user', content: `${describeProfile(p)}\n\n${(freeText || '').slice(0, 800)}\n\nРасчётные шансы:\n${candidates.slice(0, limit + 1).map((u) => `- ${u.id}: ${chances[u.id].probability}% (${chances[u.id].tier})`).join('\n')}\n\nКандидаты:\n${candidates.slice(0, limit + 1).map(summarizeUniversityCompact).join('\n')}` }],
  };

  let data;
  let model = 'offline-rules';
  try {
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'deep', maxTokens: 6000, temperature: 0.3, fallback: fallbackPrompt });
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    console.warn('[ai] analyzeApplicant failed, using fallback:', err.message);
    return fallback();
  }
  if (!data || !Array.isArray(data.ranked)) return fallback();

  const ranked = data.ranked
    .filter((r) => UNIVERSITY_BY_ID.has(r.id))
    .slice(0, limit)
    .map((r) => {
      const u = UNIVERSITY_BY_ID.get(r.id);
      const c = chances[r.id] || estimateWithProjections(p, u);
      return {
        ...r,
        name: u.name,
        chance: Math.min(Number(r.chance) || c.probability, c.probability + 5),
        fitScore: Math.max(0, Math.min(100, Number(r.fitScore) || c.probability)),
        tier: ['Dream', 'Target', 'Safety'].includes(r.tier) ? r.tier : c.tier,
        estimate: c,
        links: u.links,
      };
    });
  const output = { ...data, ranked, model };
  await persistAnalysis(userId, 'applicant', { freeText, language }, output);
  return output;
}

// ---------------------------------------------------------------------------
// Portfolio evaluation for a field and a set of universities (JSON)
// ---------------------------------------------------------------------------

export async function evaluatePortfolio({ userId, profile, field, universityIds = [], language = 'ru', uiState }) {
  const ctx = await buildUserContext({ userId, profile, uiState, withPortfolioScore: false });
  const p = ctx.profile || profile;
  const fieldId = FIELD_RUBRICS[field] ? field : fieldForMajors(p?.targetMajors);
  const rubric = FIELD_RUBRICS[fieldId];
  const computed = scorePortfolio(ctx.portfolio, p, fieldId);
  // Universities come from the request when the applicant insists on a manual list; otherwise the
  // engine picks a balanced safety / target / dream set from their preferences (spec §11).
  const explicit = universityIds.filter((id) => UNIVERSITY_BY_ID.has(id)).slice(0, 6);
  const autoPicked = explicit.length ? [] : pickTargetUniversities(p, UNIVERSITY_DATABASE, { limit: 5 });
  const targets = explicit.length ? explicit : autoPicked.map((u) => u.id);
  const chances = chanceTable(p, targets);
  const olympiadPicks = recommendOlympiads(p, { limit: 8 });

  const base = {
    field: fieldId,
    fieldTitle: rubric.title,
    computed,
    tier: tierForScore(computed.total),
    targetsAuto: !explicit.length,
    targets: targets.map((id) => {
      const picked = autoPicked.find((u) => u.id === id);
      const u = UNIVERSITY_BY_ID.get(id);
      return { id, name: u.name, shortName: u.shortName, ...(picked ? { fit: picked.fit, probability: picked.probability, tier: picked.tier, reasons: picked.reasons } : {}) };
    }),
  };
  // Deterministic 1–10 per entry: the answer when the model is unavailable and the anchor the model must stay near.
  const offlineItems = () => ctx.portfolio.map((it) => {
    const r = scoreItem(it);
    return { id: it.id, title: it.title, score: r.score, verdict: r.reasons.length ? `Расчёт системы: ${r.reasons.join('; ')}.` : 'Расчёт системы по уровню, результату и подтверждениям.', recommendation: recommendationForScore(r.score), useInEssay: r.score >= 8, field: fieldId, evaluatedAt: nowIso() };
  });
  if (!isLlmConfigured()) {
    const items = offlineItems();
    await saveItemRatings(userId, items);
    return { ...base, overallScore: computed.total, headline: 'AI недоступен — показана расчётная оценка.', summary: '', criteria: computed.criteria.map((c) => ({ id: c.id, score: c.score, comment: '' })), perUniversity: [], strengths: [], gaps: computed.gaps, fieldAdvice: rubric.regional.kazakhstan, actionPlan: [], suggestedCompetitions: olympiadPicks.slice(0, 4).map((r) => ({ id: r.olympiad.id, name: r.olympiad.shortName, url: r.olympiad.officialUrl, why: r.reasons[0] || '' })), essayAngles: [], redFlags: [], items, model: 'offline-rules' };
  }

  const system = `${persona(language)}
Ты — ридер приёмной комиссии и тренер по портфолио. Оцени портфолио абитуриента для сферы «${rubric.title}» и для конкретных университетов. Будь честным и конкретным: хвали за реальное, указывай пробелы, предлагай действия с датами.
Верни СТРОГО JSON (все строки — на ${langName(language)} языке):
{
  "overallScore": number,          // 0–100; отклоняйся от расчётной оценки не более чем на 7 пунктов
  "tier": "exceptional"|"strong"|"developing"|"early",
  "headline": string,              // одно предложение — суть
  "summary": string,               // 5–7 предложений: что есть, чего не хватает, как это читает комиссия
  "criteria": [ { "id": "academic"|"depth"|"achievements"|"initiative"|"impact"|"evidence"|"readiness", "score": number, "comment": string } ], // все 7 критериев
  "items": [ { "id": string /* id записи из списка ниже */, "score": number /* 1–10: значимость записи для поступления в целевые вузы; отклоняйся от расчётной не более чем на 2 */, "verdict": string /* 1–2 предложения: как это читает комиссия и что усилить */, "recommendation": "highlight"|"keep"|"drop" /* highlight = 9–10, строить эссе; keep = оставить; drop = можно исключить из заявки */, "useInEssay": boolean } ], // КАЖДАЯ запись портфолио
  "perUniversity": [ { "id": string, "name": string, "fit": number /* 0–100 */, "verdict": string, "whatTheyValue": string, "gaps": string[] } ], // для каждого целевого вуза
  "strengths": string[],           // 3–5, со ссылкой на конкретные записи портфолио
  "gaps": string[],                // 3–6, по приоритету
  "fieldAdvice": string,           // что ждут комиссии этой сферы + региональные нюансы под цели абитуриента
  "actionPlan": [ { "title": string, "why": string, "deadline": string /* YYYY-MM или словами */, "category": "olympiad"|"portfolio"|"essay"|"documents"|"ielts"|"sat"|"unt"|"application"|"other", "priority": "high"|"medium"|"low" } ], // 6–8 шагов
  "suggestedCompetitions": [ { "id": string /* id из каталога */, "why": string } ], // 3–5, только id из каталога
  "essayAngles": string[],         // 2–3 сюжета для Personal Statement из реального опыта абитуриента
  "redFlags": string[]             // что убрать/переформулировать
}`;

  const itemRatings = ctx.portfolio.map((it) => ({ id: it.id, title: it.title, excluded: Boolean(it.excluded), ...scoreItem(it) }));

  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'full', language })}

# ЗАПИСИ ПОРТФОЛИО С ID И РАСЧЁТНОЙ ЗНАЧИМОСТЬЮ (1–10)
${itemRatings.length ? itemRatings.map((r) => `- id=${r.id} · «${r.title}» · расчёт ${r.score}/10${r.reasons.length ? ` (${r.reasons.join('; ')})` : ''}${r.excluded ? ' · исключена абитуриентом из заявки' : ''}`).join('\n') : 'нет записей'}

# РАСЧЁТНАЯ ОЦЕНКА (детерминированная)
Итог: ${computed.total}/100 (${tierForScore(computed.total)}). Критерии: ${computed.criteria.map((c) => `${c.id}=${c.score} (вес ${c.weight})`).join(', ')}. Пробелы: ${computed.gaps.join(', ') || 'нет'}. Ярко выраженный профиль: ${computed.spike.join(', ') || 'нет'}.

# РУБРИКА СФЕРЫ «${rubric.title}»
Критерии: ${PORTFOLIO_CRITERIA.map((c) => `${c.id} — ${c.title}: ${c.description}`).join('\n')}
Что комиссии ожидают увидеть: ${rubric.signature.map((s) => `\n- ${s}`).join('')}
Региональные нюансы: США — ${rubric.regional.usa} Европа — ${rubric.regional.europe} Азия — ${rubric.regional.asia} Казахстан — ${rubric.regional.kazakhstan}
Красные флаги: ${rubric.redFlags.join('; ')}
Ориентиры: топ — ${rubric.benchmarks.top}; сильно — ${rubric.benchmarks.strong}; база — ${rubric.benchmarks.baseline}

# ЦЕЛЕВЫЕ УНИВЕРСИТЕТЫ${explicit.length ? '' : ' (подобраны системой по предпочтениям абитуриента: направления, регионы, бюджет, баллы, климат — объясни в verdict, почему каждый подходит именно ему)'}
${targets.length ? targets.map((id) => summarizeUniversity(UNIVERSITY_BY_ID.get(id), { full: true })).join('\n\n') : 'Не выбраны — оцени для типичных вузов целевых регионов.'}
Расчётные шансы: ${chances.map((c) => `${c.name}: ${c.probability}% (${c.tier})`).join('; ') || '—'}

# ПОДХОДЯЩИЕ КОНКУРСЫ (предварительный отбор системы)
${olympiadPicks.map((r) => `${summarizeOlympiadCompact(r.olympiad)}\n  соответствие ${r.fit}%: ${r.reasons.join('; ')}`).join('\n')}

# ОБЩИЕ ЗНАНИЯ
${knowledgeBase({ includeAllUniversities: false, includeOlympiads: false })}`;

  const fallbackPrompt = {
    system,
    // The compact prompt must carry the entry ids too, or the fallback model cannot return per-entry verdicts.
    messages: [{ role: 'user', content: `${describeProfile(p)}\n\nПортфолио:\n${renderContext({ ...ctx, tasks: [], checklist: [], analyses: [], uiState: null }, { detail: 'compact' }).slice(0, 2500)}\n\nЗаписи (id → название · расчёт/10): ${itemRatings.map((r) => `${r.id} → «${r.title}» · ${r.score}`).join('; ') || 'нет'}\n\nРасчёт: ${computed.total}/100, пробелы ${computed.gaps.join(', ')}.\nЦели: ${targets.map((id) => UNIVERSITY_BY_ID.get(id).name).join(', ')}` }],
  };

  let data = null;
  let model = 'offline-rules';
  try {
    // Structured output does not need deep reasoning (thinking tokens share the output budget on Gemini 3);
    // a long JSON needs output room and time instead.
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', maxTokens: 12000, temperature: 0.35, timeoutMs: 150_000, fallback: fallbackPrompt });
    data = res.data;
    model = `${res.provider}:${res.model}`;
    if (res.finishReason === 'MAX_TOKENS') console.warn('[ai] evaluatePortfolio: answer hit the token limit — some sections may be missing');
  } catch (err) {
    console.warn('[ai] evaluatePortfolio failed:', err.message);
  }
  if (!data) {
    const items = offlineItems();
    await saveItemRatings(userId, items);
    return { ...base, overallScore: computed.total, headline: 'Не удалось получить ответ модели — показана расчётная оценка.', summary: '', criteria: computed.criteria.map((c) => ({ id: c.id, score: c.score, comment: '' })), perUniversity: [], strengths: [], gaps: computed.gaps, fieldAdvice: '', actionPlan: [], suggestedCompetitions: [], essayAngles: [], redFlags: [], items, model };
  }

  // Per-entry verdicts: keep the model within ±2 of the deterministic score, fill in anything it skipped.
  const evaluatedAt = nowIso();
  const aiItems = Array.isArray(data.items) ? data.items : [];
  const items = itemRatings.map((r) => {
    // Match by id, or by title when a model echoes titles instead of ids.
    const norm = (v) => String(v || '').trim().toLowerCase();
    const ai = aiItems.find((x) => x && String(x.id) === r.id) || aiItems.find((x) => x && (norm(x.title) === norm(r.title) || norm(x.id) === norm(r.title)));
    const raw = Number(ai?.score);
    const score = Number.isFinite(raw) ? Math.max(1, Math.min(10, Math.max(r.score - 2, Math.min(r.score + 2, Math.round(raw))))) : r.score;
    const recommendation = ['highlight', 'keep', 'drop'].includes(ai?.recommendation) ? ai.recommendation : recommendationForScore(score);
    const verdict = typeof ai?.verdict === 'string' && ai.verdict.trim() ? ai.verdict.trim().slice(0, 600) : r.reasons.length ? `Расчёт системы: ${r.reasons.join('; ')}.` : '';
    return { id: r.id, title: r.title, score, verdict, recommendation, useInEssay: typeof ai?.useInEssay === 'boolean' ? ai.useInEssay : score >= 8, field: fieldId, evaluatedAt };
  });
  await saveItemRatings(userId, items);

  const overall = Math.max(computed.total - 7, Math.min(computed.total + 7, Number(data.overallScore) || computed.total));
  const criteria = PORTFOLIO_CRITERIA.map((c) => {
    const ai = (data.criteria || []).find((x) => x.id === c.id);
    const det = computed.criteria.find((x) => x.id === c.id);
    return { id: c.id, title: c.title, score: Math.max(0, Math.min(100, Number(ai?.score) || det.score)), computed: det.score, weight: det.weight, comment: ai?.comment || '', evidence: det.evidence };
  });
  const output = {
    ...base,
    ...data,
    overallScore: Math.round(overall),
    tier: ['exceptional', 'strong', 'developing', 'early'].includes(data.tier) ? data.tier : tierForScore(overall),
    criteria,
    perUniversity: (data.perUniversity || []).filter((x) => UNIVERSITY_BY_ID.has(x.id)).map((x) => ({ ...x, name: UNIVERSITY_BY_ID.get(x.id).name, chance: chances.find((c) => c.id === x.id)?.probability ?? null, links: UNIVERSITY_BY_ID.get(x.id).links })),
    suggestedCompetitions: (data.suggestedCompetitions || [])
      .filter((x) => OLYMPIAD_BY_ID.has(x.id))
      .slice(0, 6)
      .map((x) => ({ id: x.id, name: OLYMPIAD_BY_ID.get(x.id).shortName, url: OLYMPIAD_BY_ID.get(x.id).officialUrl, why: x.why || '' })),
    items,
    model,
    evaluatedAt,
  };
  await persistAnalysis(userId, 'portfolio', { field: fieldId, universityIds: targets, language }, output);
  return output;
}

// ---------------------------------------------------------------------------
// University comparison for this applicant (JSON)
// ---------------------------------------------------------------------------

export async function compareUniversities({ userId, profile, universityIds, language = 'ru', uiState }) {
  const ids = universityIds.filter((id) => UNIVERSITY_BY_ID.has(id)).slice(0, 6);
  const ctx = await buildUserContext({ userId, profile, uiState });
  const p = ctx.profile || profile;
  const chances = chanceTable(p, ids);
  const unis = ids.map((id) => UNIVERSITY_BY_ID.get(id));

  const deterministic = {
    universities: unis.map((u) => {
      const c = chances.find((x) => x.id === u.id);
      const netCost = u.hasFullGrantOrScholarship && p?.budgetTier === 'grant_only' ? 0 : u.tuitionUSDPerYear + u.livingCostUSDPerYear;
      return { id: u.id, name: u.name, chance: c?.probability ?? null, tier: c?.tier ?? null, tuition: u.tuitionUSDPerYear, living: u.livingCostUSDPerYear, estimatedNetCost: netCost, safety: u.campus?.neighborhoodSafety ?? null, deadline: u.regularDeadline, testPolicy: u.admissions?.testPolicy || null, internationalShare: u.stats?.internationalShare ?? null, employment: u.stats?.graduateEmployment ?? null, links: u.links };
    }),
  };
  if (!isLlmConfigured() || ids.length < 2) return { ...deterministic, verdict: '', ranking: [], matrixHighlights: [], strategy: '', risks: [], nextSteps: [], model: 'offline-rules' };

  const system = `${persona(language)}
Сравни университеты именно для этого абитуриента (не абстрактно). Верни СТРОГО JSON (строки — на ${langName(language)} языке):
{
  "verdict": string,                 // 3–5 предложений: какой вариант оптимален и почему, с оговорками
  "ranking": [ { "id": string, "name": string, "rank": number, "score": number /* 0–100 соответствие человеку */, "summary": string, "pros": string[], "cons": string[], "bestFor": string } ],
  "matrixHighlights": [ { "criterion": string, "winnerId": string, "note": string } ],   // 5–7 критериев: шансы, стоимость после стипендии, карьера по профессии, безопасность, климат/здоровье, язык/адаптация, дедлайны
  "strategy": string,                // в каком порядке и по каким раундам подавать (Early/Regular, госгрант, запасные варианты)
  "risks": string[],
  "nextSteps": [ { "title": string, "deadline": string, "category": "sat"|"ielts"|"unt"|"documents"|"essay"|"application"|"olympiad"|"portfolio"|"other" } ]
}`;
  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'full', language })}

# РАСЧЁТНЫЕ ШАНСЫ (не завышать)
${chances.map((c) => `- ${c.name} [${c.id}]: ${c.probability}% (${c.tier}); ${c.factors.join('; ')}`).join('\n')}

# СРАВНИВАЕМЫЕ УНИВЕРСИТЕТЫ (полные данные)
${unis.map((u) => summarizeUniversity(u, { full: true })).join('\n\n')}

# ОБЩИЕ ЗНАНИЯ
${knowledgeBase({ includeAllUniversities: false, includeOlympiads: false })}`;
  const fallbackPrompt = { system, messages: [{ role: 'user', content: `${describeProfile(p)}\n\nШансы: ${chances.map((c) => `${c.id} ${c.probability}%`).join(', ')}\n\n${unis.map(summarizeUniversityCompact).join('\n')}` }] };

  let data = null;
  let model = 'offline-rules';
  try {
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'deep', maxTokens: 5000, temperature: 0.3, fallback: fallbackPrompt });
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    console.warn('[ai] compareUniversities failed:', err.message);
  }
  if (!data) return { ...deterministic, verdict: 'Не удалось получить ответ модели.', ranking: [], matrixHighlights: [], strategy: '', risks: [], nextSteps: [], model };
  const output = {
    ...deterministic,
    ...data,
    ranking: (data.ranking || []).filter((r) => ids.includes(r.id)).map((r) => ({ ...r, name: UNIVERSITY_BY_ID.get(r.id).name, chance: chances.find((c) => c.id === r.id)?.probability ?? null })),
    model,
  };
  await persistAnalysis(userId, 'comparison', { universityIds: ids, language }, output);
  return output;
}

// ---------------------------------------------------------------------------
// Differences between compared universities — explained, never ranked (JSON)
// ---------------------------------------------------------------------------

const COMPARE_DIMENSIONS = ['requirements', 'deadlines', 'cost', 'scholarships', 'exams', 'portfolio', 'profileFit'];
const SIGNAL_TITLES = {
  olympiads: 'олимпиады',
  research: 'исследования',
  projects: 'проекты',
  competitions: 'конкурсы и хакатоны',
  leadership: 'лидерство',
  community: 'вклад в сообщество',
  creative: 'творческие работы',
  certificates: 'курсы и сертификаты',
  extracurricular: 'внеучебная активность',
};
const STATUS_RU = { met: 'закрыто', partial: 'частично', missing: 'не хватает', unknown: 'нет данных' };
const DOC_TITLE_RU = Object.fromEntries(DOCUMENT_CHECKLIST.map((d) => [d.kind, d.title]));
const AID_RU = { state_grant: 'государственный грант', merit: 'стипендия за достижения', need_blind: 'need-blind (по потребности, без учёта при отборе)', need_based: 'по финансовой потребности', bilateral: 'межгосударственная квота' };
const usd = (n) => `$${Number(n || 0).toLocaleString('en-US')}`;

function checkLabel(c) {
  if (c.id === 'gpa') return `GPA ≥ ${c.min} (у абитуриента ${c.value ?? 'не указан'})`;
  if (c.id === 'ielts') return `IELTS ≥ ${c.min} (у абитуриента ${c.value ?? 'нет'})`;
  if (c.id === 'sat') return `SAT ≥ ${c.min} (у абитуриента ${c.value ?? 'нет'})`;
  if (c.id === 'unt') return `ЕНТ ≥ ${c.min} (у абитуриента ${c.value ?? 'нет'})`;
  if (c.id === 'major') return 'Программа по выбранному направлению';
  if (c.id === 'interview') return 'Интервью';
  if (c.group === 'portfolio') return `Портфолио: ${SIGNAL_TITLES[c.signal] || c.signal}`;
  if (c.group === 'documents') return `Документ: ${DOC_TITLE_RU[c.docKind] || c.docKind}`;
  return c.id;
}

function describeMatch(m) {
  return m.checks
    .map((c) => `- ${checkLabel(c)}: ${STATUS_RU[c.status]}${c.evidence.length ? ` (записи: ${c.evidence.map((e) => `«${e.title}»`).join(', ')})` : ''}${c.source ? ` — опубликовано вузом: «${c.source}»` : ''}`)
    .join('\n');
}

function deadlineFact(text) {
  if (!text) return null;
  const iso = parseRuDeadlineIso(text);
  const left = daysLeft(iso);
  return `${text}${iso ? ` [${left >= 0 ? `через ${left} дн.` : `прошёл ${-left} дн. назад`}]` : ''}`;
}

/** Everything the comparison is allowed to cite about one university, including the fit to this applicant. */
function universityFactSheet(u, match) {
  const total = u.tuitionUSDPerYear + u.livingCostUSDPerYear;
  const signals = universitySignals(u);
  return [
    `### ${u.shortName} — ${u.name} [id: ${u.id}], ${u.city}, ${u.country}`,
    `Сроки: ${u.earlyDeadline ? `ранний раунд ${deadlineFact(u.earlyDeadline)}; ` : ''}основной ${deadlineFact(u.regularDeadline)}.`,
    `Стоимость в год: обучение ${usd(u.tuitionUSDPerYear)}, проживание ${usd(u.livingCostUSDPerYear)}, всего ≈ ${usd(total)}.`,
    `Финансирование: ${u.scholarshipName} — ${AID_RU[u.financialAidType] || u.financialAidType}; полное покрытие возможно: ${u.hasFullGrantOrScholarship ? 'да' : 'нет'}. ${u.scholarshipDescription}`,
    `Экзамены: ${asksIelts(u) ? `IELTS ${u.minIelts}+` : 'IELTS не требуется'}${u.minSat ? `; SAT ${u.minSat}+` : ''}${u.minUnt ? `; ЕНТ ${u.minUnt}+` : ''}; политика тестов: ${u.admissions?.testPolicy || '—'}; интервью: ${u.admissions?.interview ? 'да' : 'нет'}. Приём: ${u.acceptanceRate}.`,
    `Опубликованные требования: ${(u.admissionRequirements || []).join('; ') || '—'}.`,
    `Документы: ${(u.requiredDocuments || []).map((k) => DOC_TITLE_RU[k] || k).join(', ') || '—'}.`,
    `Портфолио — что вуз публично отмечает: ${signals.length ? signals.map((s) => SIGNAL_TITLES[s.id]).join(', ') : 'отдельных требований не публикует'}. Ценят: ${(u.admissions?.likes || []).join('; ') || '—'}.`,
    match ? `Соответствие профилю абитуриента (расчёт системы по опубликованным критериям, не прогноз решения комиссии): закрыто ${match.met}, частично ${match.partial}, не хватает ${match.missing}.\n${describeMatch(match)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Fact-only fallback: the same dimensions, written from the knowledge base without a model. */
function offlineDifferences(unis, matches) {
  const byTotal = [...unis].sort((a, b) => a.tuitionUSDPerYear + a.livingCostUSDPerYear - (b.tuitionUSDPerYear + b.livingCostUSDPerYear));
  const byDeadline = [...unis].map((u) => ({ u, iso: (opensAdmission(u.earlyDeadline) ? null : parseRuDeadlineIso(u.earlyDeadline)) || parseRuDeadlineIso(u.regularDeadline) })).filter((x) => x.iso).sort((a, b) => (a.iso < b.iso ? -1 : 1));
  const matchOf = (id) => matches.find((m) => m.universityId === id);
  const note = (fn) => unis.map((u) => ({ id: u.id, text: fn(u) }));
  const dims = [
    { key: 'requirements', summary: 'Опубликованные требования различаются по набору экзаменов, документов и дополнительных этапов.', notes: note((u) => (u.admissionRequirements || []).slice(0, 2).join('; ') || 'Требования не опубликованы в базе'), consider: 'Сверьте список требований с тем, что у вас уже есть.' },
    {
      key: 'deadlines',
      summary: byDeadline.length ? `Первый срок — у ${byDeadline[0].u.shortName}, последний — у ${byDeadline[byDeadline.length - 1].u.shortName}.` : 'Точные даты в базе не указаны.',
      notes: note((u) => [u.earlyDeadline && `ранний: ${deadlineFact(u.earlyDeadline)}`, `основной: ${deadlineFact(u.regularDeadline)}`].filter(Boolean).join('; ')),
      consider: 'Ранние сроки определяют, что нужно подготовить в первую очередь.',
    },
    { key: 'cost', summary: `Полная стоимость в год — от ${usd(byTotal[0].tuitionUSDPerYear + byTotal[0].livingCostUSDPerYear)} (${byTotal[0].shortName}) до ${usd(byTotal[byTotal.length - 1].tuitionUSDPerYear + byTotal[byTotal.length - 1].livingCostUSDPerYear)} (${byTotal[byTotal.length - 1].shortName}) до учёта стипендий.`, notes: note((u) => `обучение ${usd(u.tuitionUSDPerYear)} + проживание ${usd(u.livingCostUSDPerYear)}`), consider: 'Сопоставьте стоимость со своим бюджетом с учётом возможного финансирования.' },
    { key: 'scholarships', summary: `Полное покрытие возможно в ${unis.filter((u) => u.hasFullGrantOrScholarship).length} из ${unis.length} вузов.`, notes: note((u) => `${u.scholarshipName} (${AID_RU[u.financialAidType] || u.financialAidType})`), consider: 'Уточните условия и сроки стипендии на официальном портале.' },
    { key: 'exams', summary: 'Наборы экзаменов и минимальные баллы отличаются.', notes: note((u) => [asksIelts(u) ? `IELTS ${u.minIelts}+` : 'без IELTS', u.minSat && `SAT ${u.minSat}+`, u.minUnt && `ЕНТ ${u.minUnt}+`, u.admissions?.interview && 'интервью'].filter(Boolean).join(', ')), consider: 'Одни экзамены можно использовать сразу для нескольких вузов.' },
    { key: 'portfolio', summary: 'Вузы по-разному описывают, что ценят в портфолио.', notes: note((u) => universitySignals(u).map((s) => SIGNAL_TITLES[s.id]).join(', ') || 'отдельных требований не публикует'), consider: 'Сильнее всего работают достижения, которые отмечают сразу несколько выбранных вузов.' },
    { key: 'profileFit', summary: 'Расчёт по опубликованным критериям — не прогноз решения комиссии.', notes: note((u) => { const m = matchOf(u.id); return m ? `закрыто ${m.met}, частично ${m.partial}, не хватает ${m.missing}` : 'нет данных'; }), consider: 'Смотрите, каких требований не хватает, — это и есть план подготовки.' },
  ];
  return { overview: '', dimensions: dims, tradeoffs: [], questions: [], dataGaps: ['Даты и суммы в базе — ориентир; перед подачей проверьте их на официальных порталах.'] };
}

export async function explainUniversityDifferences({ userId, profile, universityIds, language = 'ru', uiState }) {
  const ids = universityIds.filter((id) => UNIVERSITY_BY_ID.has(id)).slice(0, 6);
  const ctx = await buildUserContext({ userId, profile, uiState });
  const p = ctx.profile || profile;
  const unis = ids.map((id) => UNIVERSITY_BY_ID.get(id));
  const items = ctx.portfolio.map((it) => ({ ...it, preScore: scoreItem(it).score }));
  const matches = unis.map((u) => matchPortfolio(p, items, ctx.documents, u));
  const base = { universityIds: ids };
  if (!isLlmConfigured() || ids.length < 2) return { ...base, ...offlineDifferences(unis, matches), model: 'offline-rules' };

  const system = `${persona(language)}
Ты помогаешь абитуриенту самостоятельно выбрать между университетами. Объясни РАЗЛИЧИЯ между ними по фактам и по его профилю.
Строгие правила:
- НЕ выбирай лучший или худший вуз, НЕ ставь места, баллы, оценки и рейтинги, НЕ пиши «X лучше Y».
- Используй только факты из данных ниже; если факта нет — прямо напиши, что данных нет и что нужно проверить на портале.
- Формулируй выводы условно: «если для вас важнее …, то обратите внимание на …».
- Про шансы не обещай ничего: соответствие профилю — это сверка с опубликованными критериями, а не прогноз решения.
Верни СТРОГО JSON (все строки — на ${langName(language)} языке):
{
  "overview": string,       // 3–4 предложения: главные различия именно для этого абитуриента
  "dimensions": [            // ровно 7 блоков с ключами: requirements, deadlines, cost, scholarships, exams, portfolio, profileFit
    { "key": string, "summary": string /* 1–2 предложения: в чём различие */, "notes": [ { "id": string /* id вуза */, "text": string /* факт по этому вузу, до 25 слов */ } ] /* по одному на каждый вуз */, "consider": string /* что это значит для решения, условно */ }
  ],
  "tradeoffs": string[],     // 2–4 условных компромисса «если приоритет — …»
  "questions": string[],     // 3–4 вопроса, которые стоит задать себе перед решением
  "dataGaps": string[]       // чего нет в данных и что проверить на официальных порталах
}`;
  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'compact', language })}

# СРАВНИВАЕМЫЕ УНИВЕРСИТЕТЫ (факты из базы)
${unis.map((u, i) => universityFactSheet(u, matches[i])).join('\n\n')}`;
  const fallbackPrompt = { system, messages: [{ role: 'user', content: `${describeProfile(p)}\n\n${unis.map((u, i) => universityFactSheet(u, matches[i]).slice(0, 1400)).join('\n\n')}` }] };

  let data = null;
  let model = 'offline-rules';
  try {
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', maxTokens: 6000, temperature: 0.3, timeoutMs: 120_000, fallback: fallbackPrompt });
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    console.warn('[ai] explainUniversityDifferences failed:', err.message);
  }
  const offline = offlineDifferences(unis, matches);
  if (!data || !Array.isArray(data.dimensions)) return { ...base, ...offline, model };

  const cleanNotes = (notes) => (Array.isArray(notes) ? notes : []).filter((n) => n && ids.includes(n.id) && typeof n.text === 'string').map((n) => ({ id: n.id, text: n.text.trim().slice(0, 400) }));
  const strings = (arr, n) => (Array.isArray(arr) ? arr.map((x) => String(x || '').trim()).filter(Boolean).slice(0, n) : []);
  const dimensions = COMPARE_DIMENSIONS.map((key) => {
    const ai = data.dimensions.find((d) => d && d.key === key);
    const fb = offline.dimensions.find((d) => d.key === key);
    const notes = cleanNotes(ai?.notes);
    return { key, summary: String(ai?.summary || fb.summary).trim(), notes: notes.length ? notes : fb.notes, consider: String(ai?.consider || fb.consider).trim() };
  });
  const output = {
    ...base,
    overview: String(data.overview || '').trim(),
    dimensions,
    tradeoffs: strings(data.tradeoffs, 5),
    questions: strings(data.questions, 5),
    dataGaps: strings(data.dataGaps, 5).length ? strings(data.dataGaps, 5) : offline.dataGaps,
    model,
  };
  await persistAnalysis(userId, 'comparison_insights', { universityIds: ids, language }, output);
  return output;
}

// ---------------------------------------------------------------------------
// Portfolio feedback against the published criteria of the selected universities (JSON)
// ---------------------------------------------------------------------------

function offlinePortfolioFeedback({ unis, matches, relevant, areas, olympiads }) {
  const nameOf = (id) => UNIVERSITY_BY_ID.get(id)?.shortName || id;
  const sum = (k) => matches.reduce((n, m) => n + m[k], 0);
  const strong = relevant.filter((r) => r.score >= 55).slice(0, 3);
  return {
    summary: unis.length
      ? `По опубликованным критериям выбранных вузов (${unis.map((u) => u.shortName).join(', ')}): закрыто ${sum('met')} требований, частично ${sum('partial')}, не хватает ${sum('missing')}. Это сверка с критериями, а не прогноз решения комиссии.`
      : 'Добавьте университеты в список, чтобы сравнить портфолио с их критериями.',
    strengths: strong.map((r) => ({ text: `«${r.title}» — одна из самых релевантных записей для выбранного направления.`, items: [r.title] })),
    gaps: areas.filter((a) => a.kind === 'signal' && a.status === 'missing').slice(0, 4).map((a) => ({ text: `Нет записей в категории «${SIGNAL_TITLES[a.id] || a.id}».`, why: `Это отмечают: ${a.universities.map(nameOf).join(', ')}.` })),
    relevant: relevant.slice(0, 3).map((r) => ({ title: r.title, why: r.valuedBy.length ? `Тип достижения ценят ${r.valuedBy.map(nameOf).join(', ')}.` : 'Связано с выбранным направлением.' })),
    develop: areas.filter((a) => a.kind === 'signal' && a.status === 'partial').slice(0, 3).map((a) => ({ text: `Усилить категорию «${SIGNAL_TITLES[a.id] || a.id}».`, how: 'Добавьте уровень, результат и подтверждающий документ или ссылку.' })),
    addDocuments: [
      ...new Set(matches.flatMap((m) => m.checks.filter((c) => c.group === 'documents' && c.status === 'missing' && c.docKind).map((c) => DOC_TITLE_RU[c.docKind] || c.docKind))),
      ...(areas.find((a) => a.id === 'proof')?.items || []).map((it) => `Подтверждение для «${it.title}» (диплом, сертификат или ссылка)`),
    ].slice(0, 6),
    addActivities: olympiads.slice(0, 3).map((r) => `${r.olympiad.shortName} — ${r.reasons[0] || r.olympiad.benefits[0] || ''}`.trim()),
    perUniversity: matches.map((m) => ({ id: m.universityId, alignment: m.coverage === null ? 'partial' : m.coverage >= 75 ? 'strong' : m.coverage >= 45 ? 'partial' : 'weak', comment: `Закрыто ${m.met}, частично ${m.partial}, не хватает ${m.missing}.` })),
    recommendations: areas.slice(0, 4).map((a) => ({
      title: a.kind === 'proof' ? 'Добавить подтверждения к записям' : a.kind === 'numbers' ? 'Добавить цифры в описания' : a.kind === 'academic' ? `Подтянуть требование: ${a.id.toUpperCase()}` : `Развить: ${SIGNAL_TITLES[a.id] || a.id}`,
      detail: a.items?.length ? `Записи: ${a.items.map((i) => `«${i.title}»`).join(', ')}.` : a.universities.length ? `Важно для: ${a.universities.map(nameOf).join(', ')}.` : '',
      priority: a.status === 'missing' ? 'high' : 'medium',
    })),
  };
}

export async function portfolioFeedback({ userId, profile, universityIds = [], language = 'ru', uiState }) {
  const ctx = await buildUserContext({ userId, profile, uiState });
  const p = ctx.profile || profile;
  const ids = (universityIds.length ? universityIds : p?.targetUniversityIds || []).filter((id) => UNIVERSITY_BY_ID.has(id)).slice(0, 6);
  const unis = ids.map((id) => UNIVERSITY_BY_ID.get(id));
  const items = ctx.portfolio.map((it) => ({ ...it, preScore: scoreItem(it).score }));
  const matches = unis.map((u) => matchPortfolio(p, items, ctx.documents, u));
  const relevant = rankRelevantItems(p, items, unis);
  const areas = developmentAreas(matches, items);
  const fieldId = fieldForMajors(p?.targetMajors);
  const rubric = FIELD_RUBRICS[fieldId];
  const olympiads = recommendOlympiads(p, { limit: 6 });
  const base = { universityIds: ids, field: fieldId, fieldTitle: rubric.title };
  const offline = () => ({ ...base, ...offlinePortfolioFeedback({ unis, matches, relevant, areas, olympiads }), model: 'offline-rules' });
  if (!isLlmConfigured()) return offline();

  const system = `${persona(language)}
Ты — наставник по портфолио. Дай абитуриенту КОНКРЕТНЫЙ фидбек по его портфолио относительно опубликованных критериев выбранных университетов и направления «${rubric.title}».
Правила:
- Ссылайся на конкретные записи портфолио по их названиям; не выдумывай записей, которых нет.
- Никаких общих советов вроде «участвуйте в олимпиадах» — называй конкретные олимпиады/конкурсы из каталога ниже, конкретные типы проектов и документов.
- Не обещай поступление и не оценивай шансы: пиши «по опубликованным критериям», «может усилить», «стоит показать».
- Пример нужного тона: «В профиле уже есть несколько технических проектов. Для выбранного направления можно дополнительно показать исследовательскую деятельность — например, через научный проект или профильную олимпиаду».
Верни СТРОГО JSON (все строки — на ${langName(language)} языке):
{
  "summary": string,                                   // 3–4 предложения
  "strengths": [ { "text": string, "items": string[] /* названия записей */ } ],   // 2–4
  "gaps": [ { "text": string, "why": string /* какой вуз/критерий это отмечает */ } ],  // 1–4 возможных пробела
  "relevant": [ { "title": string /* название записи */, "why": string } ],     // до 3 самых релевантных направлению записей
  "develop": [ { "text": string, "how": string /* конкретный способ */ } ],     // 2–4
  "addDocuments": string[],                            // документы и подтверждения, которые стоит добавить
  "addActivities": string[],                           // активности, которые стоит добавить (конкретные названия)
  "perUniversity": [ { "id": string, "alignment": "strong"|"partial"|"weak", "comment": string /* 1–2 предложения: насколько профиль соответствует опубликованным требованиям этого вуза */ } ],
  "recommendations": [ { "title": string, "detail": string, "priority": "high"|"medium"|"low" } ]   // 3–5 конкретных шагов
}`;
  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'full', language })}

# РЕЛЕВАНТНОСТЬ ЗАПИСЕЙ НАПРАВЛЕНИЮ «${rubric.title}» (расчёт системы, 0–100)
${relevant.map((r) => `- «${r.title}» (${r.type}): ${r.score}; ${r.reasons.join(', ')}${r.valuedBy.length ? `; тип ценят: ${r.valuedBy.join(', ')}` : ''}`).join('\n') || 'записей нет'}

# СВЕРКА С ОПУБЛИКОВАННЫМИ КРИТЕРИЯМИ ВУЗОВ
${unis.map((u, i) => `## ${u.name} [id: ${u.id}]\nЦенят: ${(u.admissions?.likes || []).join('; ') || '—'}\n${describeMatch(matches[i])}`).join('\n\n') || 'Вузы не выбраны.'}

# ЧТО СТОИТ РАЗВИТЬ (расчёт системы)
${areas.map((a) => `- ${a.kind === 'signal' ? SIGNAL_TITLES[a.id] || a.id : a.id}: ${a.status}${a.universities.length ? ` (${a.universities.join(', ')})` : ''}${a.items?.length ? ` — записи: ${a.items.map((x) => `«${x.title}»`).join(', ')}` : ''}`).join('\n') || '—'}

# ЧТО КОМИССИИ СФЕРЫ ОЖИДАЮТ УВИДЕТЬ
${rubric.signature.map((s) => `- ${s}`).join('\n')}

# ПОДХОДЯЩИЕ ОЛИМПИАДЫ И КОНКУРСЫ ИЗ КАТАЛОГА
${olympiads.map((r) => summarizeOlympiadCompact(r.olympiad)).join('\n')}`;
  const fallbackPrompt = { system, messages: [{ role: 'user', content: `${describeProfile(p)}\n\nЗаписи: ${relevant.map((r) => `«${r.title}» ${r.score}`).join('; ') || 'нет'}\n\n${unis.map((u, i) => `${u.shortName} [${u.id}]: ${describeMatch(matches[i]).slice(0, 900)}`).join('\n\n')}\n\nКаталог: ${olympiads.map((r) => r.olympiad.shortName).join(', ')}` }] };

  let data = null;
  let model = 'offline-rules';
  try {
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', maxTokens: 6000, temperature: 0.35, timeoutMs: 120_000, fallback: fallbackPrompt });
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    console.warn('[ai] portfolioFeedback failed:', err.message);
  }
  if (!data || typeof data.summary !== 'string') return { ...offline(), model };

  const strings = (arr, n) => (Array.isArray(arr) ? arr.map((x) => String(x || '').trim()).filter(Boolean).slice(0, n) : []);
  const objects = (arr, n, pick) => (Array.isArray(arr) ? arr.filter((x) => x && typeof x === 'object').map(pick).filter(Boolean).slice(0, n) : []);
  const output = {
    ...base,
    summary: data.summary.trim(),
    strengths: objects(data.strengths, 5, (x) => (x.text ? { text: String(x.text).trim(), items: strings(x.items, 4) } : null)),
    gaps: objects(data.gaps, 5, (x) => (x.text ? { text: String(x.text).trim(), why: String(x.why || '').trim() } : null)),
    relevant: objects(data.relevant, 3, (x) => (x.title ? { title: String(x.title).trim(), why: String(x.why || '').trim() } : null)),
    develop: objects(data.develop, 5, (x) => (x.text ? { text: String(x.text).trim(), how: String(x.how || '').trim() } : null)),
    addDocuments: strings(data.addDocuments, 6),
    addActivities: strings(data.addActivities, 6),
    perUniversity: objects(data.perUniversity, 6, (x) => (ids.includes(x.id) ? { id: x.id, alignment: ['strong', 'partial', 'weak'].includes(x.alignment) ? x.alignment : 'partial', comment: String(x.comment || '').trim() } : null)),
    recommendations: objects(data.recommendations, 6, (x) => (x.title ? { title: String(x.title).trim(), detail: String(x.detail || '').trim(), priority: ['high', 'medium', 'low'].includes(x.priority) ? x.priority : 'medium' } : null)),
    model,
  };
  await persistAnalysis(userId, 'portfolio_feedback', { universityIds: ids, language }, output);
  return output;
}

// ---------------------------------------------------------------------------
// Motivation letter builder: feedback on the applicant's own text, stage by stage (JSON)
// ---------------------------------------------------------------------------

export const ESSAY_STAGES = ['hook', 'projects', 'university', 'future', 'all'];
const ESSAY_STAGE_TITLES = { hook: 'Импульс', projects: 'Проекты', university: 'Выбор вуза', future: 'Перспективы', all: 'Всё письмо' };
const CLICHE_RE = /(с (самого )?детства|с юных лет|с малых лет|всегда мечтал\S*|всю жизнь мечтал\S*|мечта\S* с детства|моя страсть|страсть к|изменить мир|since (i was )?(a )?(child|kid)|always dreamed|my passion|change the world|с ранних лет)/i;
const ESSAY_TYPES = ['generic', 'cliche', 'no_example', 'no_link', 'no_result', 'weak_university_link', 'logic', 'other'];

const txt = (v) => String(v ?? '').trim();

/** Stage text in a labelled form the model (and the checks) can read. */
export function essayStageText(stage, s = {}, uni = null) {
  const parts = [];
  if (stage === 'hook' || stage === 'all') parts.push(`## Импульс\n${txt(s.hook) || '—'}`);
  if (stage === 'projects' || stage === 'all') {
    const projects = (Array.isArray(s.projects) ? s.projects : []).filter((pr) => Object.values(pr || {}).some((v) => txt(v)));
    parts.push(
      `## Проекты\n${
        projects
          .map((pr, i) => `Проект ${i + 1} «${txt(pr.title) || 'без названия'}»: проблема — ${txt(pr.problem) || '—'}; роль — ${txt(pr.role) || '—'}; технологии/методы — ${txt(pr.methods) || '—'}; результат — ${txt(pr.result) || '—'}; навыки — ${txt(pr.skills) || '—'}; связь с направлением — ${txt(pr.link) || '—'}`)
          .join('\n') || '—'
      }`,
    );
  }
  if (stage === 'university' || stage === 'all') {
    const u = s.university || {};
    parts.push(
      `## Выбор вуза\nВуз: ${uni ? uni.name : '—'}; программа: ${txt(u.program) || '—'}\nПочему этот вуз: ${txt(u.whyUniversity) || '—'}\nПочему эта программа: ${txt(u.whyProgram) || '—'}\nОсобенности программы: ${txt(u.features) || '—'}\nВозможности вуза и цели: ${txt(u.opportunities) || '—'}\nСвязь с предыдущим опытом: ${txt(u.experienceLink) || '—'}`,
    );
  }
  if (stage === 'future' || stage === 'all') {
    const f = s.future || {};
    parts.push(
      `## Перспективы\nАкадемические цели: ${txt(f.academic) || '—'}\nПрофессиональные цели: ${txt(f.professional) || '—'}\nНаправление развития: ${txt(f.direction) || '—'}\nКакие проблемы хочет решать: ${txt(f.problems) || '—'}\nКак поможет обучение: ${txt(f.howHelps) || '—'}`,
    );
  }
  return parts.join('\n\n');
}

/** The applicant's own texts of a stage (the university id is not text). */
export function essayStageTexts(stage, s = {}) {
  const all = stage === 'all';
  const texts = [];
  if (all || stage === 'hook') texts.push(txt(s.hook));
  if (all || stage === 'projects') for (const pr of Array.isArray(s.projects) ? s.projects : []) texts.push(...Object.values(pr || {}).map(txt));
  if (all || stage === 'university') texts.push(...Object.entries(s.university || {}).filter(([k]) => k !== 'universityId').map(([, v]) => txt(v)));
  if (all || stage === 'future') texts.push(...Object.values(s.future || {}).map(txt));
  return texts.filter(Boolean);
}

/** Plain checks that do not need a model: clichés, missing results, a university reason that never names it. */
export function essayChecks(stage, s = {}, uni = null) {
  const issues = [];
  const all = stage === 'all';
  for (const t of essayStageTexts(stage, s)) {
    const m = CLICHE_RE.exec(t);
    if (m) {
      issues.push({ type: 'cliche', quote: m[0], comment: 'Шаблонная формулировка — комиссии встречают её в тысячах писем.', suggestion: 'Замените её конкретным моментом: что именно произошло, когда и что вы тогда сделали.' });
      break;
    }
  }
  if ((all || stage === 'hook') && txt(s.hook) && txt(s.hook).length < 200) {
    issues.push({ type: 'no_example', quote: '', comment: 'Импульс описан слишком коротко — не видно конкретной ситуации.', suggestion: 'Опишите одну сцену: где вы были, какую проблему увидели и какой вопрос у вас возник.' });
  }
  if (all || stage === 'projects') {
    (s.projects || []).forEach((pr, i) => {
      if (!Object.values(pr || {}).some((v) => txt(v))) return;
      const name = txt(pr.title) || `Проект ${i + 1}`;
      if (!txt(pr.result)) issues.push({ type: 'no_result', quote: name, comment: `У проекта «${name}» не указан результат.`, suggestion: 'Добавьте, что изменилось благодаря проекту: цифры, пользователи, награда, вывод исследования.' });
      else if (!/\d/.test(pr.result)) issues.push({ type: 'generic', quote: txt(pr.result).slice(0, 80), comment: `Результат проекта «${name}» без измеримых данных.`, suggestion: 'Если есть цифры (сколько людей, сколько времени, какой рост) — добавьте их.' });
      if (!txt(pr.link)) issues.push({ type: 'no_link', quote: name, comment: `Не показано, как проект «${name}» связан с выбранным направлением.`, suggestion: 'Одной фразой свяжите навык из проекта с тем, что вы будете изучать.' });
    });
  }
  if (all || stage === 'university') {
    const u = s.university || {};
    if (!uni) issues.push({ type: 'weak_university_link', quote: '', comment: 'Не выбран университет — мотивацию не с чем связать.', suggestion: 'Выберите вуз из своего списка.' });
    else if (txt(u.whyUniversity)) {
      const markers = [uni.name, uni.shortName, uni.nativeName, ...(uni.flagshipPrograms || []), ...(uni.campus?.internalProjects || []).map((x) => x.split(/[—(–-]/)[0]), ...(uni.campus?.studentClubs || [])]
        .filter(Boolean)
        .map((x) => x.trim().toLowerCase())
        .filter((x) => x.length >= 3);
      const text = `${u.whyUniversity} ${u.features || ''} ${u.opportunities || ''}`.toLowerCase();
      if (!markers.some((mk) => text.includes(mk))) issues.push({ type: 'weak_university_link', quote: txt(u.whyUniversity).slice(0, 80), comment: 'Объяснение подходит к любому вузу — не названо ничего специфичного для этого университета.', suggestion: 'Назовите конкретную программу, лабораторию, проект или клуб этого вуза и объясните, чем они вам нужны.' });
    }
    if (uni && !txt(u.experienceLink)) issues.push({ type: 'no_link', quote: '', comment: 'Не показана связь предыдущего опыта с выбранной программой.', suggestion: 'Свяжите один из своих проектов с конкретной частью программы.' });
  }
  if ((all || stage === 'future') && !txt(s.future?.howHelps) && Object.values(s.future || {}).some((v) => txt(v))) {
    issues.push({ type: 'no_link', quote: '', comment: 'Цели есть, но не показано, как обучение в выбранном вузе поможет их достичь.', suggestion: 'Назовите, какие знания или возможности вуза нужны для каждой цели.' });
  }
  return issues;
}

export async function essayFeedback({ userId, stage, sections, universityId, profile, language = 'ru', uiState }) {
  const uni = universityId ? UNIVERSITY_BY_ID.get(universityId) || null : null;
  const checks = essayChecks(stage, sections, uni);
  const text = essayStageText(stage, sections, uni);
  const base = { stage, checks };
  if (!isLlmConfigured()) return { ...base, summary: '', strengths: [], issues: checks, questions: [], model: 'offline-rules' };

  const ctx = await buildUserContext({ userId, profile, uiState });
  const system = `${persona(language)}
Ты — редактор мотивационных писем (Personal Statement). Абитуриент пишет письмо сам по модульной структуре: Импульс → Проекты → Выбор вуза → Перспективы. Сейчас нужен разбор этапа «${ESSAY_STAGE_TITLES[stage]}».
Строгие правила:
- НЕ пиши эссе и абзацы за автора и не переписывай его текст целиком. Помогай ему улучшить СОБСТВЕННЫЙ текст.
- В "suggestion" — указание, что сделать; допускается максимум одна короткая фраза-образец.
- Указывай, где текст слишком общий, где шаблонные формулировки, где не хватает конкретного примера, где нет связи опыта со специальностью, где стоит добавить результат проекта, где мотивация не связана с вузом, где нарушена логика.
- Сверяйся с реальным профилем и портфолио: если в портфолио есть сильная история, которой нет в тексте, — скажи об этом.
- Цитаты ("quote") — точные фрагменты текста автора до 15 слов или пустая строка.
Верни СТРОГО JSON (все строки — на ${langName(language)} языке):
{
  "summary": string,          // 2–3 предложения о состоянии этапа
  "strengths": string[],      // 1–3 конкретные сильные стороны
  "issues": [ { "type": "generic"|"cliche"|"no_example"|"no_link"|"no_result"|"weak_university_link"|"logic"|"other", "quote": string, "comment": string, "suggestion": string } ],  // 2–6
  "questions": string[]       // 2–4 наводящих вопроса, чтобы автор добавил конкретики
}`;
  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'compact', language })}

${uni ? `# ВЫБРАННЫЙ УНИВЕРСИТЕТ\n${summarizeUniversity(uni)}\n` : ''}
# ЗАМЕЧАНИЯ АВТОМАТИЧЕСКОЙ ПРОВЕРКИ (учти, не повторяй дословно)
${checks.map((c) => `- ${c.type}: ${c.comment}`).join('\n') || '—'}

# ТЕКСТ АВТОРА (этап «${ESSAY_STAGE_TITLES[stage]}»)
"""
${text.slice(0, 12_000)}
"""`;
  const fallbackPrompt = { system, messages: [{ role: 'user', content: `${describeProfile(ctx.profile)}\n\n${uni ? `Вуз: ${uni.name}. Программы: ${uni.flagshipPrograms.join(', ')}.\n` : ''}Текст:\n${text.slice(0, 5000)}` }] };

  let data = null;
  let model = 'offline-rules';
  try {
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', maxTokens: 3000, temperature: 0.35, timeoutMs: 90_000, fallback: fallbackPrompt });
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    console.warn('[ai] essayFeedback failed:', err.message);
  }
  if (!data || !Array.isArray(data.issues)) return { ...base, summary: '', strengths: [], issues: checks, questions: [], model };

  const issues = data.issues
    .filter((x) => x && typeof x === 'object' && (x.comment || x.suggestion))
    .slice(0, 8)
    .map((x) => ({ type: ESSAY_TYPES.includes(x.type) ? x.type : 'other', quote: String(x.quote || '').trim().slice(0, 160), comment: String(x.comment || '').trim(), suggestion: String(x.suggestion || '').trim() }));
  const output = {
    ...base,
    summary: String(data.summary || '').trim(),
    strengths: (Array.isArray(data.strengths) ? data.strengths : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 4),
    issues: issues.length ? issues : checks,
    questions: (Array.isArray(data.questions) ? data.questions : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 5),
    model,
  };
  await persistAnalysis(userId, 'essay_stage', { stage, universityId, language }, { summary: output.summary });
  return output;
}

// ---------------------------------------------------------------------------
// Olympiad advice (narrative on top of the deterministic recommender)
// ---------------------------------------------------------------------------

const ASK_LEVEL_RU = { none: 'ещё не участвовал(а)', school: 'школьный этап', city: 'город или область', republican: 'республиканский уровень', international: 'международный уровень' };

/** One competition of the shortlist with everything the model may cite. */
function olympiadSheet(r, levelId) {
  const o = r.olympiad;
  return `${summarizeOlympiadCompact(o)}
  соответствие ${r.fit}%: ${r.reasons.join('; ')}; ступень по расчёту платформы: ${stageOf(o, levelId)}; сложность ${o.difficulty}/5; сезон начнётся через ${r.nextActiveInMonths} мес.
  Кто может участвовать: ${o.eligibility} Этапы: ${o.timeline.stages}. Совет: ${o.tips}`;
}

/**
 * «Куда пойти»: which competitions to enter and what to start with. `ask` is what the pupil chose in the helper
 * (themes, a class, their experience, a wish in their own words); without it the advice follows the profile.
 * The shortlist comes from the recommender, so the model chooses among competitions this pupil can really enter;
 * with the model switched off or silent the same shortlist is turned into the advice by rules.
 */
// «Куда пойти» is asked by a pupil on a phone. The model gets one fair try and the whole answer a bounded time:
// a model that hangs is not waited for — the same shortlist is then answered by the rules, and the page says so.
const ADVICE_FIRST_TRY_MS = 50_000;
const ADVICE_BUDGET_MS = 80_000;

export async function olympiadAdvice({ userId, profile, language = 'ru', uiState, limit = 8, ask = null }) {
  const ctx = await buildUserContext({ userId, profile, uiState });
  const p = ctx.profile || profile;
  const options = askOptions(ask);
  const picks = recommendOlympiads(p, { limit: Math.max(limit + 6, 14), ...options });
  const levelId = ask?.level || p?.olympiadLevel || 'none';
  const base = { recommendations: picks.map((r) => ({ id: r.olympiad.id, fit: r.fit, reasons: r.reasons, nextActiveInMonths: r.nextActiveInMonths })) };
  const withNames = (list) => list.filter((x) => x && OLYMPIAD_BY_ID.has(x.id)).map((x) => ({ ...x, name: OLYMPIAD_BY_ID.get(x.id).shortName, url: OLYMPIAD_BY_ID.get(x.id).officialUrl }));
  const offline = (model = 'offline-rules') => {
    const built = offlineOlympiadAdvice(picks, { profile: p, ask, language, limit });
    return { ...base, ...built, picks: withNames(built.picks), model };
  };
  if (!isLlmConfigured() || !picks.length) return offline();

  const themes = (options.focus || []).map(labelSubject);
  const system = `${persona(language)}
Ты — наставник школьников по олимпиадам и соревнованиям. Тебя спрашивают: «Куда мне пойти?» Выбери из ОТБОРА ПЛАТФОРМЫ (только оттуда, по id) от 4 до ${limit} соревнований — не меньше 4, если в отборе их хватает, — и объясни выбор простыми словами — так, чтобы поняли школьник и его родители. Верни СТРОГО JSON (строки — на ${langName(language)} языке):
{
  "headline": string,        // одно предложение — прямой ответ: с какого соревнования начать уже сейчас и почему
  "summary": string,         // 3–5 предложений: почему эти соревнования подходят к интересам, классу и опыту; чего реально добиться за год; что это даст при поступлении
  "picks": [ { "id": string /* id из отбора */, "stage": "start" | "next" | "goal", "why": string, "whenToRegister": string, "prepPlan": string /* 2–3 предложения: с чего начать подготовку, сколько часов в неделю, первая промежуточная цель */, "targetResult": string } ],
  "firstSteps": string[],    // 3–4 шага на ближайший месяц, каждый начинается с глагола: найти кружок или наставника, собрать команду, открыть сайт, зарегистрироваться
  "yearPlan": string,        // план по месяцам на 12 месяцев короткими строками Markdown («- **Январь** — …»)
  "warnings": string[]       // перегруз, совпадение с экзаменами, расходы на взносы и поездки, нереалистичные цели
}
ПРАВИЛА:
- stage: «start» — можно войти в этом учебном году без опыта; «next» — следующий уровень после первого опыта; «goal» — цель на 1–2 года (попадают через отбор). Хотя бы одно соревнование — «start»; первыми в списке — «start».
- Если названа тема (например, робототехника), все picks — по этой теме, пока в отборе хватает подходящих. Не подменяй тему соседней.
- Если в «Своими словами» названо соревнование и оно есть в отборе — поставь его первым в picks и начни с него headline. Если начинать лучше с другого, прямо скажи почему.
- Учитывай класс и опыт из блока «Что спросили»: не предлагай соревнования не для этого класса и не ставь новичку целью на этот год международный финал.
- Командное соревнование: скажи прямо, что нужны команда и взрослый наставник, и где их искать (школьный кружок, центр робототехники или программирования в городе). Платное — назови взнос из отбора. Зарубежное без этапа в Казахстане — предупреди о расходах на поездку.
- Даты, взносы, условия и названия бери только из отбора. Чего в отборе нет — не придумывай, напиши «уточнить на официальном сайте».
- headline, why, whenToRegister, prepPlan, targetResult, firstSteps и warnings — обычный текст: без ссылок, без Markdown и без адресов в скобках. Соревнование называй так, как оно названо в отборе. Markdown — только в summary и yearPlan.
- Пиши коротко и по-человечески, без канцелярита и англицизмов; обращайся на «вы».`;
  const user = `# ЧТО СПРОСИЛИ
Темы: ${themes.join(', ') || 'не выбраны — подбирай по анкете'}.
Класс: ${ask?.college ? 'студент колледжа' : ask?.grade ? `${ask.grade} класс` : 'как в анкете'}.
Опыт участия: ${ASK_LEVEL_RU[levelId] || ASK_LEVEL_RU.none}.
Своими словами: ${ask?.note ? `«${ask.note}»` : '—'}

# ДАННЫЕ АБИТУРИЕНТА
${renderContext(ctx, { detail: 'full', language })}

# ОТБОР ПЛАТФОРМЫ (по теме, классу, опыту, предметам и целям; выбирать можно только отсюда)
${picks.map((r) => olympiadSheet(r, levelId)).join('\n')}

# ЦЕЛЕВЫЕ УНИВЕРСИТЕТЫ — что ценят
${(p?.targetUniversityIds || []).map((id) => UNIVERSITY_BY_ID.get(id)).filter(Boolean).map((u) => `- ${u.name}: ${u.admissions?.likes.join('; ')}`).join('\n') || '—'}`;
  const fallbackPrompt = {
    system,
    messages: [{ role: 'user', content: `Темы: ${themes.join(', ') || 'по анкете'}. Опыт: ${ASK_LEVEL_RU[levelId] || ASK_LEVEL_RU.none}. ${ask?.note ? `Пожелание: «${ask.note}».` : ''}\n${describeProfile(p)}\n\n# ОТБОР ПЛАТФОРМЫ\n${picks.slice(0, 8).map((r) => `${summarizeOlympiadCompact(r.olympiad)} (соответствие ${r.fit}%, ступень ${stageOf(r.olympiad, levelId)})`).join('\n')}` }],
  };

  let data = null;
  let model = 'offline-rules';
  try {
    const res = await withDeadline(
      completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', maxTokens: 4500, temperature: 0.4, timeoutMs: ADVICE_FIRST_TRY_MS, fallback: fallbackPrompt }),
      ADVICE_BUDGET_MS,
      'olympiadAdvice',
    );
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    console.warn('[ai] olympiadAdvice failed:', err.message);
  }
  // Only competitions of the shortlist, and at least four of them — see adviceFromModel.
  const built = adviceFromModel(data, picks, { profile: p, ask, language, limit });
  if (!built) return offline(model === 'offline-rules' ? model : `${model} → offline-rules`);
  const output = { ...base, ...built, model };
  await persistAnalysis(userId, 'olympiads', { language, ask }, output);
  return output;
}

// ---------------------------------------------------------------------------
// Document understanding (Gemini reads the uploaded scan)
// ---------------------------------------------------------------------------

export async function summarizeDocument({ buffer, mimeType, kind, fileName }) {
  if (!isGeminiConfigured() || !GEMINI_READABLE_MIME.has(mimeType) || buffer.length > 12 * 1024 * 1024) return null;
  const prompt = `Это документ абитуриента типа «${kind}» (файл ${fileName}). Извлеки только факты, важные для поступления: тип документа, на чьё имя, даты выдачи и действия, баллы/оценки по разделам, учебное заведение/организация, язык документа, есть ли печать/подпись/апостиль, что вызывает сомнение (нечитаемо, истёк срок, несоответствие). Ответь на русском 2–4 предложениями без вступлений. Если файл не является таким документом — напиши, что это на самом деле.`;
  try {
    const parts = mimeType === 'text/plain' ? [{ text: `${prompt}\n\nСодержимое:\n${buffer.toString('utf8').slice(0, 20_000)}` }] : [{ text: prompt }, inlineFilePart(buffer, mimeType)];
    const res = await complete({ messages: [{ role: 'user', parts }], tier: 'fast', temperature: 0.1, maxTokens: 400, geminiOnly: true, timeoutMs: 40_000 });
    return res.content.slice(0, 1200);
  } catch (err) {
    console.warn('[ai] summarizeDocument failed:', err.message?.slice(0, 120));
    return null;
  }
}

// ---------------------------------------------------------------------------
// News & social analysis for a single university
// ---------------------------------------------------------------------------

export async function analyzeUniversityNews(uni, { language = 'ru' } = {}) {
  const cacheKey = `ai:news:${uni.id}:${language}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };

  const news = await getUniversityNews(uni, { limit: 12 });
  if (!isLlmConfigured()) {
    return { universityId: uni.id, headlines: news.items, summary: 'AI не настроен — показаны только заголовки.', implications: [], sources: news.items.map((n) => n.link), model: 'offline' };
  }
  const headlines = news.items.slice(0, 10).map((n) => `- ${n.title.slice(0, 140)} (${n.source || 'news'}, ${n.pubDate?.slice(0, 10) || ''}) ${n.link}`).join('\n') || '— заголовков нет —';
  const system = `${persona(language)}\nТы — аналитик приёмных кампаний. По заголовкам новостей сделай выжимку для абитуриента из Казахстана. Не выдумывай факты, которых нет в заголовках и базе; если данных мало — скажи об этом.`;
  const user = `Университет: ${summarizeUniversity(uni)}\n\nЗаголовки за последние месяцы:\n${headlines}\n\nВерни строго JSON: {"summary": string /*5–7 предложений*/, "implications": string[] /*3–5 пунктов: что это значит для абитуриента 2026/27*/, "sentiment": "positive"|"neutral"|"negative", "sources": string[] /*URL из заголовков*/}`;

  let data = null;
  let model = 'offline';
  try {
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', temperature: 0.3, maxTokens: 1800, fallback: { system, messages: [{ role: 'user', content: user.slice(0, 5000) }] } });
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    data = { summary: `Не удалось выполнить AI-анализ (${err.message}). Ниже — свежие заголовки.`, implications: [], sentiment: 'neutral', sources: [] };
  }
  data = data && typeof data.summary === 'string' ? data : { summary: 'Модель вернула нечитаемый ответ. Ниже — свежие заголовки.', implications: [], sentiment: 'neutral', sources: [] };
  const payload = {
    universityId: uni.id,
    headlines: news.items,
    fetchedAt: news.fetchedAt,
    ...data,
    sources: [...new Set([...(data.sources || []), ...news.items.map((n) => n.link)])].filter(Boolean).slice(0, 15),
    model,
    cached: false,
  };
  if (Array.isArray(data.implications) && !data.summary.trim().startsWith('{') && !data.summary.startsWith('Не удалось')) await cacheSet(cacheKey, payload, config.cache.newsMs);
  return payload;
}

export async function analyzeUniversitySocial(uni, { language = 'ru' } = {}) {
  const cacheKey = `ai:social:${uni.id}:${language}`;
  const cached = await cacheGet(cacheKey);
  if (cached) return { ...cached, cached: true };

  const signals = await getSocialSignals(uni);
  if (!isLlmConfigured()) return { universityId: uni.id, signals, summary: 'AI не настроен — показаны только собранные сигналы.', model: 'offline' };

  const compactSignals = signals.platforms.map((p) => ({
    platform: p.platform,
    available: p.available,
    title: p.title?.slice(0, 80),
    description: p.description?.slice(0, 200),
    followers: p.followers ?? p.subscribers ?? null,
    posts: p.posts ?? null,
    recentVideos: (p.recentVideos || []).slice(0, 6).map((v) => `${v.title.slice(0, 80)} (${v.published?.slice(0, 10)}, ${v.views} views)`),
  }));
  const links = Object.entries(uni.links || {}).filter(([k]) => ['instagram', 'tiktok', 'youtube'].includes(k)).map(([k, v]) => `${k}: ${v}`).join('; ');
  const system = `${persona(language)}\nТы — медиа-аналитик. По публичным сигналам оцени соцсети университета для абитуриента из Казахстана. Где данных нет — честно пиши «данные недоступны», не выдумывай цифры.`;
  const user = `Университет: ${uni.name} (${uni.country}). Страницы: ${links}.\nСигналы: ${JSON.stringify(compactSignals)}\n\nВерни строго JSON: {"summary": string, "presence": {"instagram": string, "tiktok": string, "youtube": string}, "whatTheyHighlight": string[], "tone": string, "forInternationalStudents": string, "redFlags": string[], "verdict": string /*1–2 предложения*/, "sources": string[]}`;

  let data = null;
  let model = 'offline';
  try {
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', temperature: 0.3, maxTokens: 1800, fallback: { system, messages: [{ role: 'user', content: user.slice(0, 4000) }] } });
    data = res.data;
    model = `${res.provider}:${res.model}`;
  } catch (err) {
    data = { summary: `Не удалось выполнить AI-анализ (${err.message}).` };
  }
  data = data && typeof data.summary === 'string' ? data : { summary: 'Модель вернула нечитаемый ответ.' };
  const payload = { universityId: uni.id, signals, ...data, model, cached: false };
  if (data.verdict && !data.summary.trim().startsWith('{')) await cacheSet(cacheKey, payload, config.cache.socialMs);
  return payload;
}

// ---------------------------------------------------------------------------
// Essay feedback — grounded in the applicant's real profile and portfolio
// ---------------------------------------------------------------------------

export async function reviewEssay({ userId, essay, universityId, profile, language = 'ru', uiState }) {
  const uni = universityId ? UNIVERSITY_BY_ID.get(universityId) : null;
  if (!isLlmConfigured()) return { score: null, strengths: [], weaknesses: ['AI не настроен'], suggestions: [], model: 'offline' };
  const ctx = await buildUserContext({ userId, profile, uiState });
  const system = `${persona(language)}
Ты — опытный ридер приёмной комиссии. Оцени эссе честно и конкретно, сверяя его с реальным профилем и портфолио абитуриента (замечай несоответствия и упущенные сильные истории). Верни СТРОГО JSON (строки — на ${langName(language)} языке):
{"score": number /*1–10*/, "verdict": string, "strengths": string[], "weaknesses": string[], "suggestions": string[] /*конкретные правки с примерами формулировок*/, "redFlags": string[] /*что комиссия не любит*/, "missedStories": string[] /*факты из портфолио/профиля, которые стоило бы использовать*/, "rewriteOpening": string /*улучшенный вариант первого абзаца в стиле автора*/}`;
  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'compact', language })}

${uni ? `# УНИВЕРСИТЕТ\n${summarizeUniversity(uni)}\n` : ''}
Универсальные красные флаги: ${UNIVERSAL_DISLIKES.map((d) => d.title).join('; ')}.

# ЭССЕ
"""
${essay.slice(0, 12_000)}
"""`;
  const fallbackPrompt = { system, messages: [{ role: 'user', content: `${describeProfile(ctx.profile)}\n\n${uni ? `Университет: ${uni.name}. Ценят: ${uni.admissions?.likes.join('; ')}.\n` : ''}Эссе:\n${essay.slice(0, 6000)}` }] };
  const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', maxTokens: 3000, temperature: 0.35, fallback: fallbackPrompt });
  const output = { ...(res.data || {}), model: `${res.provider}:${res.model}` };
  await persistAnalysis(userId, 'essay', { universityId, length: essay.length, language }, { ...output, verdict: output.verdict });
  return output;
}

// ---------------------------------------------------------------------------
// Translation (batched, cached)
// ---------------------------------------------------------------------------

export async function translateTexts(texts, targetLang) {
  if (!['kk', 'en', 'ru'].includes(targetLang)) targetLang = 'ru';
  const out = new Array(texts.length);
  const pending = [];
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i];
    if (!t || !t.trim()) {
      out[i] = t;
      continue;
    }
    const key = `tr:${targetLang}:${crypto.createHash('sha1').update(t).digest('hex')}`;
    const hit = await cacheGet(key);
    if (hit) out[i] = hit;
    else pending.push({ i, t, key });
  }
  if (!pending.length) return out;
  if (!isLlmConfigured()) {
    pending.forEach(({ i, t }) => (out[i] = t));
    return out;
  }
  const langRule = targetLang === 'kk' ? 'Таза әдеби қазақ тілі, орыс сөздерінсіз; терминдерді (IELTS, SAT, GPA, ҰБТ) өзгертпе.' : targetLang === 'en' ? 'Natural, concise English as used on a modern education product.' : 'Естественный литературный русский.';
  const CHUNK = 40;
  for (let c = 0; c < pending.length; c += CHUNK) {
    const chunk = pending.slice(c, c + CHUNK);
    const system = `Ты — профессиональный переводчик интерфейсов и образовательных текстов. Переведи каждый элемент массива на ${langName(targetLang)} язык, сохраняя смысл, цифры, названия университетов, Markdown-разметку и плейсхолдеры вида {name}. ${langRule} Верни JSON {"items": string[]} той же длины и в том же порядке. Никаких пояснений.`;
    try {
      const res = await completeJson({ system, messages: [{ role: 'user', content: JSON.stringify({ items: chunk.map((x) => x.t) }) }], tier: 'fast', maxTokens: 8000, temperature: 0.1, fallback: { system, messages: [{ role: 'user', content: JSON.stringify({ items: chunk.slice(0, 15).map((x) => x.t) }) }] } });
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      chunk.forEach(({ i, t, key }, j) => {
        const translated = typeof items[j] === 'string' && items[j].trim() ? items[j] : t;
        out[i] = translated;
        if (translated !== t) cacheSet(key, translated, config.cache.translationMs).catch(() => {});
      });
    } catch {
      chunk.forEach(({ i, t }) => (out[i] = t));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Offline fallback (no API key at all)
// ---------------------------------------------------------------------------

/**
 * Advisor without a language model: answers from the applicant's own data and the knowledge base — the
 * deadlines of their universities with days left, the platform's chance estimates, grants and scholarships
 * for their goal, the language study plan, the document checklist — so the chat stays useful offline.
 */
/** Words by which a question is about competitions — the same list picks the chat's answer contract. */
export const COMPETITION_WORDS = /олимпиад|конкурс|хакатон|соревнован|сорев|турнир|чемпионат|olympiad|competition|contest|tournament|championship|hackathon|\bvex\b|\bwro\b|\bfll\b|isef|izho|дарын|codeforces|жарыс|байқау|сайыс/i;

export function localAdvisorFallback(userMessage, language = 'ru', profile = null) {
  const q = (userMessage || '').toLowerCase();
  const L = OFFLINE_TEXT[language] || OFFLINE_TEXT.ru;
  const p = profile || {};
  const goal = p.studyGoal || (p.targetTrack === 'school' ? 'school' : p.targetTrack === 'college' ? 'college' : 'bachelor');
  const targets = (p.targetUniversityIds || []).map((id) => UNIVERSITY_BY_ID.get(id)).filter(Boolean).slice(0, 6);
  const has = (re) => re.test(q);
  const out = [];
  const named = mentionedCompetitions(userMessage);

  if (named.length || has(COMPETITION_WORDS)) {
    // A question about competitions is answered as one, whatever other words it has («когда регистрация на
    // VEX», «бесплатные олимпиады по английскому языку»). First — the competitions it names.
    // Of several divisions under one name («VEX») — the ones the class in the question may enter, when there are any.
    const grade = gradeFromText(userMessage);
    const forGrade = grade ? named.filter((o) => o.grades.includes(grade)) : [];
    const described = (forGrade.length ? forGrade : named).slice(0, 3);
    for (const o of described) {
      out.push(`**[${o.shortName}](${o.officialUrl})** — ${o.description}`, `- ${L.olympiadWho}: ${o.onlyFor ? `${o.onlyFor}. ` : ''}${o.eligibility}`, `- ${L.olympiadWhen}: ${o.timeline.registration}`, `- ${L.olympiadStages}: ${o.timeline.stages}`, `- ${L.olympiadCost}: ${o.cost}`);
      if (o.fromKazakhstan) out.push(`- ${L.olympiadFromKz}: ${o.fromKazakhstan.note}`);
      out.push(`- ${L.olympiadTip}: ${o.tips}`, '');
    }
    // The theme, the class and the wishes of the question («сыну 10 лет», «для 5 класса», «бесплатно», «онлайн»)
    // come before what the profile says.
    const focus = topicsOf(userMessage);
    const shown = new Set(described.map((o) => o.id));
    const recs = recommendOlympiads(p, { limit: 8, focus, wishes: wishesOf(userMessage), ...(grade ? { grade } : {}) }).filter((r) => !shown.has(r.olympiad.id)).slice(0, 5);
    const about = [grade ? L.olympiadGrade(grade) : '', focus.map(labelSubject).join(', ')].filter(Boolean).join(', ');
    if (recs.length) out.push(`**${described.length ? L.olympiadsAlso : L.olympiads}${about ? ` — ${about}` : ''}**`, ...recs.map((r) => `- [${r.olympiad.shortName}](${r.olympiad.officialUrl}) — ${L.olympiadWhen.toLowerCase()}: ${r.olympiad.timeline.registration}; ${L.olympiadCost.toLowerCase()}: ${r.olympiad.cost}. ${r.reasons[0] || r.olympiad.benefits[0] || ''}`));
    out.push('', L.olympiadsMore);
  } else if (has(/дедлайн|срок|когда|deadline|when|мерзім|қашан/)) {
    if (targets.length) {
      out.push(`**${L.deadlines}**`, '', `| ${L.uni} | ${L.date} | ${L.left} |`, '|---|---|---|');
      for (const u of targets) {
        // the day a college starts taking documents is not a deadline
        const early = opensAdmission(u.earlyDeadline) ? null : u.earlyDeadline;
        const iso = parseRuDeadlineIso(early && daysLeft(parseRuDeadlineIso(early)) >= 0 ? early : u.regularDeadline);
        const left = daysLeft(iso);
        out.push(`| [${u.shortName}](${u.officialPortalUrl}) | ${iso || u.regularDeadline} | ${left === null ? '—' : left < 0 ? L.passed : `${left} ${L.days}`} |`);
      }
    } else {
      const today = new Date().toISOString().slice(0, 10);
      out.push(`**${L.calendar}**`, ...ADMISSIONS_CALENDAR.filter((e) => e.date >= today).slice(0, 6).map((e) => `- ${e.date} — ${e.label}`));
    }
  } else if (has(/шанс|вероятн|поступлю|пройду|chance|odds|мүмкіндік/) && targets.length) {
    out.push(`**${L.chances}**`);
    for (const u of targets) {
      const c = estimateWithProjections(p, u);
      out.push(`- **${u.shortName}** — ${c.probability}% (${c.tier}): ${c.factors.slice(0, 2).map((f) => f.note).join('; ')}`);
    }
  } else if (has(/магистр|phd|доктор|master|sop|research proposal|научн\S* руковод|профессор|supervisor|chevening|fulbright|болашак|daad|erasmus mundus/) || ['master', 'phd', 'mba'].includes(goal)) {
    const years = Number(p.workExperienceYears) || 0;
    const fits = GRADUATE_SCHOLARSHIPS.filter((s) => s.workYears <= years).slice(0, 6);
    out.push(`**${L.scholarships}**`, ...fits.map((s) => `- [${s.name}](${s.url}) — ${s.coverage}; ${s.deadline}${s.obligation ? `. ${L.obligation}: ${s.obligation}` : ''}`));
    const later = GRADUATE_SCHOLARSHIPS.filter((s) => s.workYears > years);
    if (later.length) out.push('', `${L.needExperience}: ${later.map((s) => `${s.name} (${s.workYears}+)`).join(', ')}.`);
    out.push('', L.gradTips);
  } else if (has(/язык|language|курс|school|виза|visa|ielts|toefl|topik|jlpt|hsk|testdaf|тіл/) && (goal === 'language' || has(/язык|language|тіл|курс/))) {
    const level = p.englishLevel || 'B1';
    const target = Math.max(5.5, ...targets.filter(asksIelts).map((u) => u.minIelts || 0));
    const plan = studyPlan({ language: 'en', fromLevel: level, exam: 'ielts', target, hoursPerWeek: 20 });
    out.push(`**${L.languagePlan}**`, `- ${L.from} ${level} ${L.to} IELTS ${target} (${plan.targetLevel}): ≈ ${plan.hours} ${L.hours} → ${plan.weeks} ${L.weeksAt20}, ${Math.ceil(plan.hours / 30)} ${L.weeksAt30}.`);
    const cheap = [...DESTINATIONS].filter((d) => d.languages.includes('en')).sort((a, b) => a.course20 + (a.residence || a.homestay) - (b.course20 + (b.residence || b.homestay))).slice(0, 3);
    out.push(`- ${L.cheapest}: ${cheap.map((d) => `${d.label} ≈ $${d.course20 + (d.residence || d.homestay)}/${L.week}`).join(', ')}.`);
    out.push(`- ${L.visaHint}`);
  } else if (has(/грант|стипенд|бесплат|grant|scholarship|free|тегін|стоимост|cost|дорого/)) {
    const pool = (targets.length ? targets : UNIVERSITY_DATABASE.filter((u) => (p.targetRegions || []).includes(u.region))).filter((u) => u.hasFullGrantOrScholarship).slice(0, 6);
    out.push(`**${L.grants}**`, ...(pool.length ? pool : UNIVERSITY_DATABASE.filter((u) => u.hasFullGrantOrScholarship).slice(0, 6)).map((u) => `- [${u.shortName}](${u.officialPortalUrl}) — ${u.scholarshipName}`));
  } else if (has(/документ|document|құжат|виза|visa|апостил/)) {
    const list = checklistFor(p.targetRegions || [], goal).filter((d) => d.required);
    out.push(`**${L.documents}**`, ...list.map((d) => `- ${d.title} — ${d.description}`));
  } else if (has(/эссе|мотивац|statement|essay|письмо/)) {
    out.push(goal === 'master' || goal === 'phd' ? L.sop : L.essay);
  } else if (has(/ielts|toefl|sat|ент|ұбт|unt|тест|test|балл|score/)) {
    out.push(`**${L.tests}**`);
    for (const u of targets.slice(0, 4)) {
      const bits = asksIelts(u) ? [`IELTS ${u.minIelts}${p.hasIelts && p.ieltsScore ? ` (${L.yours} ${p.ieltsScore})` : ''}`] : [];
      if (u.minSat) bits.push(`SAT ${u.minSat}${p.hasSat && p.satScore ? ` (${L.yours} ${p.satScore})` : ''}`);
      if (u.minUnt) bits.push(`ЕНТ ${u.minUnt}${p.hasUnt && p.untScore ? ` (${L.yours} ${p.untScore})` : ''}`);
      if (bits.length) out.push(`- ${u.shortName}: ${bits.join(', ')}`);
    }
    if (!targets.length) out.push(L.testsGeneral);
  }

  if (!out.length) out.push(L.byGoal[goal] || L.byGoal.bachelor);
  out.push('', `*${L.offline}*`);
  return out.join('\n');
}

const OFFLINE_TEXT = {
  ru: {
    deadlines: 'Ближайшие сроки по вашим вузам',
    uni: 'Вуз',
    date: 'Дата',
    left: 'Осталось',
    passed: 'прошёл',
    days: 'дн.',
    calendar: 'Ближайшие даты приёмной кампании',
    chances: 'Расчётные шансы платформы (ориентир, не гарантия)',
    scholarships: 'Стипендии, которые подходят по вашему опыту работы',
    obligation: 'Обязательство',
    needExperience: 'Потребуют больше опыта работы',
    gradTips: 'Дальше: выберите 5–8 программ (course- или research-based), напишите 2–3 профессорам за 2–4 месяца до дедлайна и подготовьте Statement of Purpose и академическое CV — всё это есть в разделе «Магистратура и PhD».',
    languagePlan: 'План по английскому',
    from: 'С уровня',
    to: 'до',
    hours: 'ч занятий',
    weeksAt20: 'нед. при 20 ч/нед',
    weeksAt30: 'нед. при 30 ч/нед',
    cheapest: 'Самые доступные направления (курс + жильё)',
    week: 'нед',
    visaHint: 'Визовые правила по странам и полный бюджет «под ключ» — в разделе «Изучение языков».',
    grants: 'Варианты со 100% финансированием',
    olympiads: 'Соревнования, которые вам подходят',
    olympiadsAlso: 'Что ещё подойдёт',
    olympiadWho: 'Кто участвует',
    olympiadWhen: 'Регистрация',
    olympiadStages: 'Этапы',
    olympiadCost: 'Стоимость',
    olympiadFromKz: 'Из Казахстана',
    olympiadTip: 'Совет',
    olympiadGrade: (n) => `${n} класс`,
    olympiadsMore: 'План по шагам — в разделе «Олимпиады и соревнования», вкладка «Совет ИИ»: выберите тему и класс.',
    documents: 'Обязательные документы для вашей цели',
    essay: 'Сильное эссе: крючок из личного опыта, 1–2 измеримых проекта, конкретное «почему этот вуз» и цель. Без цитат и «с детства мечтал».',
    sop: 'Statement of Purpose: цель и область → академическая база → опыт и проекты → почему эта программа (курсы, лаборатории, профессора) → карьерные цели. 700–1000 слов, без биографии с детства.',
    tests: 'Пороги ваших вузов',
    yours: 'у вас',
    testsGeneral: 'Ориентиры: IELTS 6.5 для NU и Европы, 7.0–7.5 для топ-вузов; SAT 1240+ для NU, 1450+ для грантов за рубежом.',
    byGoal: {
      language: 'Начните с теста уровня в разделе «Изучение языков»: он посчитает, сколько недель интенсива нужно до целевого балла, и подберёт школу и бюджет.',
      school: 'Для поступления в НИШ, РФМШ, БИЛ или школу за рубежом откройте каталог «Курсы и программы» и раздел «Университеты → Подбор» (категория «Школы»).',
      college: 'Колледжи при вузах дают переход на 2–3 курс без ЕНТ; за рубежом — схема «2+2» и Ausbildung. Подбор — в разделах «Университеты» и «Курсы и программы».',
      bachelor: 'Я подскажу по дедлайнам, шансам, грантам, тестам, документам и олимпиадам — спросите, например: «Когда дедлайны моих вузов?»',
      master: 'Раздел «Магистратура и PhD» поможет выбрать программы, стипендии и написать письма профессорам.',
      phd: 'Раздел «Магистратура и PhD» поможет найти вакансии PhD, финансирование и подготовить research proposal.',
      mba: 'Для MBA важны опыт работы, GMAT/GRE и право на работу после учёбы — смотрите раздел «Магистратура и PhD».',
      short: 'Летние школы, обмены, стажировки и волонтёрство — в каталоге «Курсы и программы» с фильтром по финансированию.',
    },
    offline: 'Ответ собран по данным платформы без языковой модели. Развёрнутые ответы появятся, когда на сервере будет настроен AI.',
  },
  en: {
    deadlines: 'Upcoming deadlines of your universities',
    uni: 'University',
    date: 'Date',
    left: 'Left',
    passed: 'passed',
    days: 'days',
    calendar: 'Upcoming admissions dates',
    chances: 'Platform estimates (orientation, not a guarantee)',
    scholarships: 'Scholarships that fit your work experience',
    obligation: 'Obligation',
    needExperience: 'Need more work experience',
    gradTips: 'Next: shortlist 5–8 programmes (course- or research-based), e-mail 2–3 professors 2–4 months before the deadline and prepare your Statement of Purpose and academic CV — all in «Master’s & PhD».',
    languagePlan: 'English plan',
    from: 'From',
    to: 'to',
    hours: 'study hours',
    weeksAt20: 'weeks at 20 h/week',
    weeksAt30: 'weeks at 30 h/week',
    cheapest: 'Most affordable destinations (course + housing)',
    week: 'week',
    visaHint: 'Visa rules by country and the all-inclusive budget are in «Languages».',
    grants: 'Fully funded options',
    olympiads: 'Competitions that suit you',
    olympiadsAlso: 'What else fits',
    olympiadWho: 'Who takes part',
    olympiadWhen: 'Registration',
    olympiadStages: 'Stages',
    olympiadCost: 'Cost',
    olympiadFromKz: 'From Kazakhstan',
    olympiadTip: 'Tip',
    olympiadGrade: (n) => `grade ${n}`,
    olympiadsMore: 'A step-by-step plan is in “Olympiads & competitions”, the “AI advice” tab: choose a theme and a grade.',
    documents: 'Required documents for your goal',
    essay: 'A strong essay: a hook from your own experience, 1–2 measurable projects, a specific “why this university” and a goal. No quotes, no “since childhood”.',
    sop: 'Statement of Purpose: goal and field → academic background → experience and projects → why this programme (courses, labs, professors) → career goals. 700–1000 words.',
    tests: 'Thresholds of your universities',
    yours: 'yours',
    testsGeneral: 'Benchmarks: IELTS 6.5 for NU and Europe, 7.0–7.5 for top universities; SAT 1240+ for NU, 1450+ for scholarships abroad.',
    byGoal: {
      language: 'Start with the placement test in «Languages»: it estimates the weeks of study to your target score and builds the budget.',
      school: 'For NIS, RPMS, BIL or a school abroad, open «Courses & programmes» and «Universities → Picks» (category «Schools»).',
      college: 'University colleges lead to the 2nd–3rd year without UNT; abroad — the 2+2 route and Ausbildung.',
      bachelor: 'Ask me about deadlines, chances, grants, tests, documents and competitions — e.g. “When are my deadlines?”',
      master: '«Master’s & PhD» helps you pick programmes, scholarships and write to professors.',
      phd: '«Master’s & PhD» helps you find PhD positions, funding and prepare a research proposal.',
      mba: 'For an MBA, work experience, GMAT/GRE and post-study work rights matter — see «Master’s & PhD».',
      short: 'Summer schools, exchanges, internships and volunteering are in «Courses & programmes».',
    },
    offline: 'Built from platform data without a language model. Full answers appear once AI is configured on the server.',
  },
  kk: {
    deadlines: 'Сіздің университеттеріңіздің жақын мерзімдері',
    uni: 'ЖОО',
    date: 'Күні',
    left: 'Қалды',
    passed: 'өтіп кетті',
    days: 'күн',
    calendar: 'Қабылдау науқанының жақын күндері',
    chances: 'Платформаның есептік мүмкіндіктері (бағдар, кепілдік емес)',
    scholarships: 'Жұмыс тәжірибеңізге сай стипендиялар',
    obligation: 'Міндеттеме',
    needExperience: 'Көбірек жұмыс тәжірибесін талап етеді',
    gradTips: 'Келесі қадам: 5–8 бағдарлама таңдаңыз, мерзімнен 2–4 ай бұрын 2–3 профессорға жазыңыз, Statement of Purpose пен академиялық CV дайындаңыз — «Магистратура және PhD» бөлімінде.',
    languagePlan: 'Ағылшын тілі жоспары',
    from: 'Деңгейден',
    to: 'дейін',
    hours: 'сағат сабақ',
    weeksAt20: 'апта (аптасына 20 сағ)',
    weeksAt30: 'апта (аптасына 30 сағ)',
    cheapest: 'Ең қолжетімді бағыттар (курс + тұрғын үй)',
    week: 'апта',
    visaHint: 'Елдер бойынша виза ережелері мен толық бюджет — «Тіл үйрену» бөлімінде.',
    grants: '100% қаржыландырылатын нұсқалар',
    olympiads: 'Сізге сай келетін жарыстар',
    olympiadsAlso: 'Тағы не сай келеді',
    olympiadWho: 'Кім қатысады',
    olympiadWhen: 'Тіркелу',
    olympiadStages: 'Кезеңдері',
    olympiadCost: 'Құны',
    olympiadFromKz: 'Қазақстаннан',
    olympiadTip: 'Кеңес',
    olympiadGrade: (n) => `${n}-сынып`,
    olympiadsMore: 'Қадамдық жоспар — «Олимпиадалар мен жарыстар» бөліміндегі «AI кеңесі» қойындысында: тақырып пен сыныпты таңдаңыз.',
    documents: 'Мақсатыңызға қажет міндетті құжаттар',
    essay: 'Күшті эссе: жеке тәжірибеден «ілмек», 1–2 өлшенетін жоба, нақты «неге осы университет» және мақсат.',
    sop: 'Statement of Purpose: мақсат пен сала → академиялық база → тәжірибе мен жобалар → неге осы бағдарлама → мансаптық мақсаттар. 700–1000 сөз.',
    tests: 'Сіздің ЖОО-ларыңыздың шектері',
    yours: 'сізде',
    testsGeneral: 'Бағдар: NU мен Еуропа үшін IELTS 6.5, үздік ЖОО үшін 7.0–7.5; NU үшін SAT 1240+.',
    byGoal: {
      language: '«Тіл үйрену» бөліміндегі деңгей тестінен бастаңыз: мақсатты балға дейін қанша апта керегін есептейді.',
      school: 'НЗМ, РФММ, БИЛ немесе шетелдегі мектеп үшін «Курстар мен бағдарламалар» каталогын ашыңыз.',
      college: 'ЖОО жанындағы колледждер ҰБТ-сыз 2–3 курсқа өтуге мүмкіндік береді; шетелде — «2+2» және Ausbildung.',
      bachelor: 'Мерзімдер, мүмкіндіктер, гранттар, тесттер, құжаттар мен олимпиадалар туралы сұраңыз.',
      master: '«Магистратура және PhD» бөлімі бағдарлама, стипендия таңдауға және профессорларға хат жазуға көмектеседі.',
      phd: '«Магистратура және PhD» бөлімі PhD орындарын, қаржыландыруды табуға көмектеседі.',
      mba: 'MBA үшін жұмыс тәжірибесі, GMAT/GRE және оқудан кейінгі жұмыс құқығы маңызды.',
      short: 'Жазғы мектептер, алмасу, тағылымдама және волонтерлік — «Курстар мен бағдарламалар» каталогында.',
    },
    offline: 'Жауап платформа деректерінен тіл моделінсіз құрастырылды. Толық жауаптар серверде AI бапталғанда пайда болады.',
  },
};

// ---------------------------------------------------------------------------
// Writing studio: drafts and reviews of graduate and family documents (SOP, research proposal, academic CV,
// cold e-mail to a professor, recommendation, sponsor letter, brag sheet). Works without a model: the
// template is filled from the profile and the review runs on transparent rules.
// ---------------------------------------------------------------------------

export const WRITING_KINDS = Object.keys(WRITING_TEMPLATES);

/** Values for the {placeholders} of a template: what the applicant typed first, then the profile. */
function writingValues(profile = {}, fields = {}) {
  const p = profile || {};
  const uni = (p.targetUniversityIds || []).map((id) => UNIVERSITY_BY_ID.get(id)).find(Boolean);
  const awards = (p.olympiadDetails || '').trim() || (p.leadershipActivities || []).join('; ');
  const base = {
    name: p.name || '',
    email: '',
    city: [p.city, p.country].filter(Boolean).join(', '),
    degree: p.bachelorDegree || '',
    school: p.schoolName || '',
    gpa: p.gpa ? `${p.gpa}/${p.gpaScale || '4.0'}` : '',
    interest: p.careerGoal || (p.targetMajors || [])[0] || '',
    university: uni?.name || '',
    universities: (p.targetUniversityIds || []).map((id) => UNIVERSITY_BY_ID.get(id)?.shortName || id).join(', '),
    majors: (p.targetMajors || []).join(', '),
    awards,
    skills: (p.skills || []).join(', '),
    experience: (p.skills || []).slice(0, 3).join(', '),
    degreeLevel: p.studyGoal === 'phd' ? 'PhD' : 'MSc',
    date: new Date().toISOString().slice(0, 10),
  };
  const out = { ...base };
  for (const [k, v] of Object.entries(fields || {})) if (typeof v === 'string' && v.trim()) out[k] = v.trim().slice(0, 600);
  return out;
}

export function fillTemplate(kind, profile, fields) {
  const tpl = WRITING_TEMPLATES[kind];
  if (!tpl) return '';
  const values = writingValues(profile, fields);
  return tpl.skeleton.replace(/\{(\w+)\}/g, (_, key) => (values[key] ? values[key] : `[${key}]`));
}

export async function draftWriting({ userId, kind, profile, fields = {}, language = 'ru' }) {
  const tpl = WRITING_TEMPLATES[kind];
  if (!tpl) throw new Error('Unknown writing kind');
  const template = fillTemplate(kind, profile, fields);
  if (!isLlmConfigured()) return { text: template, model: 'template' };
  const ctx = await buildUserContext({ userId, profile });
  // Admission documents abroad are written in English; the sponsor letter too (consulates expect it).
  const system = `${persona(language)}
Ты пишешь ЧЕРНОВИК документа «${tpl.title}» для абитуриента — на английском языке, от первого лица автора (для рекомендации и спонсорского письма — от лица рекомендателя / спонсора). Опирайся только на факты из данных абитуриента и полей формы; там, где факта нет, оставь понятную заглушку в квадратных скобках, например [lab name]. Без клише («since childhood», «passion»), без выдуманных достижений и цифр. Объём: ${tpl.words[0]}–${tpl.words[1]} слов. Структура: ${tpl.sections.map((s) => s.title).join(' → ')}. Верни только текст документа без комментариев.`;
  const filledFields = Object.entries(fields || {})
    .filter(([, v]) => v)
    .map(([k, v]) => `- ${k}: ${String(v).slice(0, 600)}`)
    .join('\n');
  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'compact' })}\n\n# ПОЛЯ ФОРМЫ\n${filledFields || '—'}\n\n# ШАБЛОН (можно улучшать, сохраняя структуру)\n${template}`;
  try {
    const res = await complete({ system, messages: [{ role: 'user', content: user }], tier: 'smart', temperature: 0.5, maxTokens: 2200, fallback: { system, messages: [{ role: 'user', content: user.slice(0, 6000) }] } });
    const text = res.content.trim();
    await persistAnalysis(userId, `writing_${kind}`, { kind, fields }, { summary: text.slice(0, 400) });
    return { text, model: `${res.provider}:${res.model}` };
  } catch (err) {
    console.warn('[ai] draftWriting failed:', err.message?.slice(0, 120));
    return { text: template, model: 'template' };
  }
}

const WRITING_CLICHES = /(since (i was )?(a )?(child|kid)|ever since i can remember|my passion|passionate about|change the world|dream come true|с детства|с юных лет|моя страсть|изменить мир)/i;

const WRITING_CHECKS = {
  cold_email: [
    [/^\s*subject\s*:/im, 'Есть тема письма.', 'Добавьте конкретную тему: «Prospective MSc student — interest in …».'],
    [/dear\s+(prof|dr)/i, 'Корректное обращение к профессору.', 'Обращайтесь «Dear Professor [фамилия]».'],
    [/paper|article|work on|research on|project/i, 'Упомянута работа профессора.', 'Сошлитесь на конкретную статью или проект профессора — это главное отличие от массовой рассылки.'],
    [/position|funding|student|supervis|opening|group/i, 'Есть конкретный вопрос о местах или финансировании.', 'Задайте прямой вопрос: берёт ли профессор студентов и есть ли RA/TA-позиции.'],
  ],
  sop: [
    [/research|interest|goal|aim/i, 'Цель и область обозначены.', 'В первом абзаце назовите область и цель.'],
    [/course|lab|professor|faculty|curriculum|program/i, 'Есть связь с конкретной программой.', 'Назовите курсы, лаборатории или профессоров программы.'],
    [/after (graduat|completing)|career|long-term|future/i, 'Есть карьерные цели.', 'Добавьте, чем займётесь после выпуска.'],
  ],
  research_proposal: [
    [/question|hypothes|rq\d/i, 'Есть исследовательские вопросы.', 'Сформулируйте 2–3 исследовательских вопроса.'],
    [/method|data|experiment|approach/i, 'Описана методология.', 'Опишите данные и методы.'],
    [/plan|timeline|year 1|month/i, 'Есть план работ.', 'Добавьте план по этапам.'],
    [/literature|prior work|existing|gap/i, 'Есть обзор литературы.', 'Покажите пробел в существующих исследованиях.'],
  ],
  academic_cv: [
    [/education/i, 'Есть раздел «Education».', 'Добавьте раздел «Education».'],
    [/research|project/i, 'Есть исследовательский опыт.', 'Опишите исследования и проекты.'],
    [/skill|language/i, 'Есть навыки и языки.', 'Добавьте навыки и языки с уровнем.'],
  ],
  recommendation: [
    [/for example|for instance|when|once/i, 'Есть конкретный пример.', 'Добавьте историю-пример, а не только перечень качеств.'],
    [/top\s*\d+|best|among the/i, 'Есть сравнение с другими студентами.', 'Сравните студента с другими: «top 5% за 10 лет».'],
  ],
  sponsor_letter: [
    [/tuition|accommodation|living|expenses/i, 'Указано, что оплачивается.', 'Перечислите: обучение, проживание, перелёт, страховка.'],
    [/\d/, 'Есть суммы и даты.', 'Укажите сумму в год и период учёбы.'],
    [/attached|statement|certificate/i, 'Упомянуты подтверждающие документы.', 'Приложите выписку и справку о доходах.'],
  ],
  brag_sheet: [[/deadline|срок/i, 'Указан срок для рекомендателя.', 'Напишите крайний срок загрузки письма.']],
};

/** Rule-based review: length, required parts, leftovers of the template, clichés. Score 1–10. */
export function reviewWritingRules(kind, text) {
  const tpl = WRITING_TEMPLATES[kind];
  const body = String(text || '');
  const words = (body.match(/[\p{L}\p{N}'’-]+/gu) || []).length;
  const strengths = [];
  const issues = [];
  const [min, max] = tpl?.words || [100, 1000];
  if (words < min) issues.push({ text: `Текст короче рекомендуемого: ${words} слов при норме ${min}–${max}.`, fix: 'Раскройте каждый блок структуры конкретным примером.' });
  else if (words > max * 1.15) issues.push({ text: `Текст длиннее нормы: ${words} слов при ${min}–${max}.`, fix: 'Сократите общие фразы и повторы — комиссии читают быстро.' });
  else strengths.push(`Объём в норме: ${words} слов.`);
  const leftovers = body.match(/\[[a-zA-Zа-яА-ЯёЁ _-]{2,40}\]|\{\w+\}|\.\.\./g) || [];
  if (leftovers.length) issues.push({ text: `Остались заглушки шаблона: ${[...new Set(leftovers)].slice(0, 5).join(', ')}.`, fix: 'Замените их своими данными перед отправкой.' });
  if (WRITING_CLICHES.test(body)) issues.push({ text: 'Есть клише вроде «since childhood» или «my passion».', fix: 'Покажите интерес через конкретный проект или случай.' });
  if (/[а-яё]{4,}/i.test(body) && kind !== 'brag_sheet') issues.push({ text: 'В тексте есть русские слова, а документ подаётся на английском.', fix: 'Переведите документ полностью на английский.' });
  for (const [re, ok, fix] of WRITING_CHECKS[kind] || []) {
    if (re.test(body)) strengths.push(ok);
    else issues.push({ text: fix, fix: '' });
  }
  const score = Math.max(1, Math.min(10, Math.round(10 - issues.length * 1.6 + Math.min(2, strengths.length * 0.3))));
  return { score, words, summary: issues.length ? 'Черновик можно усилить — ниже конкретные правки.' : 'Структура и объём в порядке.', strengths, issues, model: 'rules' };
}

export async function reviewWriting({ userId, kind, text, profile, language = 'ru' }) {
  const rules = reviewWritingRules(kind, text);
  if (!isLlmConfigured()) return rules;
  const tpl = WRITING_TEMPLATES[kind];
  const ctx = await buildUserContext({ userId, profile });
  const system = `${persona(language)}
Ты — член приёмной комиссии магистратуры и редактор. Оцени документ «${tpl.title}» строго и конкретно, сверяя его с реальными данными абитуриента. Верни СТРОГО JSON (строки — на ${langName(language)} языке):
{"score": number /*1–10*/, "summary": string, "strengths": string[], "issues": [{"text": string, "fix": string /*конкретная правка с примером формулировки на английском*/}], "rewriteOpening": string /*улучшенный первый абзац на английском*/}`;
  const autoChecks = rules.issues.map((i) => `- ${i.text}`).join('\n');
  const user = `# ДАННЫЕ АБИТУРИЕНТА\n${renderContext(ctx, { detail: 'compact' })}\n\n# АВТОМАТИЧЕСКИЕ ПРОВЕРКИ\n${autoChecks || '- замечаний нет'}\n\n# ДОКУМЕНТ\n"""\n${String(text).slice(0, 12_000)}\n"""`;
  try {
    const res = await completeJson({ system, messages: [{ role: 'user', content: user }], tier: 'smart', maxTokens: 2500, temperature: 0.3, fallback: { system, messages: [{ role: 'user', content: user.slice(0, 7000) }] } });
    const d = res.data || {};
    const output = {
      score: Number.isFinite(Number(d.score)) ? Math.max(1, Math.min(10, Math.round(Number(d.score)))) : rules.score,
      words: rules.words,
      summary: String(d.summary || rules.summary),
      strengths: Array.isArray(d.strengths) ? d.strengths.map(String).slice(0, 6) : rules.strengths,
      issues: Array.isArray(d.issues) ? d.issues.map((i) => ({ text: String(i?.text || ''), fix: String(i?.fix || '') })).filter((i) => i.text).slice(0, 8) : rules.issues,
      rewriteOpening: d.rewriteOpening ? String(d.rewriteOpening) : undefined,
      model: `${res.provider}:${res.model}`,
    };
    await persistAnalysis(userId, `writing_review_${kind}`, { kind, length: String(text).length }, { summary: output.summary });
    return output;
  } catch (err) {
    console.warn('[ai] reviewWriting failed:', err.message?.slice(0, 120));
    return rules;
  }
}
