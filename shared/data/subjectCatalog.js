// Subjects of UniRoute's own diagnostic test («Тест по предметам»): names, topics with study advice, the words a
// student may type for a subject in the profile (profileSubjects is free text), and the subject pairs that follow
// from a field of study. Safe for the browser — the questions and their answers live in questionBank.js, which
// only the server imports.
//
// To add a subject: add it here (name, aliases, topics with advice) and add its questions to questionBank.js with
// the same subject and topic ids. The test picks it up without other changes.

/** @typedef {{ ru: string, kk: string, en: string }} Text */

/** @type {Record<string, { name: Text, aliases: string[], topics: Record<string, { name: Text, advice: Text }> }>} */
export const SUBJECTS = {
  math: {
    name: { ru: 'Математика', kk: 'Математика', en: 'Mathematics' },
    aliases: ['математика', 'алгебра', 'геометрия', 'алгебра и начала анализа', 'матем', 'математикалық сауаттылық', 'math', 'maths', 'mathematics', 'algebra', 'geometry', 'calculus'],
    topics: {
      algebra: {
        name: { ru: 'Алгебра и уравнения', kk: 'Алгебра және теңдеулер', en: 'Algebra and equations' },
        advice: { ru: 'Отработайте линейные и квадратные уравнения, теорему Виета и метод интервалов для неравенств.', kk: 'Сызықтық және квадрат теңдеулерді, Виет теоремасын және теңсіздіктерге арналған интервалдар әдісін пысықтаңыз.', en: 'Practise linear and quadratic equations, Vieta’s theorem and the interval method for inequalities.' },
      },
      functions: {
        name: { ru: 'Функции и производная', kk: 'Функциялар және туынды', en: 'Functions and derivatives' },
        advice: { ru: 'Повторите графики основных функций, угловой коэффициент и правила дифференцирования.', kk: 'Негізгі функциялардың графиктерін, бұрыштық коэффициентті және дифференциалдау ережелерін қайталаңыз.', en: 'Review the graphs of the basic functions, the slope of a line and the rules of differentiation.' },
      },
      geometry: {
        name: { ru: 'Геометрия', kk: 'Геометрия', en: 'Geometry' },
        advice: { ru: 'Повторите теорему Пифагора, свойства треугольников и формулы площадей фигур.', kk: 'Пифагор теоремасын, үшбұрыштардың қасиеттерін және фигуралар аудандарының формулаларын қайталаңыз.', en: 'Review Pythagoras’ theorem, the properties of triangles and the area formulas.' },
      },
      probability: {
        name: { ru: 'Вероятность и комбинаторика', kk: 'Ықтималдық және комбинаторика', en: 'Probability and combinatorics' },
        advice: { ru: 'Разберите сочетания и размещения и вероятность через противоположное событие.', kk: 'Терулер мен орналастыруларды және қарама-қарсы оқиға арқылы ықтималдықты талдаңыз.', en: 'Work through combinations, arrangements and probability via the complementary event.' },
      },
    },
  },
  physics: {
    name: { ru: 'Физика', kk: 'Физика', en: 'Physics' },
    aliases: ['физика', 'physics'],
    topics: {
      mechanics: {
        name: { ru: 'Механика', kk: 'Механика', en: 'Mechanics' },
        advice: { ru: 'Повторите законы Ньютона, формулы равноускоренного движения и свободного падения.', kk: 'Ньютон заңдарын, бірқалыпты үдемелі қозғалыс пен еркін түсу формулаларын қайталаңыз.', en: 'Review Newton’s laws and the formulas of uniformly accelerated motion and free fall.' },
      },
      electricity: {
        name: { ru: 'Электричество', kk: 'Электр', en: 'Electricity' },
        advice: { ru: 'Отработайте закон Ома и расчёт последовательного и параллельного соединения.', kk: 'Ом заңын және тізбектей әрі параллель жалғауды есептеуді пысықтаңыз.', en: 'Practise Ohm’s law and series and parallel circuits.' },
      },
      thermal: {
        name: { ru: 'Тепловые явления', kk: 'Жылу құбылыстары', en: 'Thermal physics' },
        advice: { ru: 'Повторите количество теплоты, шкалу Кельвина и газовые законы.', kk: 'Жылу мөлшерін, Кельвин шкаласын және газ заңдарын қайталаңыз.', en: 'Review heat and specific heat, the Kelvin scale and the gas laws.' },
      },
      waves_optics: {
        name: { ru: 'Волны и оптика', kk: 'Толқындар және оптика', en: 'Waves and optics' },
        advice: { ru: 'Повторите связь скорости, частоты и длины волны и законы отражения света.', kk: 'Толқын жылдамдығы, жиілігі мен ұзындығының байланысын және жарықтың шағылу заңдарын қайталаңыз.', en: 'Review how speed, frequency and wavelength relate, and the laws of reflection.' },
      },
    },
  },
  informatics: {
    name: { ru: 'Информатика', kk: 'Информатика', en: 'Computer science' },
    aliases: ['информатика', 'программирование', 'программалау', 'computer science', 'informatics', 'programming', 'cs', 'ict', 'икт'],
    topics: {
      number_systems: {
        name: { ru: 'Системы счисления и информация', kk: 'Санау жүйелері және ақпарат', en: 'Number systems and information' },
        advice: { ru: 'Отработайте перевод между двоичной и десятичной системами и единицы информации.', kk: 'Екілік және ондық жүйелер арасындағы аударуды және ақпарат бірліктерін пысықтаңыз.', en: 'Practise converting between binary and decimal and the units of information.' },
      },
      logic: {
        name: { ru: 'Логика', kk: 'Логика', en: 'Logic' },
        advice: { ru: 'Повторите таблицы истинности операций И, ИЛИ, НЕ.', kk: 'ЖӘНЕ, НЕМЕСЕ, ЕМЕС амалдарының ақиқат кестелерін қайталаңыз.', en: 'Review the truth tables of AND, OR and NOT.' },
      },
      algorithms: {
        name: { ru: 'Алгоритмы', kk: 'Алгоритмдер', en: 'Algorithms' },
        advice: { ru: 'Разберите линейный и бинарный поиск, сортировки и оценку сложности.', kk: 'Сызықтық және бинарлы іздеуді, сұрыптауларды және күрделілікті бағалауды талдаңыз.', en: 'Work through linear and binary search, sorting and complexity.' },
      },
      programming: {
        name: { ru: 'Программирование (Python)', kk: 'Бағдарламалау (Python)', en: 'Programming (Python)' },
        advice: { ru: 'Решайте короткие задачи на циклы, списки и целочисленное деление в Python.', kk: 'Python тілінде циклдерге, тізімдерге және бүтін санды бөлуге арналған қысқа есептер шығарыңыз.', en: 'Solve short problems with loops, lists and integer division in Python.' },
      },
    },
  },
  chemistry: {
    name: { ru: 'Химия', kk: 'Химия', en: 'Chemistry' },
    aliases: ['химия', 'chemistry'],
    topics: {
      structure: {
        name: { ru: 'Строение атома и периодическая система', kk: 'Атом құрылысы және периодтық жүйе', en: 'Atomic structure and the periodic table' },
        advice: { ru: 'Повторите, как по периодической системе определить число протонов и внешних электронов.', kk: 'Периодтық жүйе бойынша протондар мен сыртқы электрондар санын анықтауды қайталаңыз.', en: 'Review how to read protons and outer electrons from the periodic table.' },
      },
      reactions: {
        name: { ru: 'Химические реакции', kk: 'Химиялық реакциялар', en: 'Chemical reactions' },
        advice: { ru: 'Отработайте расстановку коэффициентов и типы реакций (замещение, обмен, нейтрализация).', kk: 'Коэффициенттерді қоюды және реакция түрлерін (орынбасу, алмасу, бейтараптану) пысықтаңыз.', en: 'Practise balancing equations and the types of reactions (substitution, exchange, neutralisation).' },
      },
      solutions: {
        name: { ru: 'Количество вещества и растворы', kk: 'Зат мөлшері және ерітінділер', en: 'Amount of substance and solutions' },
        advice: { ru: 'Отработайте задачи на молярную массу, количество вещества и массовую долю.', kk: 'Молярлық масса, зат мөлшері және массалық үлес есептерін пысықтаңыз.', en: 'Practise problems on molar mass, amount of substance and mass fraction.' },
      },
      organic: {
        name: { ru: 'Органическая химия', kk: 'Органикалық химия', en: 'Organic chemistry' },
        advice: { ru: 'Повторите гомологические ряды, названия веществ и качественные реакции.', kk: 'Гомологтық қатарларды, заттардың атауларын және сапалық реакцияларды қайталаңыз.', en: 'Review homologous series, naming and the qualitative reactions.' },
      },
    },
  },
  biology: {
    name: { ru: 'Биология', kk: 'Биология', en: 'Biology' },
    aliases: ['биология', 'biology'],
    topics: {
      cell: {
        name: { ru: 'Клетка', kk: 'Жасуша', en: 'The cell' },
        advice: { ru: 'Повторите органоиды клетки и их функции и фазы митоза.', kk: 'Жасуша органоидтары мен олардың қызметтерін және митоз фазаларын қайталаңыз.', en: 'Review the organelles and their functions and the phases of mitosis.' },
      },
      genetics: {
        name: { ru: 'Генетика', kk: 'Генетика', en: 'Genetics' },
        advice: { ru: 'Отработайте задачи на моногибридное скрещивание и принцип комплементарности.', kk: 'Моногибридті будандастыру есептерін және комплементарлық принципін пысықтаңыз.', en: 'Practise monohybrid crosses and the complementarity principle.' },
      },
      human: {
        name: { ru: 'Анатомия человека', kk: 'Адам анатомиясы', en: 'Human anatomy' },
        advice: { ru: 'Повторите системы органов, клетки крови и гормоны.', kk: 'Мүшелер жүйелерін, қан жасушаларын және гормондарды қайталаңыз.', en: 'Review the organ systems, blood cells and hormones.' },
      },
      ecology: {
        name: { ru: 'Экология', kk: 'Экология', en: 'Ecology' },
        advice: { ru: 'Повторите цепи питания, экологические факторы и правило 10%.', kk: 'Қоректік тізбектерді, экологиялық факторларды және 10% ережесін қайталаңыз.', en: 'Review food chains, environmental factors and the 10% rule.' },
      },
    },
  },
  geography: {
    name: { ru: 'География', kk: 'География', en: 'Geography' },
    aliases: ['география', 'geography'],
    topics: {
      maps: {
        name: { ru: 'Картография', kk: 'Картография', en: 'Maps and coordinates' },
        advice: { ru: 'Отработайте масштаб, горизонтали и расчёт времени по долготе.', kk: 'Масштабты, горизонтальдарды және бойлық бойынша уақытты есептеуді пысықтаңыз.', en: 'Practise scale, contour lines and time from longitude.' },
      },
      physical: {
        name: { ru: 'Физическая география', kk: 'Физикалық география', en: 'Physical geography' },
        advice: { ru: 'Повторите океаны и материки, причины смены времён года и типы климата.', kk: 'Мұхиттар мен материктерді, жыл мезгілдерінің ауысу себептерін және климат түрлерін қайталаңыз.', en: 'Review the oceans and continents, why seasons change and the climate types.' },
      },
      kazakhstan: {
        name: { ru: 'География Казахстана', kk: 'Қазақстан географиясы', en: 'Geography of Kazakhstan' },
        advice: { ru: 'Повторите крупные реки, озёра, города и природные зоны Казахстана.', kk: 'Қазақстанның ірі өзендерін, көлдерін, қалаларын және табиғат зоналарын қайталаңыз.', en: 'Review Kazakhstan’s major rivers, lakes, cities and natural zones.' },
      },
      world: {
        name: { ru: 'Население и страны мира', kk: 'Әлем елдері мен халқы', en: 'Countries and population' },
        advice: { ru: 'Повторите крупнейшие страны по площади и населению и показатели демографии.', kk: 'Аумағы мен халқы бойынша ең ірі елдерді және демография көрсеткіштерін қайталаңыз.', en: 'Review the largest countries by area and population and the demographic indicators.' },
      },
    },
  },
  english: {
    name: { ru: 'Английский язык', kk: 'Ағылшын тілі', en: 'English' },
    aliases: ['английский', 'английский язык', 'иностранный язык', 'ағылшын', 'ағылшын тілі', 'шет тілі', 'english', 'english language'],
    topics: {
      grammar: {
        name: { ru: 'Грамматика', kk: 'Грамматика', en: 'Grammar' },
        advice: { ru: 'Повторите согласование подлежащего и сказуемого, условные предложения и пассив.', kk: 'Бастауыш пен баяндауыштың қиысуын, шартты сөйлемдерді және ырықсыз етісті қайталаңыз.', en: 'Review subject–verb agreement, conditionals and the passive voice.' },
      },
      tenses: {
        name: { ru: 'Времена глагола', kk: 'Етістік шақтары', en: 'Verb tenses' },
        advice: { ru: 'Сравните Past Simple, Present Perfect и Future Perfect на примерах из текстов.', kk: 'Past Simple, Present Perfect және Future Perfect шақтарын мәтіндердегі мысалдармен салыстырыңыз.', en: 'Compare Past Simple, Present Perfect and Future Perfect on examples from texts.' },
      },
      vocabulary: {
        name: { ru: 'Лексика', kk: 'Лексика', en: 'Vocabulary' },
        advice: { ru: 'Учите академические слова с синонимами и антонимами, а не списками без контекста.', kk: 'Академиялық сөздерді тізіммен емес, синонимдері мен антонимдерімен бірге үйреніңіз.', en: 'Learn academic words with their synonyms and antonyms, not as lists without context.' },
      },
      reading: {
        name: { ru: 'Понимание текста', kk: 'Мәтінді түсіну', en: 'Reading comprehension' },
        advice: { ru: 'Тренируйте чтение коротких текстов с вопросами на вывод (despite, few, unless).', kk: 'Қорытынды жасауға арналған сұрақтары бар қысқа мәтіндерді оқуды жаттықтырыңыз (despite, few, unless).', en: 'Practise short texts with inference questions (despite, few, unless).' },
      },
    },
  },
};

export const SUBJECT_IDS = Object.keys(SUBJECTS);

/**
 * Subject pairs of the field of study (the UNT profile pairs). Keys are the IntendedMajor values of the profile.
 * Fields whose subjects are not in the bank yet (law, humanities, creative…) are absent.
 */
export const MAJOR_SUBJECTS = {
  cs_ai: ['math', 'informatics'],
  software_eng: ['math', 'informatics'],
  data_science: ['math', 'informatics'],
  robotics: ['math', 'physics'],
  engineering: ['math', 'physics'],
  business_finance: ['math', 'geography'],
  economics: ['math', 'geography'],
  medicine_bio: ['chemistry', 'biology'],
  natural_sciences: ['chemistry', 'biology'],
  linguistics: ['english'],
};

const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[()«»"'.]/g, ' ').replace(/\s+/g, ' ').trim();

/** One free-text subject («Алгебра и начала анализа», «Physics») → a subject id, or null when the bank has none. */
export function subjectIdOf(text) {
  const t = norm(text);
  if (!t) return null;
  for (const [id, s] of Object.entries(SUBJECTS)) {
    if (s.aliases.some((a) => t === norm(a))) return id;
  }
  for (const [id, s] of Object.entries(SUBJECTS)) {
    if (s.aliases.some((a) => norm(a).length >= 4 && t.includes(norm(a)))) return id;
  }
  return null;
}

/**
 * The subjects of the test for a profile: the profile subjects the student chose, else the pair of their field of
 * study. Returns the ids found and the profile subjects the bank does not cover yet (shown honestly to the student).
 * @param {{ profileSubjects?: string[], targetMajors?: string[] }} profile
 */
export function detectSubjects(profile) {
  const chosen = Array.isArray(profile?.profileSubjects) ? profile.profileSubjects : [];
  const ids = [];
  const unknown = [];
  for (const s of chosen) {
    const id = subjectIdOf(s);
    if (id && !ids.includes(id)) ids.push(id);
    else if (!id && String(s).trim()) unknown.push(String(s).trim());
  }
  if (ids.length) return { subjects: ids.slice(0, 3), source: 'profile', unknown };
  for (const major of profile?.targetMajors || []) {
    const pair = MAJOR_SUBJECTS[major];
    if (pair) return { subjects: pair, source: 'major', unknown };
  }
  return { subjects: [], source: 'none', unknown };
}
