// The catalogue of competitions and the «куда пойти» logic built on it: every record is well-formed and safe to
// show, the search finds what families type («vex», «лего», «роботы»), and the recommender has an answer for a
// child of any class — from the second grade to a college student.
// Run: npm test. Pure functions over shared data: no database, no network, no AI provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { OLYMPIAD_DATABASE, OLYMPIAD_BY_ID, OLYMPIAD_SUBJECTS, OLYMPIAD_CATEGORIES, OLYMPIAD_COUNTS } from '../../shared/data/olympiads.js';
import { COMPETITION_THEMES, searchCompetitions, topicsOf, gradeFromText } from '../../shared/logic/competitions.js';
import { nextRegistrationDeadline } from '../../shared/logic/dates.js';
import {
  recommendOlympiads,
  sanitizeAsk,
  askOptions,
  stageOf,
  offlineOlympiadAdvice,
  adviceFromModel,
  mentionedCompetitions,
  buildOlympiadCalendar,
} from '../services/olympiad.service.js';
import { withDeadline } from '../utils/deadline.js';

const SUBJECT_IDS = new Set(OLYMPIAD_SUBJECTS.map((s) => s.id));
const MAJORS = new Set(['cs_ai', 'software_eng', 'data_science', 'robotics', 'business_finance', 'economics', 'medicine_bio', 'international_law', 'media_design', 'engineering', 'natural_sciences', 'humanities', 'education', 'linguistics']);
const LEVELS = new Set(['school', 'city', 'regional', 'republican', 'international']);
const REGIONS = new Set(['kazakhstan', 'cis', 'international', 'online']);
const FORMATS = new Set(['individual', 'team', 'project']);
const NOW = new Date('2026-12-14T06:00:00Z');
const ids = (list) => list.map((o) => o.id);
const pupil = (grade, extra = {}) => ({ grade: `grade_${grade}`, profileSubjects: [], interests: [], targetMajors: [], targetRegions: [], ...extra });

/** Every string a record shows to a family. */
const textsOf = (o) => [o.name, o.shortName, o.nameEn, o.organizer, o.eligibility, o.timeline.registration, o.timeline.stages, o.timeline.finals, o.cost, o.officialUrl, o.description, o.tips, o.fromKazakhstan?.note || '', o.onlyFor || '', ...o.benefits, ...(o.aliases || [])];

test('the catalogue: every record is complete and uses known ids', () => {
  assert.equal(new Set(ids(OLYMPIAD_DATABASE)).size, OLYMPIAD_DATABASE.length, 'ids are unique');
  assert.equal(new Set(OLYMPIAD_DATABASE.map((o) => o.shortName)).size, OLYMPIAD_DATABASE.length, 'short names are unique');
  for (const o of OLYMPIAD_DATABASE) {
    const at = `[${o.id}]`;
    assert.match(o.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${at} id`);
    for (const key of ['name', 'shortName', 'nameEn', 'organizer', 'eligibility', 'cost', 'description', 'tips']) assert.ok(typeof o[key] === 'string' && o[key].trim().length > 2, `${at} ${key}`);
    for (const key of ['registration', 'stages', 'finals']) assert.ok(typeof o.timeline?.[key] === 'string' && o.timeline[key].trim(), `${at} timeline.${key}`);
    assert.ok(o.category in OLYMPIAD_CATEGORIES, `${at} category ${o.category}`);
    assert.ok(o.subjects.length > 0 && o.subjects.every((s) => SUBJECT_IDS.has(s)), `${at} subjects ${o.subjects}`);
    assert.equal(new Set(o.subjects).size, o.subjects.length, `${at} subjects repeat`);
    assert.ok(o.majors.length > 0 && o.majors.every((m) => MAJORS.has(m)), `${at} majors ${o.majors}`);
    assert.ok(LEVELS.has(o.level), `${at} level`);
    assert.ok(REGIONS.has(o.region), `${at} region`);
    assert.ok(FORMATS.has(o.format), `${at} format`);
    assert.equal(typeof o.online, 'boolean', `${at} online`);
    assert.ok(Array.isArray(o.grades) && o.grades.every((g, i) => Number.isInteger(g) && g >= 1 && g <= 12 && (i === 0 || g > o.grades[i - 1])), `${at} grades ${o.grades}`);
    assert.ok(o.grades.length > 0 || o.audience === 'college', `${at} has neither grades nor a college audience`);
    assert.ok(Array.isArray(o.monthsActive) && o.monthsActive.every((m) => Number.isInteger(m) && m >= 1 && m <= 12), `${at} monthsActive`);
    assert.equal(new Set(o.monthsActive).size, o.monthsActive.length, `${at} monthsActive repeat`);
    assert.ok(Array.isArray(o.languages) && o.languages.every((l) => ['kk', 'ru', 'en', 'de', 'fr', 'es'].includes(l)), `${at} languages ${o.languages}`);
    assert.ok(Array.isArray(o.benefits) && o.benefits.length > 0 && o.benefits.every((b) => typeof b === 'string' && b.trim()), `${at} benefits`);
    for (const region of ['kazakhstan', 'usa', 'europe', 'asia']) assert.ok(Number.isInteger(o.recognition[region]) && o.recognition[region] >= 1 && o.recognition[region] <= 5, `${at} recognition.${region}`);
    assert.ok(Number.isInteger(o.difficulty) && o.difficulty >= 1 && o.difficulty <= 5, `${at} difficulty`);
    assert.match(o.officialUrl, /^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i, `${at} officialUrl`);
    for (const next of o.pathwayTo || []) assert.ok(OLYMPIAD_BY_ID.has(next) && next !== o.id, `${at} pathwayTo ${next}`);
    if (o.fromKazakhstan) assert.ok(['national', 'direct', 'abroad'].includes(o.fromKazakhstan.how) && o.fromKazakhstan.note.trim().length > 10, `${at} fromKazakhstan`);
    if (o.entry) assert.ok(['open', 'team'].includes(o.entry), `${at} entry`);
    if ('onlyFor' in o) assert.ok(typeof o.onlyFor === 'string' && o.onlyFor.trim().length > 5, `${at} onlyFor`);
    for (const alias of o.aliases || []) assert.ok(typeof alias === 'string' && alias.trim().length >= 2, `${at} alias`);
  }
  assert.equal(OLYMPIAD_COUNTS.total, OLYMPIAD_DATABASE.length);
  assert.equal(OLYMPIAD_COUNTS.kazakhstan + OLYMPIAD_COUNTS.international, OLYMPIAD_COUNTS.total);
  assert.ok(OLYMPIAD_COUNTS.total >= 120, `the catalogue shrank: ${OLYMPIAD_COUNTS.total}`);
});

test('the catalogue: nothing unsafe or private is published', () => {
  // Domains that were taken over by other owners or never belonged to the organiser.
  const forbidden = /roboland\.kz|apio-olympiad\.org|bebras\.kz/i;
  for (const o of OLYMPIAD_DATABASE) {
    for (const text of textsOf(o)) {
      assert.doesNotMatch(text, forbidden, `[${o.id}] links a domain that must not be shown`);
      assert.doesNotMatch(text, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, `[${o.id}] publishes an e-mail address`);
      assert.doesNotMatch(text, /(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/, `[${o.id}] publishes a phone number`);
    }
  }
});

test('the catalogue: an alias is a name, not a topic word', () => {
  // The chat reads an alias found in a question as «the user asks about this competition», so a word that
  // names a whole field must never be one.
  const topicWords = ['робототехника', 'роботы', 'дроны', 'космос', 'программирование', 'математика', 'физика', 'экономика', 'финансы', 'дебаты', 'экология', 'геометрия', 'казахский язык', 'ии'];
  for (const o of OLYMPIAD_DATABASE) for (const alias of o.aliases || []) assert.ok(!topicWords.includes(alias.toLowerCase()), `[${o.id}] alias «${alias}» is a topic word`);
  assert.deepEqual(mentionedCompetitions('хочу что-нибудь про космос и дроны, люблю математику'), []);
  // Nor an everyday word: an ordinary sentence is not a question about a competition.
  assert.deepEqual(ids(mentionedCompetitions('I want to start from scratch — what should I do first?')), []);
  assert.deepEqual(ids(mentionedCompetitions('Неден бастау керек? Мұғалімім Смагулова айтты')), []);
});

test('the catalogue: every theme and every class has competitions', () => {
  for (const theme of COMPETITION_THEMES) {
    const n = OLYMPIAD_DATABASE.filter((o) => o.subjects.some((s) => theme.subjects.includes(s))).length;
    assert.ok(n >= 1, `theme ${theme.id} is empty`);
  }
  const robotics = OLYMPIAD_DATABASE.filter((o) => o.subjects[0] === 'robotics');
  assert.ok(robotics.length >= 10, `robotics: ${robotics.length}`);
  for (let grade = 1; grade <= 11; grade++) {
    const n = OLYMPIAD_DATABASE.filter((o) => o.grades.includes(grade)).length;
    assert.ok(n >= (grade <= 4 ? 8 : 20), `grade ${grade}: only ${n} competitions`);
    assert.ok(robotics.some((o) => o.grades.includes(grade)), `grade ${grade}: no robotics`);
  }
});

test('the catalogue: registration lines turn into a date or into nothing, never into nonsense', () => {
  for (const o of OLYMPIAD_DATABASE) {
    const iso = nextRegistrationDeadline(o.timeline.registration, NOW);
    if (iso === null) continue;
    assert.match(iso, /^\d{4}-\d{2}-\d{2}$/, `[${o.id}] ${iso}`);
    const days = (Date.parse(iso) - Date.UTC(2026, 11, 14)) / 86_400_000;
    assert.ok(days >= 0 && days <= 366, `[${o.id}] deadline ${iso} is not within a year from now`);
  }
  assert.equal(nextRegistrationDeadline(OLYMPIAD_BY_ID.get('egmo').timeline.registration, NOW), null);
  assert.equal(nextRegistrationDeadline(OLYMPIAD_BY_ID.get('bebras').timeline.registration, NOW), '2026-12-17');
  assert.equal(nextRegistrationDeadline(OLYMPIAD_BY_ID.get('zero-robotics').timeline.registration, NOW), '2026-12-16');
  assert.equal(nextRegistrationDeadline(OLYMPIAD_BY_ID.get('infomatrix-asia').timeline.registration, NOW), '2027-01-31');
});

test('search: the names families type lead to the competition', () => {
  const top = (query, n = 3) => ids(searchCompetitions(OLYMPIAD_DATABASE, query)).slice(0, n);
  assert.deepEqual(new Set(top('vex', 2)), new Set(['vex-iq', 'vex-v5']));
  assert.deepEqual(new Set(top('векс', 2)), new Set(['vex-iq', 'vex-v5']));
  assert.equal(top('лего', 1)[0], 'fll');
  assert.ok(top('wro', 1).includes('wro'));
  assert.ok(top('first', 4).some((id) => ['first-robotics', 'fll', 'first-global', 'daryn-robotics'].includes(id)));
  assert.equal(top('скретч', 1)[0], 'scratch-olympiad');
  assert.equal(top('кенгуру', 1)[0], 'kangaroo');
  assert.equal(top('хиппо', 1)[0], 'hippo');
  assert.equal(top('worldskills', 1)[0], 'worldskills-kz');
  assert.equal(top('эйлер', 1)[0], 'euler-olympiad');
  assert.equal(top('бебрас', 1)[0], 'bebras');
  // A theme typed as a word: robotics competitions come before the ones that only touch robots.
  const robots = searchCompetitions(OLYMPIAD_DATABASE, 'робототехника').slice(0, 8);
  assert.ok(robots.length === 8 && robots.every((o) => o.subjects[0] === 'robotics'), `«робототехника» → ${ids(robots)}`);
  assert.ok(ids(searchCompetitions(OLYMPIAD_DATABASE, 'дроны')).includes('alem-tech-fest'));
});

test('chat: a competition called by name is recognised, a theme is told from a name', () => {
  assert.deepEqual(new Set(ids(mentionedCompetitions('Что такое VEX и как туда попасть?'))), new Set(['vex-iq', 'vex-v5']));
  assert.deepEqual(ids(mentionedCompetitions('стоит ли идти на кенгуру')), ['kangaroo']);
  assert.ok(ids(mentionedCompetitions('сын хочет в лего лигу')).includes('fll'));
  assert.ok(topicsOf('хочу на соревнования по vex').includes('robotics'));
  assert.ok(topicsOf('дочке нравится собирать лего и роботов').includes('robotics'));
  assert.ok(topicsOf('сын учит Scratch и Python').includes('informatics'));
  assert.deepEqual(ids(mentionedCompetitions('когда олимпиада Эйлера и олимпиада «Бастау»?')).sort(), ['bastau', 'euler-olympiad']);
});

test('chat: the class is read from a question in three languages, an age is turned into a class', () => {
  const cases = [
    ['олимпиады для 5 класса', 5], ['я в 11-м классе', 11], ['7-сынып оқушысына жарыс', 7], ['competitions for grade 9', 9], ['my 5th grade daughter', 5],
    ['сыну 10 лет, любит лего', 4], ['сын 9 лет хочет на VEX', 3], ['9 лет ребёнку, куда пойти?', 3], ['10-летний брат', 4], ['дочке 7 лет', 1],
    ['ұлым 9 жаста', 3], ['9 жасар балаға робототехника', 3],
    ['my son is 9 and wants to join VEX', 3], ["she's 12 and loves robots", 6], ['a 10-year-old boy', 4], ['competitions for kids aged 8', 2], ['my kid, 11 y.o.', 5],
    // Not an age of a pupil and not a class.
    ['мне 25 лет, хочу на хакатон', null], ['ему 3 года', null], ['he is 10 minutes late', null], ['she is 9th in the ranking', null], ['топ 10 олимпиад', null], ['в 2026 году', null], ['на какую сореву идти?', null],
  ];
  for (const [text, grade] of cases) assert.equal(gradeFromText(text), grade, text);
});

test('recommender: robotics for a seventh-grader, a second-grader and a senior', () => {
  const opts = (grade) => askOptions(sanitizeAsk({ focus: ['robotics'], grade, level: 'none' }));
  const seventh = recommendOlympiads(pupil(7), { ...opts(7), limit: 10, now: NOW });
  assert.ok(seventh.length >= 8 && seventh.slice(0, 8).every((r) => r.onTopic), 'the first eight are on the theme');
  const named = ids(seventh.map((r) => r.olympiad));
  for (const id of ['vex-v5', 'vex-iq', 'fll', 'wro']) assert.ok(named.includes(id), `7th grade: ${id} is missing from ${named}`);
  assert.ok(seventh.every((r) => r.olympiad.grades.includes(7)), 'only what a seventh-grader may enter');
  assert.ok(seventh.every((r) => r.fit >= 5 && r.fit <= 98 && r.reasons.length > 0));

  const second = recommendOlympiads(pupil(7), { ...opts(2), limit: 10, now: NOW });
  const young = ids(second.filter((r) => r.onTopic).map((r) => r.olympiad));
  assert.ok(young.length >= 5, `2nd grade robotics: ${young}`);
  for (const id of ['vex-iq', 'fll']) assert.ok(young.includes(id), `2nd grade: ${id} is missing from ${young}`);
  assert.ok(!young.includes('vex-v5') && !young.includes('first-global'), 'nothing for teenagers is offered to a second-grader');

  const senior = recommendOlympiads(pupil(11), { ...opts(11), limit: 12, now: NOW });
  const seniorIds = ids(senior.map((r) => r.olympiad));
  assert.ok(seniorIds.includes('first-robotics') && seniorIds.includes('vex-v5'), `11th grade: ${seniorIds}`);
  assert.ok(!seniorIds.includes('vex-iq') && !seniorIds.includes('fll'));
});

test('recommender: a strong profile still gets an order, and a competition named in the wish comes first', () => {
  // Everything in this profile matches robotics: before, every competition of the theme showed «98%» and the
  // order was the order of the file — a third-grader was told to start with the republican final.
  const strong = pupil(7, { profileSubjects: ['Математика', 'Информатика'], interests: ['Робототехника', 'Программирование'], targetMajors: ['robotics', 'engineering'], targetRegions: ['kazakhstan'], olympiadLevel: 'none' });
  const ask = sanitizeAsk({ focus: ['robotics'], grade: 3, level: 'none', note: 'сын любит собирать роботов, хотим на международные соревнования вроде VEX' });
  const options = askOptions(ask);
  assert.deepEqual(options.named, ['vex-iq', 'vex-v5']);
  const recs = recommendOlympiads(strong, { ...options, limit: 14, now: NOW });
  const onTopic = recs.filter((r) => r.onTopic);
  assert.equal(onTopic[0].olympiad.id, 'vex-iq', `first: ${ids(onTopic.map((r) => r.olympiad))}`);
  assert.equal(onTopic[0].reasons[0], 'Вы сами назвали это соревнование');
  assert.ok(ids(onTopic.slice(0, 3).map((r) => r.olympiad)).includes('fll'), `FLL is among the first three: ${ids(onTopic.map((r) => r.olympiad))}`);
  assert.ok(!ids(recs.map((r) => r.olympiad)).includes('vex-v5'), 'the senior division is not offered to a third-grader, even when named');
  assert.ok(new Set(onTopic.map((r) => r.fit)).size >= 4, `the percents differ: ${onTopic.map((r) => r.fit)}`);
  assert.ok(onTopic.every((r, i) => i === 0 || r.fit <= onTopic[i - 1].fit), `the percents go down the list: ${onTopic.map((r) => r.fit)}`);
  assert.ok(recs.every((r) => !('score' in r)), 'the inner score is not sent to the browser');

  const advice = offlineOlympiadAdvice(recs, { profile: strong, ask, language: 'ru', now: NOW });
  assert.equal(advice.picks[0].olympiadId || advice.picks[0].id, 'vex-iq');
  assert.match(advice.headline, /VEX IQ/);
});

test('recommender: younger classes get more than two competitions in any main theme', () => {
  for (const [grade, focus, expected] of [
    [2, 'math', ['kangaroo', 'bastau']],
    [4, 'math', ['kangaroo', 'altyn-saqa']],
    [3, 'informatics', ['bebras', 'scratch-olympiad']],
    [5, 'english', ['hippo']],
    [6, 'math', ['myn-bala', 'smagulov-olympiad', 'euler-olympiad']],
    [8, 'math', ['euler-olympiad', 'daryn-junior-olympiad']],
  ]) {
    const recs = recommendOlympiads(pupil(7), { ...askOptions(sanitizeAsk({ focus: [focus], grade })), limit: 14, now: NOW });
    const onTopic = ids(recs.filter((r) => r.onTopic).map((r) => r.olympiad));
    assert.ok(onTopic.length >= 2, `grade ${grade}, ${focus}: ${onTopic}`);
    for (const id of expected) assert.ok(onTopic.includes(id), `grade ${grade}, ${focus}: ${id} is missing from ${onTopic}`);
  }
});

test('recommender: a college championship is offered to college students only', () => {
  const college = recommendOlympiads({ ...pupil(11), grade: 'college' }, { ...askOptions(sanitizeAsk({ focus: ['skills'], grade: 'college' })), limit: 10, now: NOW });
  assert.equal(college[0].olympiad.id, 'worldskills-kz');
  for (let grade = 1; grade <= 11; grade++) {
    const school = recommendOlympiads(pupil(Math.max(7, grade)), { ...askOptions(sanitizeAsk({ focus: ['skills'], grade })), limit: 200, now: NOW });
    assert.ok(!ids(school.map((r) => r.olympiad)).includes('worldskills-kz'), `grade ${grade} is offered a college championship`);
  }
});

test('recommender: a competition for a part of pupils says so first and does not lead a general list', () => {
  assert.deepEqual(new Set(ids(OLYMPIAD_DATABASE.filter((o) => o.onlyFor))), new Set(['technovation-girls', 'egoi', 'egmo', 'myn-bala', 'iqanat']));
  for (const grade of [6, 8, 10]) {
    const recs = recommendOlympiads(pupil(Math.max(7, grade), { interests: ['Программирование', 'Математика'] }), { grade, limit: 200, now: NOW });
    const restricted = recs.filter((r) => r.olympiad.onlyFor);
    assert.ok(restricted.length > 0, `grade ${grade}: no restricted competition to check`);
    for (const r of restricted) assert.equal(r.reasons[0], r.olympiad.onlyFor, r.olympiad.id);
    assert.ok(recs.slice(0, 3).every((r) => !r.olympiad.onlyFor), `grade ${grade}: ${ids(recs.slice(0, 3).map((r) => r.olympiad))}`);
  }
});

test('search: of equal matches the easier to enter comes first', () => {
  const found = searchCompetitions(OLYMPIAD_DATABASE, 'программирование');
  const at = (id) => found.findIndex((o) => o.id === id);
  assert.ok(at('bebras') >= 0 && at('ioi') >= 0 && at('bebras') < at('ioi'), `bebras ${at('bebras')}, ioi ${at('ioi')}`);
  assert.ok(at('scratch-olympiad') < at('ioi'));
});

test('stages: an open contest is a start, a national team is a goal', () => {
  const stage = (id, level = 'none') => stageOf(OLYMPIAD_BY_ID.get(id), level);
  for (const id of ['vex-iq', 'fll', 'bebras', 'kangaroo', 'hippo', 'scratch-olympiad', 'altyn-saqa', 'purple-comet']) assert.equal(stage(id), 'start', id);
  for (const id of ['egmo', 'jbmo', 'apho', 'silk-road-math', 'first-global', 'imo', 'ioai']) assert.equal(stage(id), 'goal', id);
  for (const id of ['first-robotics', 'igo', 'brain-bee', 'euler-olympiad']) assert.equal(stage(id), 'next', id);
});

test('the advice without a language model names where to start and what to do this month', () => {
  for (const language of ['ru', 'kk', 'en']) {
    const ask = sanitizeAsk({ focus: ['robotics'], grade: 7, level: 'none', note: 'хочу на международные соревнования вроде VEX' });
    const recs = recommendOlympiads(pupil(7), { ...askOptions(ask), limit: 14, now: NOW });
    const advice = offlineOlympiadAdvice(recs, { profile: pupil(7), ask, language, now: NOW });
    assert.ok(advice.headline.length > 10 && advice.summary.length > 10, `${language}: headline and summary`);
    assert.ok(advice.picks.length >= 5 && advice.picks.length <= 8, `${language}: ${advice.picks.length} picks`);
    assert.ok(advice.picks.every((p) => ['start', 'next', 'goal'].includes(p.stage) && OLYMPIAD_BY_ID.has(p.olympiadId || p.id)), `${language}: picks are from the catalogue`);
    assert.equal(advice.picks[0].stage, 'start', `${language}: the first pick is something to start with`);
    assert.ok(advice.firstSteps.length >= 2 && advice.firstSteps.every((s) => s.trim().length > 10), `${language}: first steps`);
    const picked = advice.picks.map((p) => p.olympiadId || p.id);
    assert.ok(picked.some((id) => id.startsWith('vex')), `${language}: VEX is among the picks: ${picked}`);
  }
});

test('the advice of a language model: only the shortlist, at least four picks, the rest filled up by the platform', () => {
  const profile = pupil(3, { interests: ['Робототехника'], targetRegions: ['kazakhstan'], olympiadLevel: 'none' });
  const ask = sanitizeAsk({ focus: ['robotics'], grade: 3, level: 'none', note: 'хотим на международные соревнования вроде VEX' });
  const recs = recommendOlympiads(profile, { ...askOptions(ask), limit: 14, now: NOW });
  const shortlist = new Set(recs.map((r) => r.olympiad.id));

  // What a small model really returned on the live site: two picks where four were asked for, a link in the headline.
  const model = {
    headline: ' Начните с [FIRST LEGO League (FLL)](https://www.firstrobotics.kz/) в категории Explore. ',
    summary: 'Для ученика 3 класса…',
    picks: [
      { id: 'fll', stage: 'start', why: 'Категория Explore — для детей 6–10 лет.', whenToRegister: 'Сентябрь–октябрь', prepPlan: 'Найдите кружок.', targetResult: 'Первый турнир' },
      { id: 'vex-iq', stage: 'сейчас', why: 'Вы назвали VEX.', whenToRegister: 'в январе', prepPlan: 'Найдите команду.', targetResult: 42 },
      { id: 'fll', stage: 'start', why: 'повтор' },
      { id: 'vex-v5', stage: 'goal', why: 'не для 3 класса' },
      { id: 'no-such-competition', stage: 'start', why: 'выдумано' },
      null,
    ],
    firstSteps: ['Найти кружок', '', 7, 'Собрать команду'],
    yearPlan: '- **Январь** — регистрация',
    warnings: 'нужна команда',
  };
  const advice = adviceFromModel(model, recs, { profile, ask, language: 'ru', limit: 8, now: NOW });
  assert.equal(advice.headline, 'Начните с [FIRST LEGO League (FLL)](https://www.firstrobotics.kz/) в категории Explore.');
  assert.deepEqual(advice.picks.slice(0, 2).map((x) => x.id), ['fll', 'vex-iq'], 'the model\'s own picks keep their order');
  assert.equal(advice.picks.length, 4, `four picks: ${advice.picks.map((x) => x.id)}`);
  assert.equal(new Set(advice.picks.map((x) => x.id)).size, 4, 'no competition twice');
  assert.ok(advice.picks.every((x) => shortlist.has(x.id) && x.name && /^https:\/\//.test(x.url)), 'only the shortlist, with a name and a link');
  assert.ok(advice.picks.every((x) => OLYMPIAD_BY_ID.get(x.id).subjects.includes('robotics')), 'the filled-up picks are on the theme asked');
  assert.deepEqual(advice.picks.map((x) => Boolean(x.fromRules)), [false, false, true, true], 'the platform marks what it added');
  assert.ok(advice.picks.slice(2).every((x) => x.why && x.whenToRegister && x.prepPlan && x.targetResult), 'and gives it the catalogue text');
  assert.equal(advice.picks[1].stage, 'start', 'an unknown stage is replaced by the platform\'s own');
  assert.equal(advice.picks[1].targetResult, '', 'a field that is not text is dropped');
  assert.deepEqual(advice.firstSteps, ['Найти кружок', 'Собрать команду']);
  assert.deepEqual(advice.warnings, [], 'warnings that are not a list are dropped');
  assert.ok(advice.picks.every((x, i) => i === 0 || ['start', 'next', 'goal'].indexOf(x.stage) >= ['start', 'next', 'goal'].indexOf(advice.picks[i - 1].stage)), 'start first, the goal last');

  // A full answer is left as it is; a short limit is not exceeded; nothing usable — the caller answers by the rules.
  const full = adviceFromModel({ picks: ['fll', 'vex-iq', 'wro', 'robotek-grand-tournament', 'roboland'].map((id) => ({ id, stage: 'start', why: 'x' })) }, recs, { profile, ask, limit: 8, now: NOW });
  assert.equal(full.picks.length, 5);
  assert.ok(full.picks.every((x) => !x.fromRules));
  assert.equal(adviceFromModel(model, recs, { profile, ask, limit: 3, now: NOW }).picks.length, 3);
  for (const empty of [null, {}, { picks: [] }, { picks: [{ id: 'no-such-competition' }] }, { picks: 'fll' }]) assert.equal(adviceFromModel(empty, recs, { profile, ask, now: NOW }), null);
});

test('a deadline: the answer in time is returned, a late one is not waited for', async () => {
  const later = (ms, value, fail = false) => new Promise((resolve, reject) => setTimeout(() => (fail ? reject(new Error(value)) : resolve(value)), ms));
  assert.equal(await withDeadline(later(5, 'in time'), 200, 'test'), 'in time');
  await assert.rejects(withDeadline(later(5, 'own failure', true), 200, 'test'), /own failure/);
  const started = Date.now();
  await assert.rejects(withDeadline(later(400, 'late'), 40, 'model'), (err) => err.code === 'DEADLINE' && /model: no answer in 0 s/.test(err.message));
  assert.ok(Date.now() - started < 300, 'the late promise is not waited for');
  // A failure after the deadline must not bring the process down as an unhandled rejection.
  await assert.rejects(withDeadline(later(60, 'late failure', true), 20, 'model'), { code: 'DEADLINE' });
  await later(90, 'settled');
});

test('the calendar puts every month of a season on the map and survives a competition without dates', () => {
  const recs = OLYMPIAD_DATABASE.filter((o) => o.grades.includes(7)).map((olympiad) => ({ olympiad }));
  const calendar = buildOlympiadCalendar(recs, { now: NOW });
  assert.equal(calendar.length, 12);
  assert.equal(calendar[0].month, '2026-12');
  assert.ok(calendar[0].items.some((x) => x.id === 'bebras'));
  assert.ok(OLYMPIAD_BY_ID.get('zhautykov-republican').monthsActive.length === 0, 'the record without announced dates is still there');
  assert.ok(calendar.every((m) => m.items.every((x) => x.id !== 'zhautykov-republican')));
});

test('the chat without a language model answers a competition question as one', async () => {
  // The AI service reads its configuration on import: no provider keys, and a database path of its own in case
  // anything asks for the store.
  Object.assign(process.env, { NODE_ENV: 'test', DB_DRIVER: 'sqlite', DB_FILE: path.join(os.tmpdir(), `uniroute-olympiads-test-${process.pid}.sqlite`), GEMINI_API_KEY: '', GROQ_API_KEY: '' });
  const { localAdvisorFallback } = await import('../services/ai.service.js');
  const profile = pupil(7, { interests: ['Робототехника'], targetRegions: ['kazakhstan'], targetUniversityIds: [] });

  const where = localAdvisorFallback('на какую сореву по робототехнике идти?', 'ru', profile);
  assert.match(where, /Робототехника/);
  for (const name of ['VEX IQ', 'FIRST LEGO League']) assert.ok(where.includes(name), `«куда идти»: ${name} is missing`);

  // A competition called by name is told about — even when the question also says «когда».
  const vex = localAdvisorFallback('что такое VEX и когда регистрация?', 'ru', profile);
  assert.ok(vex.includes('VEX IQ') && vex.includes('VEX V5') && vex.includes('events.vex.com'), 'VEX is described');
  assert.match(vex, /Регистрация: /);
  assert.match(vex, /Из Казахстана: /);

  // The class comes from the question, not from the profile: nothing for teenagers is offered to a ten-year-old.
  const child = localAdvisorFallback('сыну 10 лет, любит лего и роботов — куда пойти на соревнования?', 'ru', null);
  assert.ok(child.includes('FIRST LEGO League') && child.includes('VEX IQ'), 'a ten-year-old gets FLL and VEX IQ');
  assert.ok(!child.includes('VEX V5') && !child.includes('FIRST Global'), 'and nothing for the senior school');
  assert.match(child, /4 класс/);

  // Of the divisions that share a name, the one the child's class may enter is described; every line of the
  // list says what is the registration and what is the cost.
  const nine = localAdvisorFallback('сыну 9 лет, хочет на VEX — что это и как туда попасть?', 'ru', null);
  assert.ok(nine.includes('**[VEX IQ]') && !nine.includes('VEX V5'), 'a nine-year-old is told about VEX IQ only');
  assert.match(nine, /Что ещё подойдёт — 3 класс/);
  assert.match(nine, /— регистрация: .+; стоимость: /);

  // «бесплатно» and «язык» do not send the question to the grants or the language-courses answer.
  const english = localAdvisorFallback('бесплатные олимпиады по английскому языку для 5 класса', 'ru', null);
  assert.ok(english.includes('Hippo') && english.includes('5 класс'));

  // A question that is not about competitions keeps its own answer.
  const deadline = localAdvisorFallback('когда дедлайн подачи в NU?', 'ru', profile);
  assert.ok(!deadline.includes('VEX') && !deadline.includes('Соревнования, которые вам подходят'));

  for (const language of ['en', 'kk']) assert.ok(localAdvisorFallback('which robotics competition should I enter?', language, profile).includes('VEX IQ'), language);
});
