// UniRoute's own courses, shown as books on the shelves of «Курсы и программы → Курсы».
//
// Every book can be read: its pages (what matters, chapters, plan, mistakes, sources) live in `courseBooks.ts`
// under the same id. `status` is about the full video course: `'soon'` while the team is still writing it; set
// `status: 'open'` with a `url` and the title page gets a «Начать курс» button. Texts are written in Russian — `tx()` translates them for the Kazakh and English UI.
//
// How a course turns into a book:
//   shelf   — which shelf it stands on (COURSE_SHELVES); the order of COURSES is the order on the shelf
//             and gives every book its volume number («Том 03»), so append new courses at the end of a shelf;
//   spine   — a short title for the spine when `title` is long (the spine fits ~20 characters);
//   cloth   — the binding, one of the palette colours (see library.css → «Cloth»);
//   emblem  — the medallion on the cover;
//   lessons — optional; a longer course is a thicker book, and lessons/hours appear on the open page.
// Height and spine ornament are derived from `id`, so a book keeps its look when others are added.

export type CourseShelfId = 'languages' | 'admission' | 'stem' | 'skills';
export type CourseLevel = 'start' | 'base' | 'advanced';
export type CourseStatus = 'soon' | 'open';
/** Bindings: every colour is a token of the palette (DESIGN.md). Light cloths take ink lettering, the rest foil. */
export type CourseCloth = 'ink' | 'sapphire' | 'periwinkle' | 'steel' | 'indigo' | 'graphite' | 'ivory' | 'mist';
export type CourseEmblem =
  | 'languages'
  | 'mic'
  | 'calculator'
  | 'scroll'
  | 'globe'
  | 'pen'
  | 'landmark'
  | 'mail'
  | 'trophy'
  | 'messages'
  | 'sigma'
  | 'code'
  | 'flask'
  | 'atom'
  | 'feather'
  | 'calendar'
  | 'presentation'
  | 'compass'
  | 'target';
/** The object standing at the end of a shelf. */
export type ShelfDecor = 'globe' | 'stack' | 'telescope' | 'bookend';

export interface CourseShelf {
  id: CourseShelfId;
  decor: ShelfDecor;
}

export interface Course {
  id: string;
  shelf: CourseShelfId;
  title: string;
  /** Shorter title for the spine; `title` is used when absent. */
  spine?: string;
  /** One line under the title on the cover and on the first page. */
  subtitle: string;
  description: string;
  /** «Что внутри»: the planned modules, in order. */
  topics: string[];
  level: CourseLevel;
  cloth: CourseCloth;
  emblem: CourseEmblem;
  status: CourseStatus;
  /** Where «Начать курс» leads once the course is open. */
  url?: string;
  lessons?: number;
  hours?: number;
}

/** Shelves of the bookcase, top to bottom (two per row on a wide screen). Names live in the dictionaries: `lib.shelf.<id>`. */
export const COURSE_SHELVES: CourseShelf[] = [
  { id: 'languages', decor: 'globe' },
  { id: 'admission', decor: 'stack' },
  { id: 'stem', decor: 'telescope' },
  { id: 'skills', decor: 'bookend' },
];

export const COURSES: Course[] = [
  // ------------------------------------------------------------------ Languages and tests
  {
    id: 'ielts-academic',
    shelf: 'languages',
    title: 'IELTS Academic',
    subtitle: 'Стратегии для всех четырёх частей экзамена',
    description: 'Формат экзамена, критерии оценки Writing и Speaking, тайминг Reading и Listening и пробные тесты с разбором ошибок.',
    topics: ['Формат и шкала баллов', 'Listening: ловушки и тайминг', 'Reading: skimming и scanning', 'Writing Task 1 и Task 2', 'Speaking: структура ответа', 'Пробный экзамен с разбором'],
    level: 'base',
    cloth: 'sapphire',
    emblem: 'languages',
    status: 'soon',
  },
  {
    id: 'toefl-ibt',
    shelf: 'languages',
    title: 'TOEFL iBT',
    subtitle: 'Формат, тайминг и шаблоны ответов',
    description: 'Для тех, кто подаёт в вузы США и Канады: все секции экзамена, интегрированные задания и тренировка на время.',
    topics: ['Как устроен TOEFL iBT', 'Reading и Listening', 'Интегрированные задания', 'Writing for an Academic Discussion', 'Speaking на время'],
    level: 'base',
    cloth: 'ivory',
    emblem: 'mic',
    status: 'soon',
  },
  {
    id: 'digital-sat',
    shelf: 'languages',
    title: 'Digital SAT',
    subtitle: 'Math и Reading & Writing в адаптивном формате',
    description: 'Подготовка к цифровому SAT: адаптивные модули, частые темы по математике, грамматика и работа с короткими текстами.',
    topics: ['Адаптивный формат и Bluebook', 'Алгебра и функции', 'Геометрия и анализ данных', 'Reading & Writing: короткие тексты', 'Грамматика стандартного английского', 'Пробные модули'],
    level: 'advanced',
    cloth: 'ink',
    emblem: 'calculator',
    status: 'soon',
  },
  {
    id: 'ent',
    shelf: 'languages',
    title: 'ЕНТ: профильные предметы',
    spine: 'ЕНТ',
    subtitle: 'Математическая грамотность, чтение и профиль',
    description: 'План подготовки к ЕНТ: обязательные предметы, выбор профильной пары под специальность и разбор типичных заданий.',
    topics: ['Структура ЕНТ и баллы', 'Математическая грамотность', 'Грамотность чтения', 'История Казахстана', 'Профильные предметы'],
    level: 'base',
    cloth: 'periwinkle',
    emblem: 'scroll',
    status: 'soon',
  },
  {
    id: 'duolingo-english-test',
    shelf: 'languages',
    title: 'Duolingo English Test',
    spine: 'Duolingo English',
    subtitle: 'Сертификат, который сдают из дома',
    description: 'Типы заданий, техническая подготовка к экзамену из дома и то, как вузы читают результат DET.',
    topics: ['Типы заданий', 'Адаптивность и баллы', 'Writing и Speaking sample', 'Техника и правила экзамена'],
    level: 'start',
    cloth: 'steel',
    emblem: 'globe',
    status: 'soon',
  },

  // ------------------------------------------------------------------ Admissions
  {
    id: 'motivation-essay',
    shelf: 'admission',
    title: 'Мотивационное эссе',
    subtitle: 'От идеи до финального черновика',
    description: 'Как найти свою историю, построить структуру и пройти несколько кругов редактуры — на примерах сильных и слабых эссе.',
    topics: ['Поиск темы и истории', 'Структура и первый черновик', 'Голос и детали', 'Редактура и обратная связь', 'Эссе под конкретный вуз'],
    level: 'base',
    cloth: 'indigo',
    emblem: 'pen',
    status: 'soon',
  },
  {
    id: 'common-app',
    shelf: 'admission',
    title: 'Common App от А до Я',
    spine: 'Common App',
    subtitle: 'Анкета, активности и дополнительные эссе',
    description: 'Пошаговое заполнение Common App: разделы анкеты, список активностей, Additional Information и supplemental essays.',
    topics: ['Аккаунт и разделы анкеты', 'Activities: 150 символов', 'Honors и Additional Information', 'Supplemental essays', 'Проверка перед подачей'],
    level: 'advanced',
    cloth: 'ink',
    emblem: 'landmark',
    status: 'soon',
  },
  {
    id: 'recommendation-letters',
    shelf: 'admission',
    title: 'Рекомендательные письма',
    spine: 'Рекомендации',
    subtitle: 'Кого просить и как помочь учителю',
    description: 'Кого выбрать, когда и как попросить рекомендацию, что передать учителю и как письма загружаются через порталы вузов.',
    topics: ['Кого и когда просить', 'Памятка для учителя', 'Письма на английском', 'Подача через порталы'],
    level: 'start',
    cloth: 'mist',
    emblem: 'mail',
    status: 'soon',
  },
  {
    id: 'grants-and-scholarships',
    shelf: 'admission',
    title: 'Гранты и стипендии',
    subtitle: 'Где искать финансирование и как подаваться',
    description: 'Государственный грант, стипендии вузов и международные программы: требования, сроки и как собрать сильную заявку.',
    topics: ['Виды финансирования', 'Грант в Казахстане', 'Need-based и merit-based', 'Международные стипендии', 'Финансовые документы'],
    level: 'base',
    cloth: 'sapphire',
    emblem: 'trophy',
    status: 'soon',
  },
  {
    id: 'admissions-interview',
    shelf: 'admission',
    title: 'Интервью с приёмной комиссией',
    spine: 'Интервью',
    subtitle: 'Вопросы, ответы и пробные собеседования',
    description: 'Как проходят интервью с выпускниками и приёмными комиссиями, какие вопросы задают чаще всего и как тренировать ответы вслух.',
    topics: ['Форматы интервью', 'Рассказ о себе', 'Частые вопросы', 'Вопросы, которые задаёте вы', 'Пробное интервью'],
    level: 'base',
    cloth: 'graphite',
    emblem: 'messages',
    status: 'soon',
  },

  {
    id: 'what-decides',
    shelf: 'admission',
    title: 'Что решает при поступлении',
    spine: 'Что решает',
    subtitle: 'Балл, аттестат или вся заявка — по странам',
    description: 'В каждой системе поступления главный фактор свой. Книга показывает, что решает в вузах и колледжах Казахстана, в специализированных школах, в США, Великобритании, Европе и Азии — со ссылками на первоисточники.',
    topics: ['Вузы Казахстана', 'Колледжи Казахстана', 'Специализированные школы', 'Вузы США', 'Великобритания, Европа и Азия'],
    level: 'start',
    cloth: 'periwinkle',
    emblem: 'target',
    status: 'soon',
  },

  // ------------------------------------------------------------------ Olympiads and science
  {
    id: 'olympiad-math',
    shelf: 'stem',
    title: 'Олимпиадная математика',
    spine: 'Олимп. математика',
    subtitle: 'Комбинаторика, неравенства, теория чисел',
    description: 'Классические олимпиадные темы от школьного до республиканского уровня: идеи, методы и разбор задач прошлых лет.',
    topics: ['Логика и инварианты', 'Комбинаторика', 'Теория чисел', 'Неравенства', 'Геометрия'],
    level: 'advanced',
    cloth: 'ink',
    emblem: 'sigma',
    status: 'soon',
  },
  {
    id: 'algorithms',
    shelf: 'stem',
    title: 'Алгоритмы и программирование',
    spine: 'Алгоритмы',
    subtitle: 'Python и задачи олимпиадной информатики',
    description: 'Основы Python, структуры данных и алгоритмы — от первых задач до подготовки к олимпиадам по информатике.',
    topics: ['Python: основы', 'Сложность алгоритмов', 'Сортировки и поиск', 'Графы', 'Динамическое программирование'],
    level: 'base',
    cloth: 'steel',
    emblem: 'code',
    status: 'soon',
  },
  {
    id: 'research-project',
    shelf: 'stem',
    title: 'Исследовательский проект',
    spine: 'Исследование',
    subtitle: 'Научная работа в школе: от вопроса до статьи',
    description: 'Как выбрать тему, найти научного руководителя, провести эксперимент и оформить работу для конкурса или портфолио.',
    topics: ['Исследовательский вопрос', 'Обзор литературы', 'Методы и эксперимент', 'Статья и постер', 'Конкурсы научных проектов'],
    level: 'base',
    cloth: 'periwinkle',
    emblem: 'flask',
    status: 'soon',
  },
  {
    id: 'olympiad-physics',
    shelf: 'stem',
    title: 'Физика для олимпиад',
    spine: 'Физика',
    subtitle: 'Механика, электричество и оценки',
    description: 'Олимпиадная физика: ключевые разделы, физические оценки и подготовка к экспериментальному туру.',
    topics: ['Кинематика и динамика', 'Законы сохранения', 'Электричество', 'Оценки и размерности', 'Экспериментальный тур'],
    level: 'advanced',
    cloth: 'indigo',
    emblem: 'atom',
    status: 'soon',
  },

  // ------------------------------------------------------------------ Study skills
  {
    id: 'academic-writing',
    shelf: 'skills',
    title: 'Academic Writing',
    subtitle: 'Структура, аргументация и ссылки',
    description: 'Как писать академические тексты на английском: тезис, абзацы, аргументы, цитирование и академическая честность.',
    topics: ['Тезис и структура', 'Абзац и аргумент', 'Цитирование и ссылки', 'Академическая честность', 'Редактура'],
    level: 'base',
    cloth: 'ivory',
    emblem: 'feather',
    status: 'soon',
  },
  {
    id: 'study-planning',
    shelf: 'skills',
    title: 'Планирование подготовки',
    spine: 'Планирование',
    subtitle: 'Год до поступления — по неделям',
    description: 'Как разложить экзамены, эссе и документы по календарю, успеть к дедлайнам и не выгореть по дороге.',
    topics: ['Обратный отсчёт от дедлайнов', 'Недельный план', 'Привычки и фокус', 'Как не выгореть'],
    level: 'start',
    cloth: 'graphite',
    emblem: 'calendar',
    status: 'soon',
  },
  {
    id: 'public-speaking',
    shelf: 'skills',
    title: 'Публичные выступления',
    spine: 'Выступления',
    subtitle: 'Презентации, дебаты и уверенность',
    description: 'Как готовить выступление, строить слайды и держать внимание аудитории — для защиты проектов и интервью.',
    topics: ['Структура выступления', 'Слайды без перегруза', 'Голос и паузы', 'Дебаты', 'Ответы на вопросы'],
    level: 'start',
    cloth: 'sapphire',
    emblem: 'presentation',
    status: 'soon',
  },
  {
    id: 'choosing-a-major',
    shelf: 'skills',
    title: 'Выбор специальности',
    spine: 'Специальность',
    subtitle: 'Интересы, профессии и направления',
    description: 'Как соотнести интересы и сильные стороны с направлениями обучения и понять, куда ведёт каждая специальность.',
    topics: ['Интересы и сильные стороны', 'Карта направлений', 'Профессии и рынок труда', 'Разговор с родителями'],
    level: 'start',
    cloth: 'mist',
    emblem: 'compass',
    status: 'soon',
  },
];
