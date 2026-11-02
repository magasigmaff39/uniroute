// Language learning knowledge base: CEFR levels, language exams and how their scores map to CEFR, what a
// language course abroad costs per country, the visa rules for language students, and free resources.
// Shared by the frontend («Изучение языков») and the backend (AI grounding). Prices are ORIENTATION ranges
// collected by the team in 11.2026 from schools' public price lists — the UI always labels them as estimates
// and links the official pages; visa rules change, so every rule carries its official source.

/** CEFR levels in order; the index (1–6) is the scale the calculators work on. */
export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/**
 * Cumulative guided learning hours to reach a level from zero (Cambridge English estimates for English:
 * A2 ≈ 180–200, B1 ≈ 350–400, B2 ≈ 500–600, C1 ≈ 700–800, C2 ≈ 1000–1200). Other languages are scaled
 * by `factor` below.
 */
export const CEFR_HOURS = { A0: 0, A1: 95, A2: 190, B1: 375, B2: 550, C1: 750, C2: 1100 };

/** Short description of what each level means for studying abroad. */
export const CEFR_DESCRIPTIONS = {
  A1: 'Простые фразы о себе, вывески, бытовые ситуации с опорой на жесты.',
  A2: 'Магазин, транспорт, короткие письма. Для жизни в стране — минимум, для учёбы — мало.',
  B1: 'Понимаете основное в лекциях на знакомые темы, пишете связные тексты. Порог многих Foundation и колледжей.',
  B2: 'Свободно общаетесь, читаете учебную литературу. Типичный порог бакалавриата (IELTS 5.5–6.5).',
  C1: 'Академический язык: семинары, эссе, научные статьи. Порог топ-вузов и магистратуры (IELTS 7.0+).',
  C2: 'Владение на уровне образованного носителя.',
};

/**
 * Languages offered in the calculator. `factor` scales the hours for a speaker of Russian / Kazakh:
 * Slavic Czech is easier, Turkish is a Turkic language like Kazakh, East Asian scripts take roughly twice
 * as long. These are the team's heuristic, shown in the UI as such.
 */
export const STUDY_LANGUAGES = [
  { id: 'en', label: 'Английский', native: 'English', factor: 1, exams: ['ielts', 'toefl', 'duolingo'], countries: ['uk', 'ie', 'mt', 'us', 'ca', 'au'] },
  { id: 'de', label: 'Немецкий', native: 'Deutsch', factor: 1.15, exams: ['testdaf', 'goethe', 'dsh'], countries: ['de'] },
  { id: 'fr', label: 'Французский', native: 'Français', factor: 1.1, exams: ['delf'], countries: ['fr'] },
  { id: 'es', label: 'Испанский', native: 'Español', factor: 1, exams: ['dele'], countries: ['es'] },
  { id: 'cs', label: 'Чешский', native: 'Čeština', factor: 0.85, exams: ['cce'], countries: ['cz'] },
  { id: 'tr', label: 'Турецкий', native: 'Türkçe', factor: 0.8, exams: ['tomer'], countries: ['tr'] },
  { id: 'ko', label: 'Корейский', native: '한국어', factor: 1.8, exams: ['topik'], countries: ['kr'] },
  { id: 'ja', label: 'Японский', native: '日本語', factor: 2, exams: ['jlpt'], countries: ['jp'] },
  { id: 'zh', label: 'Китайский', native: '中文', factor: 2, exams: ['hsk'], countries: ['cn'] },
];

/**
 * Language exams. `scale` is either 'band' (numeric score mapped to the CEFR index through `points`, piecewise
 * linear) or 'level' (the certificate itself names the level; `levels` maps each option to the CEFR index).
 */
export const LANGUAGE_EXAMS = [
  {
    id: 'ielts',
    name: 'IELTS Academic',
    language: 'en',
    scale: 'band',
    points: [[3, 2], [4, 3], [5.5, 4], [7, 5], [8.5, 6], [9, 6.3]],
    targets: [5, 5.5, 6, 6.5, 7, 7.5, 8],
    validity: '2 года',
    typical: 'Бакалавриат: 5.5–6.5; магистратура и топ-вузы: 6.5–7.5. NU и многие вузы не принимают IELTS Online.',
    format: 'Listening, Reading, Writing, Speaking; на компьютере или на бумаге в тестовом центре.',
    url: 'https://ielts.org',
  },
  {
    id: 'toefl',
    name: 'TOEFL iBT',
    language: 'en',
    scale: 'band',
    points: [[30, 2.3], [42, 3], [72, 4], [95, 5], [114, 6], [120, 6.3]],
    targets: [60, 72, 80, 90, 100, 110],
    validity: '2 года',
    typical: 'Бакалавриат США: 80–100; топ-программы: 100+. С 2026 года ETS дополнительно сообщает балл по шкале 1–6, согласованной с CEFR.',
    format: 'Reading, Listening, Speaking, Writing; в центре или Home Edition (не все вузы принимают домашний формат).',
    url: 'https://www.ets.org/toefl',
  },
  {
    id: 'duolingo',
    name: 'Duolingo English Test',
    language: 'en',
    scale: 'band',
    points: [[55, 2], [85, 3], [115, 4], [140, 5], [155, 6], [160, 6.2]],
    targets: [95, 105, 110, 115, 120, 125, 130],
    validity: '2 года',
    typical: 'Принимают многие вузы США, Канады, Европы (обычно 105–125). Уточняйте — топ-вузы РК и Европы часто не принимают.',
    format: 'Онлайн-тест около часа из дома, результат за 2 дня.',
    url: 'https://englishtest.duolingo.com',
  },
  {
    id: 'testdaf',
    name: 'TestDaF',
    language: 'de',
    scale: 'level',
    levels: { 'TDN 3': 4, 'TDN 4': 4.6, 'TDN 5': 5.2 },
    validity: 'бессрочно (вузы могут требовать недавний)',
    typical: 'Немецкоязычные программы: обычно TDN 4 во всех частях (≈ B2/C1).',
    format: 'Чтение, аудирование, письмо, устная часть; цифровой формат в центрах.',
    url: 'https://www.testdaf.de',
  },
  {
    id: 'goethe',
    name: 'Goethe-Zertifikat',
    language: 'de',
    scale: 'level',
    levels: { A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 },
    validity: 'бессрочно',
    typical: 'Studienkolleg: B1–B2; бакалавриат на немецком: C1; Ausbildung и виза Au Pair: от A1–B1.',
    format: 'Модульный экзамен по уровням CEFR.',
    url: 'https://www.goethe.de/en/spr/prf.html',
  },
  {
    id: 'dsh',
    name: 'DSH',
    language: 'de',
    scale: 'level',
    levels: { 'DSH-1': 4, 'DSH-2': 5, 'DSH-3': 5.6 },
    validity: 'бессрочно',
    typical: 'Экзамен самого вуза для поступления; большинство программ требуют DSH-2.',
    format: 'Сдаётся в немецком вузе, часто после его подготовительного курса.',
    url: 'https://www.daad.de/en/studying-in-germany/requirements/language-skills/',
  },
  {
    id: 'delf',
    name: 'DELF / DALF',
    language: 'fr',
    scale: 'level',
    levels: { 'DELF A2': 2, 'DELF B1': 3, 'DELF B2': 4, 'DALF C1': 5, 'DALF C2': 6 },
    validity: 'бессрочно',
    typical: 'Франкоязычный бакалавриат во Франции: обычно B2; экзамен заменяет тест TCF/TEF.',
    format: 'Четыре навыка, отдельный диплом на каждый уровень.',
    url: 'https://www.france-education-international.fr/en/delf-dalf',
  },
  {
    id: 'dele',
    name: 'DELE',
    language: 'es',
    scale: 'level',
    levels: { A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 },
    validity: 'бессрочно',
    typical: 'Испанские вузы на испанском: обычно B2.',
    format: 'Экзамен Института Сервантеса по уровням CEFR.',
    url: 'https://examenes.cervantes.es',
  },
  {
    id: 'cce',
    name: 'CCE (сертификат по чешскому)',
    language: 'cs',
    scale: 'level',
    levels: { A2: 2, B1: 3, B2: 4, C1: 5 },
    validity: 'бессрочно',
    typical: 'Бесплатная учёба на чешском в государственных вузах: обычно B2.',
    format: 'Экзамен Карлова университета (ÚJOP), сдаётся после подготовительного курса.',
    url: 'https://ujop.cuni.cz',
  },
  {
    id: 'tomer',
    name: 'TÖMER',
    language: 'tr',
    scale: 'level',
    levels: { A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 },
    validity: 'обычно 2 года для вузов',
    typical: 'Турецкоязычные программы: обычно C1 (иногда B2 с условием довыучить язык).',
    format: 'Экзамен языковых центров турецких университетов.',
    url: 'https://tomer.ankara.edu.tr',
  },
  {
    id: 'topik',
    name: 'TOPIK',
    language: 'ko',
    scale: 'level',
    levels: { 'TOPIK 2': 2, 'TOPIK 3': 3, 'TOPIK 4': 4, 'TOPIK 5': 5, 'TOPIK 6': 6 },
    validity: '2 года',
    typical: 'Корейскоязычный бакалавриат: TOPIK 3 при поступлении, часто TOPIK 4 к выпуску; GKS даёт год языка.',
    format: 'TOPIK I (уровни 1–2) и TOPIK II (3–6); бумажный и цифровой формат.',
    url: 'https://www.topik.go.kr',
  },
  {
    id: 'jlpt',
    name: 'JLPT',
    language: 'ja',
    scale: 'level',
    levels: { N4: 2, N3: 3, N2: 4, N1: 5 },
    validity: 'бессрочно',
    typical: 'Японоязычные программы: обычно N2 (плюс EJU для бакалавриата).',
    format: 'Два раза в год (июль и декабрь), уровни N5–N1.',
    url: 'https://www.jlpt.jp/e/',
  },
  {
    id: 'hsk',
    name: 'HSK',
    language: 'zh',
    scale: 'level',
    levels: { 'HSK 3': 3, 'HSK 4': 4, 'HSK 5': 5, 'HSK 6': 6 },
    validity: '2 года для поступления',
    typical: 'Китаеязычный бакалавриат: HSK 4 (180+), часть специальностей — HSK 5. На практике HSK 4 ближе к B1.',
    format: 'Компьютерный или бумажный тест; вводится новая шкала HSK 3.0 из 9 уровней.',
    url: 'https://www.chinesetest.cn',
  },
];

/**
 * What a language course abroad costs, USD per week (orientation for 2026/27, average city; capitals are
 * dearer). `course20`/`course30` — tuition for 20 / 30 lessons a week; housing per week; `registration` —
 * one-time enrolment + materials; `insuranceWeek`; `visa` — consulate fee for the visa language students
 * usually need; `flight` — return ticket from Almaty/Astana. Null = the option is rare in that country.
 */
export const DESTINATIONS = [
  { id: 'uk', label: 'Великобритания', flag: '🇬🇧', languages: ['en'], course20: 350, course30: 470, homestay: 260, residence: 330, apartment: 300, registration: 120, insuranceWeek: 25, visa: 170, flight: 650 },
  { id: 'ie', label: 'Ирландия', flag: '🇮🇪', languages: ['en'], course20: 260, course30: 330, homestay: 280, residence: 350, apartment: 300, registration: 110, insuranceWeek: 6, visa: 70, flight: 650 },
  { id: 'mt', label: 'Мальта', flag: '🇲🇹', languages: ['en'], course20: 240, course30: 310, homestay: 220, residence: 230, apartment: 200, registration: 100, insuranceWeek: 15, visa: 100, flight: 450 },
  { id: 'us', label: 'США', flag: '🇺🇸', languages: ['en'], course20: 380, course30: 460, homestay: 330, residence: 450, apartment: 380, registration: 180, insuranceWeek: 35, visa: 535, flight: 1100 },
  { id: 'ca', label: 'Канада', flag: '🇨🇦', languages: ['en', 'fr'], course20: 330, course30: 400, homestay: 260, residence: 350, apartment: 300, registration: 170, insuranceWeek: 25, visa: 110, flight: 1100 },
  { id: 'au', label: 'Австралия', flag: '🇦🇺', languages: ['en'], course20: 320, course30: 370, homestay: 250, residence: 300, apartment: 260, registration: 170, insuranceWeek: 15, visa: 1300, flight: 1300 },
  { id: 'de', label: 'Германия', flag: '🇩🇪', languages: ['de'], course20: 220, course30: 290, homestay: 230, residence: 220, apartment: 200, registration: 80, insuranceWeek: 15, visa: 85, flight: 450 },
  { id: 'fr', label: 'Франция', flag: '🇫🇷', languages: ['fr'], course20: 240, course30: 320, homestay: 260, residence: 260, apartment: 250, registration: 80, insuranceWeek: 15, visa: 105, flight: 500 },
  { id: 'es', label: 'Испания', flag: '🇪🇸', languages: ['es'], course20: 200, course30: 270, homestay: 220, residence: 240, apartment: 180, registration: 70, insuranceWeek: 15, visa: 105, flight: 550 },
  { id: 'cz', label: 'Чехия', flag: '🇨🇿', languages: ['cs'], course20: 170, course30: 200, homestay: null, residence: 110, apartment: 160, registration: 60, insuranceWeek: 15, visa: 110, flight: 400 },
  { id: 'tr', label: 'Турция', flag: '🇹🇷', languages: ['tr'], course20: 100, course30: 130, homestay: null, residence: 90, apartment: 120, registration: 30, insuranceWeek: 5, visa: 60, flight: 300 },
  { id: 'kr', label: 'Южная Корея', flag: '🇰🇷', languages: ['ko'], course20: 140, course30: null, homestay: null, residence: 100, apartment: 120, registration: 60, insuranceWeek: 12, visa: 60, flight: 500 },
  { id: 'jp', label: 'Япония', flag: '🇯🇵', languages: ['ja'], course20: 110, course30: null, homestay: 230, residence: 120, apartment: 130, registration: 350, insuranceWeek: 5, visa: 25, flight: 700 },
  { id: 'cn', label: 'Китай', flag: '🇨🇳', languages: ['zh'], course20: 90, course30: 110, homestay: null, residence: 70, apartment: 120, registration: 60, insuranceWeek: 4, visa: 60, flight: 400 },
];

/**
 * Visa rules for language students by destination (citizens of Kazakhstan). `short` — what covers a short
 * course, `long` — what a long course needs, `work` — whether a language student may work, `switch` — whether
 * the status can be changed or extended inside the country. Always confirm with the official source.
 */
export const VISA_RULES = [
  {
    country: 'uk',
    short: 'До 6 месяцев — гостевая виза Standard Visitor (учёба разрешена, работа — нет). Курсы английского 6–11 месяцев — Short-term study visa (с 16 лет).',
    long: 'Student visa (CAS от лицензированного спонсора) — для программ уровня Foundation/бакалавриата и курсов английского уровня B2+.',
    work: 'На гостевой и Short-term study — запрещена. На Student visa — ограниченно, зависит от уровня программы и спонсора.',
    switch: 'Short-term study нельзя продлить или сменить внутри страны — нужно выезжать.',
    url: 'https://www.gov.uk/browse/visas-immigration/student-visas',
  },
  {
    country: 'ie',
    short: 'Курсы до 3 месяцев — краткосрочная виза C (Study). Гражданам РК виза нужна.',
    long: 'Курс от 25 недель в школе из списка ILEP — виза D (Study) и регистрация Stamp 2.',
    work: 'Stamp 2: до 20 ч/нед во время учёбы и до 40 ч/нед в каникулы — главная причина популярности Ирландии.',
    switch: 'Stamp 2 продлевается при продолжении обучения; для языковых курсов действует лимит общего срока.',
    url: 'https://www.irishimmigration.ie',
  },
  {
    country: 'mt',
    short: 'До 90 дней — шенгенская виза C.',
    long: 'Дольше 90 дней — национальная виза D и вид на жительство для обучения.',
    work: 'После 90 дней обучения можно запросить разрешение на подработку до 20 ч/нед (через Jobsplus) — проверяйте актуальные условия.',
    switch: 'Продление — через Identità при продолжении курса.',
    url: 'https://identita.gov.mt',
  },
  {
    country: 'us',
    short: 'Гостевая виза B разрешает только короткие развлекательные курсы (менее 18 ч/нед).',
    long: 'Интенсивный курс английского (18+ ч/нед) — только студенческая виза F-1 (форма I-20 от школы с сертификацией SEVP).',
    work: 'Студенты языковых школ на F-1 работать за пределами кампуса не могут.',
    switch: 'Смена статуса внутри США возможна, но долгая; надёжнее подавать на новую визу из дома.',
    url: 'https://travel.state.gov/content/travel/en/us-visas/study/student-visa.html',
  },
  {
    country: 'ca',
    short: 'Курсы до 6 месяцев — без study permit, по гостевой визе (TRV).',
    long: 'Курсы дольше 6 месяцев — study permit.',
    work: 'Студенты только языковых курсов работать не могут; PGWP после языковых курсов не выдаётся.',
    switch: 'Переход в колледж/вуз — новое разрешение на учёбу, часто можно подать изнутри страны.',
    url: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada.html',
  },
  {
    country: 'au',
    short: 'До 3 месяцев учёбы — гостевая виза (subclass 600).',
    long: 'Курс ELICOS дольше 3 месяцев — Student visa (subclass 500); с 2025 г. пошлина около 2000 AUD.',
    work: 'Subclass 500: до 48 ч за две недели во время учёбы, без ограничений в каникулы.',
    switch: 'Можно перейти на следующий курс (например, ELICOS → бакалавриат) внутри страны при соблюдении условий визы.',
    url: 'https://immi.homeaffairs.gov.au',
  },
  {
    country: 'de',
    short: 'До 90 дней — шенгенская виза.',
    long: 'Интенсивный курс от 18 ч/нед — виза для языкового курса (до 12 месяцев). Курс, готовящий к вузу (условное зачисление, Studienkolleg), — виза для подготовки к учёбе.',
    work: 'Виза языкового курса — без права работы. Студенческий статус — до 140 полных или 280 половинных дней в году.',
    switch: 'С визы языкового курса сменить статус внутри страны трудно; если цель — вуз, сразу оформляйте визу для подготовки к учёбе.',
    url: 'https://www.make-it-in-germany.com/en/visa-residence/types/language-course',
  },
  {
    country: 'fr',
    short: 'До 90 дней — шенгенская виза.',
    long: '3–6 месяцев — временная долгосрочная виза студента (VLS-T); больше 6 месяцев — VLS-TS «étudiant».',
    work: 'VLS-T — без работы; VLS-TS — до 964 ч в год.',
    switch: 'VLS-TS продлевается через вид на жительство при продолжении обучения.',
    url: 'https://france-visas.gouv.fr',
  },
  {
    country: 'es',
    short: 'До 90 дней — шенгенская виза.',
    long: 'Дольше 90 дней — разрешение на пребывание для обучения. В 2025 году правила для языковых курсов ужесточены — уточняйте в консульстве.',
    work: 'Зависит от программы; для языковых курсов — уточняйте актуальные правила.',
    switch: 'Уточняйте в консульстве Испании.',
    url: 'https://www.exteriores.gob.es',
  },
  {
    country: 'cz',
    short: 'До 90 дней — шенгенская виза.',
    long: 'Годовой подготовительный курс (например, ÚJOP Карлова университета) — долгосрочная виза для учёбы.',
    work: 'Слушатели подготовительных курсов обычно не имеют свободного доступа к работе; после зачисления на аккредитованную программу — имеют.',
    switch: 'После зачисления в вуз — продление статуса внутри страны.',
    url: 'https://www.mvcr.cz/mvcren/',
  },
  {
    country: 'tr',
    short: 'Короткие поездки — без визы для граждан РК (срок пребывания уточняйте перед поездкой).',
    long: 'Курс TÖMER или учёба — студенческий вид на жительство (ikamet) после зачисления.',
    work: 'Студентам нужна отдельная разрешительная процедура; подработка ограничена.',
    switch: 'Статус оформляется и продлевается внутри страны через e-ikamet.',
    url: 'https://e-ikamet.goc.gov.tr',
  },
  {
    country: 'kr',
    short: 'Граждане РК — до 30 дней без визы; для коротких курсов этого хватает.',
    long: 'Языковая программа при университете — виза D-4-1.',
    work: 'Подработка разрешена после 6 месяцев пребывания и с разрешением иммиграционной службы, часы ограничены.',
    switch: 'После зачисления в вуз D-4 меняется на D-2 внутри страны.',
    url: 'https://www.studyinkorea.go.kr',
  },
  {
    country: 'jp',
    short: 'Курс до 90 дней — краткосрочная виза (нужна гражданам РК), работа запрещена.',
    long: 'Языковая школа дольше 3 месяцев — статус «Student» по сертификату CoE, который запрашивает школа.',
    work: 'До 28 ч/нед при разрешении на внеучебную деятельность.',
    switch: 'Переход в университет или колледж — продление статуса внутри Японии.',
    url: 'https://www.studyinjapan.go.jp/en/',
  },
  {
    country: 'cn',
    short: 'Граждане РК — до 30 дней без визы для туризма и деловых поездок; для курсов нужны учебные визы.',
    long: 'Курс до 180 дней — виза X2; дольше — X1 и вид на жительство.',
    work: 'Подработка только с одобрения вуза и миграционной службы.',
    switch: 'X1 → вид на жительство для учёбы оформляется после приезда.',
    url: 'https://www.campuschina.org',
  },
];

/** Free, reputable resources to start before (or instead of) a paid course. */
export const LANGUAGE_RESOURCES = {
  en: [
    { title: 'British Council LearnEnglish', url: 'https://learnenglish.britishcouncil.org' },
    { title: 'BBC Learning English', url: 'https://www.bbc.co.uk/learningenglish' },
    { title: 'IELTS Liz', url: 'https://ieltsliz.com' },
    { title: 'Официальная подготовка к TOEFL (ETS)', url: 'https://www.ets.org/toefl' },
  ],
  de: [
    { title: 'Deutsche Welle — Learn German', url: 'https://learngerman.dw.com' },
    { title: 'Goethe-Institut — упражнения онлайн', url: 'https://www.goethe.de/en/spr/ueb.html' },
  ],
  fr: [
    { title: 'TV5MONDE Apprendre', url: 'https://apprendre.tv5monde.com' },
    { title: 'RFI Savoirs', url: 'https://savoirs.rfi.fr' },
  ],
  es: [{ title: 'Centro Virtual Cervantes', url: 'https://cvc.cervantes.es' }],
  cs: [{ title: 'ÚJOP Карлова университета', url: 'https://ujop.cuni.cz' }],
  tr: [{ title: 'Yunus Emre — Türkçe öğretim', url: 'https://www.turkcede.org' }],
  ko: [
    { title: 'King Sejong Institute Online', url: 'https://www.iksi.or.kr' },
    { title: 'Talk To Me In Korean', url: 'https://talktomeinkorean.com' },
  ],
  ja: [
    { title: 'NHK WORLD — Easy Japanese', url: 'https://www3.nhk.or.jp/nhkworld/en/learnjapanese/' },
    { title: 'Japan Foundation — Minato', url: 'https://minato-jf.jp' },
  ],
  zh: [{ title: 'Chinese for Beginners (Peking University, Coursera)', url: 'https://www.coursera.org/learn/learn-chinese' }],
};

/** Accommodation types offered by the package configurator. */
export const HOUSING_TYPES = ['homestay', 'residence', 'apartment'];

export const DESTINATION_BY_ID = new Map(DESTINATIONS.map((d) => [d.id, d]));
export const EXAM_BY_ID = new Map(LANGUAGE_EXAMS.map((e) => [e.id, e]));
export const LANGUAGE_BY_ID = new Map(STUDY_LANGUAGES.map((l) => [l.id, l]));
