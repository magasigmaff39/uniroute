// Practice tests from the organisations that run the exams (and their official partners). UniRoute does not
// write or copy test items: it links to the official practice material, and the applicant logs the attempts.
// Links were opened in November 2026. `exam` matches the exam ids of «Мой путь» (src/utils/route.ts).

/** @typedef {{ id: string; exam: string; name: string; provider: string; url: string; official: boolean; cost: 'free' | 'paid'; format: 'online' | 'pdf' | 'app' | 'site'; what: string }} PracticeTest */

/** @type {PracticeTest[]} */
export const PRACTICE_TESTS = [
  // ЕНТ и КТ — Национальный центр тестирования
  { id: 'unt_prob', exam: 'unt', name: 'Пробное ЕНТ онлайн', provider: 'Национальный центр тестирования', url: 'https://prob-ent.testcenter.kz/', official: true, cost: 'free', format: 'online', what: 'Официальное пробное тестирование НЦТ: вход по ИИН, выбор пары профильных предметов, результат сразу после теста. Условия доступа в текущем году уточняйте на сайте НЦТ.' },
  { id: 'unt_ntc', exam: 'unt', name: 'Формат ЕНТ и спецификации тестов', provider: 'Национальный центр тестирования', url: 'https://testcenter.kz/', official: true, cost: 'free', format: 'site', what: 'Официальный формат ЕНТ: предметы, число заданий, время, пороговые баллы и даты года.' },
  { id: 'kt_ntc', exam: 'kt_master', name: 'Комплексное тестирование (магистратура)', provider: 'Национальный центр тестирования', url: 'https://app.testcenter.kz/', official: true, cost: 'free', format: 'online', what: 'Личный кабинет НЦТ: регистрация на тестирование, пробное тестирование и результаты.' },

  // English
  { id: 'ielts_samples', exam: 'ielts', name: 'IELTS: официальные примеры заданий', provider: 'IELTS (British Council, IDP, Cambridge)', url: 'https://ielts.org/take-a-test/preparation-resources/sample-test-questions', official: true, cost: 'free', format: 'online', what: 'Примеры всех четырёх частей — Listening, Reading, Writing, Speaking — для Academic и General Training, с ответами.' },
  { id: 'toefl_practice', exam: 'ielts', name: 'TOEFL iBT: пробный тест', provider: 'ETS', url: 'https://www.ets.org/toefl/test-takers/ibt/prepare/practice-tests.html', official: true, cost: 'free', format: 'online', what: 'Официальный бесплатный пробный TOEFL iBT от организатора экзамена; полные платные варианты — там же.' },
  { id: 'det_practice', exam: 'ielts', name: 'Duolingo English Test: практика', provider: 'Duolingo', url: 'https://englishtest.duolingo.com/practice', official: true, cost: 'free', format: 'online', what: 'Бесплатный пробный тест в формате экзамена с примерной оценкой. Duolingo принимают многие вузы США и Канады — проверяйте у своего вуза.' },

  // SAT / ACT
  { id: 'sat_bluebook', exam: 'sat', name: 'SAT: полные пробные тесты (Bluebook)', provider: 'College Board', url: 'https://satsuite.collegeboard.org/practice/practice-tests', official: true, cost: 'free', format: 'app', what: 'Полноценные адаптивные пробные SAT в приложении Bluebook — то же приложение, что на экзамене, с подсчётом баллов.' },
  { id: 'sat_khan', exam: 'sat', name: 'Digital SAT на Khan Academy', provider: 'Khan Academy — официальный партнёр College Board', url: 'https://www.khanacademy.org/test-prep/digital-sat', official: true, cost: 'free', format: 'online', what: 'Бесплатные уроки и задания по всем темам Digital SAT, подобранные по уровню.' },
  { id: 'act_practice', exam: 'sat', name: 'ACT: бесплатные пробные тесты', provider: 'ACT', url: 'https://www.act.org/content/act/en/products-and-services/the-act/test-preparation/free-act-test-prep.html', official: true, cost: 'free', format: 'online', what: 'Официальные пробные ACT — альтернатива SAT для вузов США.' },

  // Китайский и корейский
  { id: 'hsk_cti', exam: 'hsk', name: 'HSK: официальный сайт экзамена', provider: 'Chinese Testing International', url: 'https://www.chinesetest.cn/', official: true, cost: 'free', format: 'site', what: 'Организатор HSK: формат по уровням, образцы заданий и регистрация. Сайт в основном на китайском и английском.' },
  { id: 'topik_niied', exam: 'topik', name: 'TOPIK: прошлые варианты', provider: 'NIIED (Минобразования Кореи)', url: 'https://www.topik.go.kr/', official: true, cost: 'free', format: 'pdf', what: 'Официальный сайт TOPIK публикует варианты прошлых экзаменов с аудио и ответами (раздел 기출문제). Сайт на корейском.' },

  // Свой экзамен вуза
  { id: 'nuet_sample', exam: 'internal', name: 'Sample NUET (Назарбаев Университет)', provider: 'Центр подготовительных программ NU', url: 'https://cps.nu.edu.kz/sample_nuet', official: true, cost: 'paid', format: 'online', what: 'Пробный NUET от самого университета: математика и критическое мышление, разбор ошибок. Платно, стоимость и даты — на странице.' },

  // Магистратура и MBA
  { id: 'gre_powerprep', exam: 'gre_gmat', name: 'GRE: POWERPREP', provider: 'ETS', url: 'https://www.ets.org/gre/test-takers/general-test/prepare/powerprep.html', official: true, cost: 'free', format: 'online', what: 'Два бесплатных полных пробных GRE General Test в формате экзамена.' },
  { id: 'gmat_official', exam: 'gre_gmat', name: 'GMAT: официальная подготовка', provider: 'GMAC (mba.com)', url: 'https://www.mba.com/exams/gmat-exam/prepare-for-the-gmat-exam', official: true, cost: 'free', format: 'online', what: 'Бесплатный стартовый набор и пробные экзамены GMAT от организатора.' },

  // Французский
  { id: 'delf_examples', exam: 'french', name: 'DELF: примеры экзаменов', provider: 'France Éducation international', url: 'https://www.france-education-international.fr/diplome/delf-tout-public/exemples-sujets', official: true, cost: 'free', format: 'pdf', what: 'Официальные примеры экзаменов DELF по уровням — с аудио и ключами.' },
];

/** Exams with no public practice test: the route suggests asking the admissions office for a sample instead. */
export const NO_PUBLIC_TEST = ['creative', 'special_pedagogy', 'school_entrance', 'college_entrance'];
