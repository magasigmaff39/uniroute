// What an applicant wants to become — in the words applicants use. The matching engine works with 14 broad
// «majors» (IntendedMajor); on their own they left out most people: a future pharmacist, psychologist, teacher,
// vet, lawyer or cook did not find themselves among «Computer Science & AI» and «Data Science». Here the choice
// is made by sphere and profession; every profession maps onto the majors, so the engine keeps working.
//
// `unt` is the usual pair of profile subjects of the national test (ЕНТ) for the group of programmes — only where
// the pair is the same across the group; `null` means «depends on the programme». The interface always adds:
// check the current list on testcenter.kz. Admission to colleges does not use the ЕНТ.
import { foldText, searchItems } from '../logic/search.js';

/** @typedef {{ ru: string, kk: string, en: string }} Text */

const t3 = (ru, kk, en) => ({ ru, kk, en });

/** Usual pairs of profile subjects of the ЕНТ. */
export const UNT_PAIRS = {
  mathPhys: t3('Математика + Физика', 'Математика + Физика', 'Mathematics + Physics'),
  mathInf: t3('Математика + Информатика', 'Математика + Информатика', 'Mathematics + Informatics'),
  mathGeo: t3('Математика + География', 'Математика + География', 'Mathematics + Geography'),
  bioChem: t3('Биология + Химия', 'Биология + Химия', 'Biology + Chemistry'),
  chemPhys: t3('Химия + Физика', 'Химия + Физика', 'Chemistry + Physics'),
  bioGeo: t3('Биология + География', 'Биология + География', 'Biology + Geography'),
  histLaw: t3('Всемирная история + Основы права', 'Дүниежүзі тарихы + Құқық негіздері', 'World History + Fundamentals of Law'),
  langHist: t3('Иностранный язык + Всемирная история', 'Шет тілі + Дүниежүзі тарихы', 'Foreign Language + World History'),
  histGeo: t3('Всемирная история + География', 'Дүниежүзі тарихы + География', 'World History + Geography'),
  langLit: t3('Казахский или русский язык + литература', 'Қазақ немесе орыс тілі + әдебиет', 'Kazakh or Russian Language + Literature'),
  geoLang: t3('География + Иностранный язык', 'География + Шет тілі', 'Geography + Foreign Language'),
  creative: t3('Творческие экзамены вместо профильных предметов', 'Бейіндік пәндердің орнына шығармашылық емтихандар', 'Creative exams instead of profile subjects'),
  pedBioGeo: t3('Биология + География и специальный экзамен для педагогов', 'Биология + География және педагогтерге арналған арнайы емтихан', 'Biology + Geography and the special exam for future teachers'),
  pedSubject: t3('Два предмета по специальности и специальный экзамен для педагогов', 'Мамандық бойынша екі пән және педагогтерге арналған арнайы емтихан', 'Two subjects of the speciality and the special exam for future teachers'),
};

/** School subjects behind every pair — what to pull up first (Russian names, as the profile stores them). */
const PAIR_SUBJECTS = {
  mathPhys: ['Математика', 'Физика'],
  mathInf: ['Математика', 'Информатика'],
  mathGeo: ['Математика', 'География'],
  bioChem: ['Биология', 'Химия'],
  chemPhys: ['Химия', 'Физика'],
  bioGeo: ['Биология', 'География'],
  histLaw: ['Всемирная история', 'Основы права'],
  langHist: ['Английский язык', 'Всемирная история'],
  histGeo: ['Всемирная история', 'География'],
  langLit: ['Казахский язык', 'Русский язык', 'Литература'],
  geoLang: ['География', 'Английский язык'],
  creative: [],
  pedBioGeo: ['Биология', 'География'],
  pedSubject: [],
};

/**
 * Spheres: the first thing the applicant chooses. `majors` — what the engine matches by when only the sphere is
 * chosen; `interests`, `skills` and `careers` — suggestions for the profile fields of the same names.
 */
export const SPHERES = [
  {
    id: 'medicine',
    name: t3('Медицина и здоровье', 'Медицина және денсаулық', 'Medicine and health'),
    hint: t3('Врач, стоматолог, фармацевт, медсестра', 'Дәрігер, стоматолог, фармацевт, мейіргер', 'Doctor, dentist, pharmacist, nurse'),
    majors: ['medicine_bio'],
    subjects: ['Биология', 'Химия'],
    interests: ['Медицина', 'Анатомия', 'Первая помощь', 'Генетика', 'Психология', 'Здоровый образ жизни', 'Волонтёрство в больнице', 'Наука'],
    skills: ['Работа в лаборатории', 'Первая помощь', 'Внимательность к деталям', 'Работа с людьми', 'Латинская терминология', 'Английский', 'Стрессоустойчивость'],
    careers: ['Врач-хирург', 'Педиатр', 'Стоматолог', 'Фармацевт', 'Медсестра'],
  },
  {
    id: 'bio_chem',
    name: t3('Биология, химия, экология', 'Биология, химия, экология', 'Biology, chemistry, ecology'),
    hint: t3('Биолог, химик, биотехнолог, эколог, технолог', 'Биолог, химик, биотехнолог, эколог, технолог', 'Biologist, chemist, biotechnologist, ecologist'),
    majors: ['natural_sciences', 'medicine_bio'],
    subjects: ['Биология', 'Химия', 'География'],
    interests: ['Биология', 'Химия', 'Экология', 'Генетика', 'Лабораторные опыты', 'Наука', 'Защита природы', 'Научные проекты'],
    skills: ['Работа в лаборатории', 'Проведение опытов', 'Научный проект', 'Анализ данных', 'Работа с микроскопом', 'Английский', 'Научные тексты'],
    careers: ['Биотехнолог', 'Генетик', 'Химик-аналитик', 'Эколог', 'Технолог пищевого производства'],
  },
  {
    id: 'math_physics',
    name: t3('Математика, физика, науки о Земле', 'Математика, физика, Жер туралы ғылымдар', 'Mathematics, physics, earth sciences'),
    hint: t3('Математик, физик, геолог, географ', 'Математик, физик, геолог, географ', 'Mathematician, physicist, geologist, geographer'),
    majors: ['natural_sciences'],
    subjects: ['Математика', 'Физика', 'География'],
    interests: ['Математика', 'Физика', 'Астрономия', 'Олимпиадные задачи', 'Наука', 'Геология', 'География', 'Научные проекты'],
    skills: ['Решение олимпиадных задач', 'Математическое моделирование', 'Анализ данных', 'Python', 'Научный проект', 'Английский'],
    careers: ['Учёный-физик', 'Математик-аналитик', 'Геолог', 'Астроном', 'Метеоролог'],
  },
  {
    id: 'it',
    name: t3('IT и данные', 'IT және деректер', 'IT and data'),
    hint: t3('Программист, аналитик данных, кибербезопасность', 'Бағдарламашы, деректер талдаушысы, киберқауіпсіздік', 'Developer, data analyst, cybersecurity'),
    majors: ['software_eng', 'cs_ai', 'data_science'],
    subjects: ['Математика', 'Информатика'],
    interests: ['Программирование', 'Искусственный интеллект', 'Разработка игр', 'Кибербезопасность', 'Математика', 'Стартапы', 'Робототехника'],
    skills: ['Python', 'JavaScript', 'C++', 'Алгоритмы', 'Анализ данных', 'Веб-разработка', 'Git', 'Английский'],
    careers: ['Разработчик', 'ML-инженер', 'Аналитик данных', 'Специалист по кибербезопасности', 'Разработчик игр'],
  },
  {
    id: 'engineering',
    name: t3('Инженерия и техника', 'Инженерия және техника', 'Engineering and technology'),
    hint: t3('Инженер, архитектор, строитель, энергетик, робототехника', 'Инженер, сәулетші, құрылысшы, энергетик, робототехника', 'Engineer, architect, builder, power engineer, robotics'),
    majors: ['engineering', 'robotics'],
    subjects: ['Математика', 'Физика'],
    interests: ['Робототехника', 'Техника', 'Конструирование', 'Архитектура', 'Авиация и космос', 'Автомобили', 'Физика', 'Энергетика'],
    skills: ['Черчение', '3D-моделирование', 'Arduino', 'Работа руками', 'Физика', 'Математика', 'AutoCAD', 'Английский'],
    careers: ['Инженер-строитель', 'Архитектор', 'Инженер-робототехник', 'Энергетик', 'Инженер-нефтяник'],
  },
  {
    id: 'economics',
    name: t3('Экономика, бизнес, управление', 'Экономика, бизнес, басқару', 'Economics, business, management'),
    hint: t3('Экономист, финансист, бухгалтер, маркетолог, менеджер', 'Экономист, қаржыгер, бухгалтер, маркетолог, менеджер', 'Economist, finance, accounting, marketing, management'),
    majors: ['economics', 'business_finance'],
    subjects: ['Математика', 'География', 'Английский язык'],
    interests: ['Бизнес', 'Экономика', 'Финансы', 'Предпринимательство', 'Маркетинг', 'Инвестиции', 'Стартапы'],
    skills: ['Excel', 'Финансовая грамотность', 'Публичные выступления', 'Переговоры', 'Работа в команде', 'Анализ данных', 'Английский'],
    careers: ['Финансовый аналитик', 'Предприниматель', 'Маркетолог', 'Бухгалтер', 'Менеджер проектов'],
  },
  {
    id: 'law',
    name: t3('Право и государственная служба', 'Құқық және мемлекеттік қызмет', 'Law and public service'),
    hint: t3('Юрист, адвокат, следователь, таможня', 'Заңгер, адвокат, тергеуші, кеден', 'Lawyer, attorney, investigator, customs'),
    majors: ['international_law'],
    subjects: ['Всемирная история', 'Основы права', 'История Казахстана'],
    interests: ['Право', 'Дебаты', 'История', 'Политика', 'Права человека', 'Обществознание', 'Модель ООН'],
    skills: ['Публичные выступления', 'Дебаты', 'Аргументация', 'Работа с текстами', 'Критическое мышление', 'Английский'],
    careers: ['Адвокат', 'Юрист в компании', 'Судья', 'Прокурор', 'Следователь'],
  },
  {
    id: 'international',
    name: t3('Международные отношения и языки', 'Халықаралық қатынастар және тілдер', 'International relations and languages'),
    hint: t3('Дипломат, переводчик, филолог, востоковед', 'Дипломат, аудармашы, филолог, шығыстанушы', 'Diplomat, translator, philologist, area studies'),
    majors: ['linguistics', 'international_law'],
    subjects: ['Английский язык', 'Всемирная история', 'Литература'],
    interests: ['Иностранные языки', 'Культуры мира', 'Путешествия', 'Литература', 'Политика', 'Модель ООН', 'Дебаты'],
    skills: ['Английский', 'Второй иностранный язык', 'Перевод', 'Публичные выступления', 'Письмо и эссе', 'Межкультурное общение'],
    careers: ['Дипломат', 'Переводчик', 'Специалист по международным отношениям', 'Лингвист', 'Преподаватель языка'],
  },
  {
    id: 'humanities',
    name: t3('Гуманитарные и социальные науки', 'Гуманитарлық және әлеуметтік ғылымдар', 'Humanities and social sciences'),
    hint: t3('Психолог, историк, социолог, политолог, философ', 'Психолог, тарихшы, әлеуметтанушы, саясаттанушы, философ', 'Psychologist, historian, sociologist, political scientist'),
    majors: ['humanities'],
    subjects: ['Всемирная история', 'История Казахстана', 'Литература', 'Биология'],
    interests: ['Психология', 'История', 'Литература', 'Философия', 'Общество и политика', 'Культура', 'Волонтёрство', 'Дебаты'],
    skills: ['Письмо и эссе', 'Исследовательская работа', 'Работа с источниками', 'Умение слушать', 'Публичные выступления', 'Критическое мышление', 'Английский'],
    careers: ['Психолог', 'Историк', 'Социолог', 'Политолог', 'Специалист по социальной работе'],
  },
  {
    id: 'education',
    name: t3('Педагогика и образование', 'Педагогика және білім беру', 'Education and teaching'),
    hint: t3('Учитель, воспитатель, педагог-психолог, логопед', 'Мұғалім, тәрбиеші, педагог-психолог, логопед', 'Teacher, preschool teacher, school psychologist'),
    majors: ['education'],
    subjects: ['Биология', 'География', 'Литература'],
    interests: ['Работа с детьми', 'Преподавание', 'Психология', 'Репетиторство', 'Волонтёрство', 'Вожатство', 'Литература'],
    skills: ['Умение объяснять', 'Работа с детьми', 'Публичные выступления', 'Организация мероприятий', 'Терпение', 'Репетиторство'],
    careers: ['Учитель начальных классов', 'Учитель-предметник', 'Воспитатель', 'Педагог-психолог', 'Логопед'],
  },
  {
    id: 'creative',
    name: t3('Творчество, дизайн, медиа', 'Шығармашылық, дизайн, медиа', 'Arts, design, media'),
    hint: t3('Дизайнер, журналист, режиссёр, музыкант, актёр, художник', 'Дизайнер, журналист, режиссер, музыкант, актер, суретші', 'Designer, journalist, director, musician, actor, artist'),
    majors: ['media_design'],
    subjects: ['Литература', 'Английский язык', 'Изобразительное искусство'],
    interests: ['Дизайн', 'Рисование', 'Фотография', 'Кино и видео', 'Музыка', 'Театр', 'Журналистика', 'Мода', 'Блог'],
    skills: ['Рисунок', 'Figma', 'Adobe Photoshop', 'Видеомонтаж', 'Фотография', 'Письмо и тексты', 'Игра на инструменте', 'Сценическая речь'],
    careers: ['Графический дизайнер', 'Журналист', 'Режиссёр', 'Музыкант', 'Архитектор интерьеров'],
  },
  {
    id: 'agro',
    name: t3('Сельское хозяйство и природа', 'Ауыл шаруашылығы және табиғат', 'Agriculture and nature'),
    hint: t3('Ветеринар, агроном, зоотехник, лесное хозяйство', 'Ветеринар, агроном, зоотехник, орман шаруашылығы', 'Veterinarian, agronomist, animal science, forestry'),
    majors: ['natural_sciences'],
    subjects: ['Биология', 'Химия', 'География'],
    interests: ['Животные', 'Растения', 'Экология', 'Фермерство', 'Биология', 'Защита природы'],
    skills: ['Уход за животными', 'Работа в лаборатории', 'Наблюдательность', 'Работа руками', 'Научный проект'],
    careers: ['Ветеринарный врач', 'Агроном', 'Зоотехник', 'Фермер', 'Специалист лесного хозяйства'],
  },
  {
    id: 'service',
    name: t3('Сервис, туризм, спорт', 'Қызмет көрсету, туризм, спорт', 'Service, tourism, sport'),
    hint: t3('Туризм, отели и рестораны, повар, тренер', 'Туризм, қонақ үй және мейрамхана, аспаз, жаттықтырушы', 'Tourism, hotels and restaurants, chef, coach'),
    majors: ['business_finance'],
    subjects: ['География', 'Английский язык'],
    interests: ['Путешествия', 'Спорт', 'Кулинария', 'Организация мероприятий', 'Иностранные языки', 'Общение с людьми'],
    skills: ['Английский', 'Работа с людьми', 'Организация мероприятий', 'Приготовление блюд', 'Спортивный разряд', 'Работа в команде'],
    careers: ['Менеджер по туризму', 'Управляющий отелем', 'Шеф-повар', 'Тренер', 'Организатор мероприятий'],
  },
  {
    id: 'trades',
    name: t3('Рабочие профессии (колледж)', 'Жұмысшы мамандықтар (колледж)', 'Skilled trades (college)'),
    hint: t3('Автомеханик, сварщик, электрик, строитель, швея', 'Автомеханик, дәнекерлеуші, электрик, құрылысшы, тігінші', 'Auto mechanic, welder, electrician, builder, tailor'),
    majors: ['engineering'],
    subjects: ['Математика', 'Физика'],
    interests: ['Техника', 'Автомобили', 'Работа руками', 'Строительство', 'Электроника', 'Конструирование'],
    skills: ['Работа руками', 'Работа с инструментом', 'Черчение', 'Ремонт техники', 'Аккуратность', 'Работа в команде'],
    careers: ['Автомеханик', 'Сварщик', 'Электрик', 'Мастер отделочных работ', 'Оператор станков с ЧПУ'],
  },
];

const P = (id, sphere, names, majors, unt, extra = {}) => ({ id, sphere, name: t3(...names), majors, unt, ...extra });

/**
 * Professions. `college: true` — also taught in colleges after the 9th or 11th grade; `collegeOnly: true` — a
 * college speciality (no ЕНТ pair). `aliases` — how else people call it (search only, Russian).
 * @type {Array<{ id: string, sphere: string, name: Text, majors: string[], unt: string | null, college?: boolean, collegeOnly?: boolean, aliases?: string[], subjects?: string[] }>}
 */
export const PROFESSIONS = [
  // ------------------------------------------------------------------ Медицина и здоровье
  P('doctor', 'medicine', ['Врач (общая медицина, педиатрия)', 'Дәрігер (жалпы медицина, педиатрия)', 'Doctor (general medicine, paediatrics)'], ['medicine_bio'], 'bioChem', { aliases: ['лечебное дело', 'педиатр', 'хирург', 'терапевт', 'кардиолог', 'доктор', 'медик', 'медицина', 'невролог', 'онколог'] }),
  P('dentist', 'medicine', ['Стоматолог', 'Стоматолог', 'Dentist'], ['medicine_bio'], 'bioChem', { aliases: ['зубной врач', 'стоматология', 'ортодонт'] }),
  P('pharmacist', 'medicine', ['Фармацевт, провизор', 'Фармацевт, провизор', 'Pharmacist'], ['medicine_bio', 'natural_sciences'], 'bioChem', { college: true, aliases: ['фармация', 'аптека', 'аптекарь', 'лекарства'] }),
  P('nurse', 'medicine', ['Медсестра / медбрат, фельдшер, акушерка', 'Мейіргер, фельдшер, акушер', 'Nurse, paramedic, midwife'], ['medicine_bio'], 'bioChem', { college: true, aliases: ['сестринское дело', 'медбрат', 'медицинская сестра', 'скорая помощь', 'акушерское дело', 'лечебное дело'] }),
  P('public_health', 'medicine', ['Общественное здоровье, эпидемиолог', 'Қоғамдық денсаулық сақтау, эпидемиолог', 'Public health, epidemiology'], ['medicine_bio'], 'bioChem', { aliases: ['санитарный врач', 'гигиена', 'медико-профилактическое дело', 'здравоохранение'] }),
  P('med_lab', 'medicine', ['Медицинский лаборант, зубной техник', 'Медициналық зертханашы, тіс технигі', 'Medical lab technician, dental technician'], ['medicine_bio'], null, { collegeOnly: true, aliases: ['лабораторная диагностика', 'стоматология ортопедическая', 'медицинская оптика'] }),
  P('biomedical', 'medicine', ['Биомедицина, медицинская техника', 'Биомедицина, медициналық техника', 'Biomedicine, medical engineering'], ['medicine_bio', 'engineering'], null, { subjects: ['Биология', 'Химия', 'Физика'], aliases: ['биоинженер', 'биомедицинская инженерия', 'медицинские приборы'] }),

  // ------------------------------------------------------------------ Биология, химия, экология
  P('biologist', 'bio_chem', ['Биолог, генетик, микробиолог', 'Биолог, генетик, микробиолог', 'Biologist, geneticist, microbiologist'], ['natural_sciences', 'medicine_bio'], 'bioChem', { aliases: ['биология', 'генетика', 'зоолог', 'ботаник', 'молекулярная биология', 'нейробиолог'] }),
  P('biotech', 'bio_chem', ['Биотехнолог', 'Биотехнолог', 'Biotechnologist'], ['natural_sciences', 'medicine_bio'], 'bioChem', { aliases: ['биотехнология', 'генная инженерия'] }),
  P('chemist', 'bio_chem', ['Химик', 'Химик', 'Chemist'], ['natural_sciences'], 'bioChem', { aliases: ['химия', 'химик-аналитик', 'лаборант химического анализа'] }),
  P('chem_engineer', 'bio_chem', ['Химик-технолог, нефтехимия', 'Химик-технолог, мұнай химиясы', 'Chemical engineer, petrochemistry'], ['engineering', 'natural_sciences'], 'chemPhys', { college: true, aliases: ['химическая технология', 'химическая инженерия', 'технолог'] }),
  P('pharma_tech', 'bio_chem', ['Технолог фармацевтического производства', 'Фармацевтикалық өндіріс технологы', 'Pharmaceutical production technologist'], ['natural_sciences', 'medicine_bio'], 'bioChem', { aliases: ['производство лекарств', 'фармацевтическая технология'] }),
  P('ecologist', 'bio_chem', ['Эколог', 'Эколог', 'Ecologist, environmental scientist'], ['natural_sciences'], 'bioGeo', { college: true, aliases: ['экология', 'охрана окружающей среды', 'окружающая среда'] }),
  P('food_tech', 'bio_chem', ['Технолог пищевых производств', 'Тамақ өндірісінің технологы', 'Food technologist'], ['natural_sciences', 'engineering'], 'bioChem', { college: true, aliases: ['пищевые технологии', 'технология продуктов питания', 'пищевая промышленность'] }),

  // ------------------------------------------------------------------ Математика, физика, науки о Земле
  P('mathematician', 'math_physics', ['Математик, статистик, актуарий', 'Математик, статистик, актуарий', 'Mathematician, statistician, actuary'], ['natural_sciences', 'data_science'], 'mathPhys', { aliases: ['математика', 'статистика', 'прикладная математика'] }),
  P('physicist', 'math_physics', ['Физик, астроном', 'Физик, астроном', 'Physicist, astronomer'], ['natural_sciences'], 'mathPhys', { aliases: ['физика', 'астрономия', 'ядерная физика', 'космос'] }),
  P('geologist', 'math_physics', ['Геолог, геофизик', 'Геолог, геофизик', 'Geologist, geophysicist'], ['natural_sciences', 'engineering'], null, { subjects: ['География', 'Математика', 'Физика'], aliases: ['геология', 'разведка полезных ископаемых'] }),
  P('geographer', 'math_physics', ['Географ, метеоролог, геодезист', 'Географ, метеоролог, геодезист', 'Geographer, meteorologist, surveyor'], ['natural_sciences'], null, { subjects: ['География', 'Математика'], aliases: ['география', 'картограф', 'геодезия', 'метеорология', 'гидролог'] }),

  // ------------------------------------------------------------------ IT и данные
  P('programmer', 'it', ['Программист, разработчик', 'Бағдарламашы, әзірлеуші', 'Software developer'], ['software_eng', 'cs_ai'], 'mathInf', { college: true, aliases: ['программирование', 'разработка', 'веб-разработчик', 'мобильные приложения', 'айти', 'айтишник', 'it', 'фронтенд', 'бэкенд', 'computer science', 'информационные системы', 'вычислительная техника'] }),
  P('ai_ml', 'it', ['Искусственный интеллект, машинное обучение', 'Жасанды интеллект, машиналық оқыту', 'AI and machine learning'], ['cs_ai', 'data_science'], 'mathInf', { aliases: ['ии', 'ai', 'ml', 'нейросети', 'машинное обучение'] }),
  P('data_analyst', 'it', ['Аналитик данных, Data Science', 'Деректер талдаушысы, Data Science', 'Data analyst, data scientist'], ['data_science'], 'mathInf', { aliases: ['аналитика', 'большие данные', 'big data', 'дата сайентист'] }),
  P('cybersecurity', 'it', ['Кибербезопасность', 'Киберқауіпсіздік', 'Cybersecurity'], ['cs_ai', 'software_eng'], 'mathInf', { aliases: ['информационная безопасность', 'защита информации', 'хакер', 'пентест'] }),
  P('sysadmin', 'it', ['Системный администратор, сети', 'Жүйелік әкімші, желілер', 'System and network administrator'], ['software_eng'], 'mathInf', { college: true, aliases: ['сисадмин', 'сетевое администрирование', 'devops', 'техник-программист'] }),
  P('gamedev', 'it', ['Разработчик игр', 'Ойын әзірлеуші', 'Game developer'], ['software_eng', 'media_design'], 'mathInf', { aliases: ['геймдев', 'геймдизайн', 'игры'] }),

  // ------------------------------------------------------------------ Инженерия и техника
  P('robotics', 'engineering', ['Робототехника, автоматизация, мехатроника', 'Робототехника, автоматтандыру, мехатроника', 'Robotics, automation, mechatronics'], ['robotics', 'engineering'], 'mathPhys', { college: true, aliases: ['робототехник', 'автоматика', 'мехатроник', 'автоматизация и управление'] }),
  P('civil', 'engineering', ['Инженер-строитель', 'Инженер-құрылысшы', 'Civil engineer'], ['engineering'], 'mathPhys', { college: true, aliases: ['строительство', 'пгс', 'промышленное и гражданское строительство', 'прораб'] }),
  P('architect', 'engineering', ['Архитектор', 'Сәулетші', 'Architect'], ['engineering', 'media_design'], 'creative', { college: true, aliases: ['архитектура', 'градостроительство', 'дизайн архитектурной среды'] }),
  P('energy', 'engineering', ['Энергетик, электроэнергетика', 'Энергетик, электр энергетикасы', 'Power and electrical engineer'], ['engineering'], 'mathPhys', { college: true, aliases: ['электроэнергетика', 'теплоэнергетика', 'возобновляемая энергетика', 'электроснабжение'] }),
  P('oil_gas', 'engineering', ['Нефтегазовое и горное дело', 'Мұнай-газ және тау-кен ісі', 'Oil, gas and mining engineering'], ['engineering'], 'mathPhys', { college: true, aliases: ['нефтяник', 'нефтегазовое дело', 'горный инженер', 'металлургия', 'бурение'] }),
  P('mechanical', 'engineering', ['Инженер-механик, машиностроение', 'Инженер-механик, машина жасау', 'Mechanical engineer'], ['engineering'], 'mathPhys', { college: true, aliases: ['машиностроение', 'технологические машины', 'конструктор'] }),
  P('transport', 'engineering', ['Транспорт и авиация: пилот, авиатехник, железная дорога', 'Көлік және авиация: ұшқыш, авиатехник, темір жол', 'Transport and aviation: pilot, aircraft technician, railways'], ['engineering'], 'mathPhys', { college: true, aliases: ['пилот', 'лётчик', 'летчик', 'авиация', 'авиатехник', 'железная дорога', 'транспортная техника', 'диспетчер'] }),
  P('electronics', 'engineering', ['Электроника, радиотехника, телекоммуникации', 'Электроника, радиотехника, телекоммуникация', 'Electronics and telecommunications'], ['engineering', 'robotics'], 'mathPhys', { college: true, aliases: ['радиотехника', 'связь', 'телеком', 'микроэлектроника'] }),

  // ------------------------------------------------------------------ Экономика, бизнес, управление
  P('economist', 'economics', ['Экономист', 'Экономист', 'Economist'], ['economics'], 'mathGeo', { aliases: ['экономика', 'мировая экономика'] }),
  P('finance', 'economics', ['Финансист, банковское дело', 'Қаржыгер, банк ісі', 'Finance and banking'], ['business_finance', 'economics'], 'mathGeo', { college: true, aliases: ['финансы', 'банкир', 'инвестиции', 'страховое дело', 'трейдер'] }),
  P('accountant', 'economics', ['Бухгалтер, аудитор', 'Бухгалтер, аудитор', 'Accountant, auditor'], ['business_finance'], 'mathGeo', { college: true, aliases: ['учёт и аудит', 'учет и аудит', 'бухгалтерия', 'налоги'] }),
  P('manager', 'economics', ['Менеджер, предприниматель', 'Менеджер, кәсіпкер', 'Manager, entrepreneur'], ['business_finance'], 'mathGeo', { college: true, aliases: ['менеджмент', 'бизнес', 'предпринимательство', 'управление проектами', 'hr', 'управление персоналом'] }),
  P('marketing', 'economics', ['Маркетолог', 'Маркетолог', 'Marketing specialist'], ['business_finance', 'media_design'], 'mathGeo', { college: true, aliases: ['маркетинг', 'реклама', 'smm', 'продажи'] }),
  P('logistics', 'economics', ['Логист', 'Логист', 'Logistics specialist'], ['business_finance', 'engineering'], 'mathGeo', { college: true, aliases: ['логистика', 'организация перевозок', 'снабжение'] }),
  P('public_admin', 'economics', ['Государственное управление', 'Мемлекеттік басқару', 'Public administration'], ['economics', 'international_law'], 'mathGeo', { aliases: ['госслужба', 'государственная служба', 'гму', 'местное управление'] }),

  // ------------------------------------------------------------------ Право и государственная служба
  P('lawyer', 'law', ['Юрист, адвокат, судья, прокурор', 'Заңгер, адвокат, судья, прокурор', 'Lawyer, attorney, judge, prosecutor'], ['international_law'], 'histLaw', { college: true, aliases: ['юриспруденция', 'право', 'правоведение', 'нотариус', 'юрфак'] }),
  P('intl_law', 'law', ['Международное право', 'Халықаралық құқық', 'International law'], ['international_law'], 'histLaw', { aliases: ['юрист-международник'] }),
  P('law_enforcement', 'law', ['Правоохранительные органы, следователь', 'Құқық қорғау органдары, тергеуші', 'Law enforcement, investigator'], ['international_law'], 'histLaw', { aliases: ['полиция', 'полицейский', 'криминалист', 'правоохранительная деятельность', 'мвд'] }),
  P('customs', 'law', ['Таможенное дело', 'Кеден ісі', 'Customs'], ['international_law', 'economics'], 'histLaw', { aliases: ['таможня', 'таможенник'] }),
  P('emergency', 'law', ['Спасатель, пожарная безопасность', 'Құтқарушы, өрт қауіпсіздігі', 'Rescue and fire safety'], ['engineering'], null, { college: true, subjects: ['Математика', 'Физика'], aliases: ['пожарный', 'чс', 'защита в чрезвычайных ситуациях', 'безопасность жизнедеятельности'] }),

  // ------------------------------------------------------------------ Международные отношения и языки
  P('intl_relations', 'international', ['Международные отношения, дипломат', 'Халықаралық қатынастар, дипломат', 'International relations, diplomacy'], ['international_law', 'humanities'], 'langHist', { aliases: ['дипломатия', 'мо', 'международник', 'посол'] }),
  P('translator', 'international', ['Переводчик', 'Аудармашы', 'Translator, interpreter'], ['linguistics'], 'langHist', { college: true, aliases: ['переводческое дело', 'перевод', 'синхронист'] }),
  P('philologist_foreign', 'international', ['Иностранная филология, лингвист', 'Шетел филологиясы, лингвист', 'Foreign philology, linguistics'], ['linguistics'], 'langHist', { aliases: ['иностранные языки', 'лингвистика', 'английская филология', 'иняз'] }),
  P('orientalist', 'international', ['Востоковедение, регионоведение', 'Шығыстану, аймақтану', 'Oriental and area studies'], ['linguistics', 'humanities'], 'langHist', { aliases: ['китаист', 'кореевед', 'японист', 'тюрколог', 'арабист', 'китайский язык', 'корейский язык'] }),
  P('philologist_native', 'international', ['Казахская или русская филология, литература', 'Қазақ немесе орыс филологиясы, әдебиет', 'Kazakh or Russian philology, literature'], ['linguistics', 'humanities'], 'langLit', { aliases: ['филолог', 'литературовед', 'редактор', 'писатель', 'казахский язык', 'русский язык'] }),

  // ------------------------------------------------------------------ Гуманитарные и социальные науки
  P('psychologist', 'humanities', ['Психолог', 'Психолог', 'Psychologist'], ['humanities'], 'bioGeo', { aliases: ['психология', 'психотерапевт', 'клинический психолог'] }),
  P('historian', 'humanities', ['Историк, археолог', 'Тарихшы, археолог', 'Historian, archaeologist'], ['humanities'], 'histGeo', { aliases: ['история', 'археология', 'музейное дело', 'этнолог'] }),
  P('political', 'humanities', ['Политолог', 'Саясаттанушы', 'Political scientist'], ['humanities', 'international_law'], null, { subjects: ['Всемирная история', 'Основы права', 'Английский язык'], aliases: ['политология', 'политика', 'аналитик'] }),
  P('sociologist', 'humanities', ['Социолог', 'Әлеуметтанушы', 'Sociologist'], ['humanities'], null, { subjects: ['Всемирная история', 'Математика', 'География'], aliases: ['социология', 'исследования общества'] }),
  P('philosopher', 'humanities', ['Философия, культурология, религиоведение', 'Философия, мәдениеттану, дінтану', 'Philosophy, cultural and religious studies'], ['humanities'], null, { subjects: ['Всемирная история', 'Литература', 'Основы права'], aliases: ['философ', 'культуролог', 'религиовед', 'теология', 'исламоведение'] }),
  P('social_work', 'humanities', ['Социальная работа', 'Әлеуметтік жұмыс', 'Social work'], ['humanities', 'education'], null, { college: true, subjects: ['Биология', 'География', 'Всемирная история'], aliases: ['социальный работник', 'соцработник'] }),
  P('librarian', 'humanities', ['Архивное и библиотечное дело', 'Мұрағат және кітапхана ісі', 'Archives and library science'], ['humanities'], null, { college: true, subjects: ['Литература', 'Всемирная история'], aliases: ['библиотекарь', 'архивист', 'делопроизводство', 'документоведение'] }),

  // ------------------------------------------------------------------ Педагогика и образование
  P('teacher_primary', 'education', ['Учитель начальных классов', 'Бастауыш сынып мұғалімі', 'Primary school teacher'], ['education'], 'pedBioGeo', { college: true, aliases: ['начальное образование', 'педагогика и методика начального обучения', 'учительница'] }),
  P('preschool', 'education', ['Воспитатель детского сада', 'Балабақша тәрбиешісі', 'Preschool teacher'], ['education'], 'pedBioGeo', { college: true, aliases: ['дошкольное воспитание', 'дошкольное обучение', 'детский сад', 'воспитатель'] }),
  P('ped_psych', 'education', ['Педагог-психолог', 'Педагог-психолог', 'School psychologist'], ['education', 'humanities'], 'pedBioGeo', { aliases: ['педагогика и психология', 'школьный психолог'] }),
  P('special_ed', 'education', ['Дефектолог, логопед', 'Дефектолог, логопед', 'Special education teacher, speech therapist'], ['education', 'humanities'], null, { subjects: ['Биология', 'География'], aliases: ['специальная педагогика', 'логопедия', 'сурдопедагог', 'коррекционная педагогика'] }),
  P('teacher_math', 'education', ['Учитель математики, физики, информатики', 'Математика, физика, информатика мұғалімі', 'Teacher of mathematics, physics, informatics'], ['education', 'natural_sciences'], 'pedSubject', { subjects: ['Математика', 'Физика', 'Информатика'], aliases: ['математик педагог', 'учитель информатики', 'учитель физики'] }),
  P('teacher_science', 'education', ['Учитель химии, биологии, географии', 'Химия, биология, география мұғалімі', 'Teacher of chemistry, biology, geography'], ['education', 'natural_sciences'], 'pedSubject', { subjects: ['Биология', 'Химия', 'География'], aliases: ['учитель биологии', 'учитель химии', 'учитель географии'] }),
  P('teacher_lang', 'education', ['Учитель языков и литературы', 'Тіл және әдебиет мұғалімі', 'Teacher of languages and literature'], ['education', 'linguistics'], 'pedSubject', { subjects: ['Английский язык', 'Казахский язык', 'Русский язык', 'Литература'], aliases: ['учитель английского', 'учитель казахского языка', 'учитель русского языка', 'преподаватель языка'] }),
  P('teacher_history', 'education', ['Учитель истории и обществознания', 'Тарих және қоғамтану мұғалімі', 'Teacher of history and social studies'], ['education', 'humanities'], 'pedSubject', { subjects: ['Всемирная история', 'История Казахстана', 'География'], aliases: ['учитель истории', 'учитель права'] }),
  P('teacher_pe', 'education', ['Учитель физкультуры, тренер', 'Дене шынықтыру мұғалімі, жаттықтырушы', 'PE teacher, coach'], ['education'], 'creative', { college: true, aliases: ['физическая культура', 'физрук', 'спорт', 'нвп'] }),
  P('teacher_arts', 'education', ['Учитель музыки и изобразительного искусства', 'Музыка және бейнелеу өнері мұғалімі', 'Music and art teacher'], ['education', 'media_design'], 'creative', { college: true, aliases: ['учитель музыки', 'учитель изо', 'художественный труд'] }),

  // ------------------------------------------------------------------ Творчество, дизайн, медиа
  P('designer', 'creative', ['Дизайнер (графика, интерьер, мода)', 'Дизайнер (графика, интерьер, сән)', 'Designer (graphic, interior, fashion)'], ['media_design'], 'creative', { college: true, aliases: ['дизайн', 'графический дизайн', 'ux', 'ui', 'веб-дизайн', 'дизайн интерьера', 'модельер', 'промышленный дизайн'] }),
  P('journalist', 'creative', ['Журналист, PR, медиа', 'Журналист, PR, медиа', 'Journalist, PR, media'], ['media_design', 'humanities'], 'creative', { aliases: ['журналистика', 'блогер', 'связи с общественностью', 'пиар', 'телевидение', 'телеведущий', 'копирайтер'] }),
  P('film', 'creative', ['Кино, анимация, режиссура', 'Кино, анимация, режиссура', 'Film, animation, directing'], ['media_design'], 'creative', { aliases: ['режиссёр', 'режиссер', 'оператор', 'аниматор', 'мультипликация', 'продюсер', 'сценарист', 'монтаж'] }),
  P('musician', 'creative', ['Музыкант, вокалист', 'Музыкант, вокалшы', 'Musician, vocalist'], ['media_design'], 'creative', { college: true, aliases: ['музыка', 'певец', 'пианист', 'композитор', 'дирижёр', 'консерватория', 'инструментальное исполнительство'] }),
  P('actor', 'creative', ['Актёр, театр, хореография', 'Актер, театр, хореография', 'Acting, theatre, choreography'], ['media_design'], 'creative', { college: true, aliases: ['актер', 'актриса', 'театральное искусство', 'танцор', 'хореограф', 'балет'] }),
  P('artist', 'creative', ['Художник, скульптор, декоративное искусство', 'Суретші, мүсінші, сәндік өнер', 'Fine and decorative arts'], ['media_design'], 'creative', { college: true, aliases: ['живопись', 'графика', 'скульптура', 'иллюстратор', 'ювелир'] }),

  // ------------------------------------------------------------------ Сельское хозяйство и природа
  P('veterinarian', 'agro', ['Ветеринар', 'Ветеринар', 'Veterinarian'], ['natural_sciences', 'medicine_bio'], 'bioChem', { college: true, aliases: ['ветеринария', 'ветврач', 'ветеринарный врач'] }),
  P('agronomist', 'agro', ['Агроном, растениеводство', 'Агроном, өсімдік шаруашылығы', 'Agronomist, crop science'], ['natural_sciences'], 'bioChem', { college: true, aliases: ['агрономия', 'защита растений', 'фермер', 'садоводство'] }),
  P('zootech', 'agro', ['Зоотехник, животноводство', 'Зоотехник, мал шаруашылығы', 'Animal science'], ['natural_sciences'], 'bioChem', { college: true, aliases: ['зоотехния', 'животноводство', 'кинолог'] }),
  P('forestry', 'agro', ['Лесное и рыбное хозяйство', 'Орман және балық шаруашылығы', 'Forestry and fisheries'], ['natural_sciences'], null, { college: true, subjects: ['Биология', 'География', 'Химия'], aliases: ['лесник', 'лесное дело', 'рыбоводство', 'охотоведение'] }),
  P('land', 'agro', ['Землеустройство, кадастр, водные ресурсы', 'Жерге орналастыру, кадастр, су ресурстары', 'Land management, cadastre, water resources'], ['natural_sciences', 'engineering'], null, { college: true, subjects: ['Математика', 'География'], aliases: ['землеустроитель', 'кадастр', 'мелиорация', 'гидротехник'] }),

  // ------------------------------------------------------------------ Сервис, туризм, спорт
  P('tourism', 'service', ['Туризм, гид', 'Туризм, гид', 'Tourism, guide'], ['business_finance'], 'geoLang', { college: true, aliases: ['туристический менеджер', 'экскурсовод', 'турагент'] }),
  P('hospitality', 'service', ['Гостиничный и ресторанный бизнес', 'Қонақ үй және мейрамхана бизнесі', 'Hotel and restaurant business'], ['business_finance'], 'geoLang', { college: true, aliases: ['отель', 'ресторатор', 'администратор гостиницы', 'ресторанное дело'] }),
  P('chef', 'service', ['Повар, кондитер', 'Аспаз, кондитер', 'Chef, pastry chef'], ['business_finance'], null, { collegeOnly: true, aliases: ['организация питания', 'пекарь', 'шеф-повар', 'технолог общественного питания', 'бариста'] }),
  P('beauty', 'service', ['Парикмахер, визажист', 'Шаштараз, визажист', 'Hairdresser, beauty specialist'], ['media_design'], null, { collegeOnly: true, aliases: ['парикмахерское искусство', 'стилист', 'косметолог', 'бьюти', 'мастер маникюра'] }),
  P('sport', 'service', ['Спортсмен, тренер, спортивный менеджмент', 'Спортшы, жаттықтырушы, спорт менеджменті', 'Athlete, coach, sports management'], ['education', 'business_finance'], 'creative', { college: true, aliases: ['спорт', 'фитнес', 'фитнес-тренер', 'физическая культура и спорт'] }),

  // ------------------------------------------------------------------ Рабочие профессии (колледж)
  P('auto_mechanic', 'trades', ['Автомеханик, автоэлектрик', 'Автомеханик, автоэлектрик', 'Auto mechanic'], ['engineering'], null, { collegeOnly: true, aliases: ['ремонт автомобилей', 'техническое обслуживание автомобилей', 'автослесарь', 'сто'] }),
  P('welder', 'trades', ['Сварщик, слесарь, станочник (ЧПУ)', 'Дәнекерлеуші, слесарь, станокшы (СБЖ)', 'Welder, fitter, CNC machinist'], ['engineering'], null, { collegeOnly: true, aliases: ['сварочное дело', 'токарь', 'фрезеровщик', 'оператор чпу', 'металлообработка'] }),
  P('electrician', 'trades', ['Электрик, электромонтёр', 'Электрик, электр монтері', 'Electrician'], ['engineering'], null, { collegeOnly: true, aliases: ['электромонтер', 'электромонтажник', 'электрооборудование', 'киповец'] }),
  P('builder', 'trades', ['Строитель, отделочник, сантехник', 'Құрылысшы, әрлеуші, сантехник', 'Builder, finisher, plumber'], ['engineering'], null, { collegeOnly: true, aliases: ['каменщик', 'маляр', 'штукатур', 'плотник', 'столяр', 'монтажник'] }),
  P('machine_operator', 'trades', ['Машинист, оператор техники', 'Машинист, техника операторы', 'Machinery operator, train driver'], ['engineering'], null, { collegeOnly: true, aliases: ['машинист локомотива', 'крановщик', 'тракторист', 'экскаваторщик', 'водитель'] }),
  P('tailor', 'trades', ['Швея, модельер-конструктор', 'Тігінші, модельер-конструктор', 'Tailor, pattern maker'], ['media_design'], null, { collegeOnly: true, aliases: ['швейное производство', 'портной', 'закройщик', 'моделирование одежды'] }),
];

export const SPHERE_BY_ID = new Map(SPHERES.map((s) => [s.id, s]));
export const PROFESSION_BY_ID = new Map(PROFESSIONS.map((p) => [p.id, p]));

/** A text in the language of the interface (Russian when the language is unknown). */
export const pickText = (text, lang) => (text ? text[lang] || text.ru : '');

const professionFields = (p) => {
  const sphere = SPHERE_BY_ID.get(p.sphere);
  return [
    { text: p.name.ru, weight: 3 },
    { text: p.name.kk, weight: 3 },
    { text: p.name.en, weight: 3 },
    ...(p.aliases || []).map((text) => ({ text, weight: 3 })),
    { text: sphere ? `${sphere.name.ru} ${sphere.name.kk} ${sphere.name.en}` : '', weight: 1 },
  ];
};

/** Professions by what the applicant typed («врач», «юрист», «айти», «дизайн»), best first. */
export function searchProfessions(query, options = {}) {
  const pool = options.track === 'college' ? PROFESSIONS.filter((p) => p.college || p.collegeOnly) : options.track === 'university' ? PROFESSIONS.filter((p) => !p.collegeOnly) : PROFESSIONS;
  return searchItems(pool, query, professionFields, { limit: options.limit ?? 12 });
}

/** Professions of a sphere that fit the track (college specialities are hidden from a university applicant and back). */
export function professionsOf(sphereId, track) {
  return PROFESSIONS.filter((p) => p.sphere === sphereId && (track === 'college' ? p.college || p.collegeOnly : track === 'university' ? !p.collegeOnly : true));
}

const known = (ids, map) => (Array.isArray(ids) ? ids.filter((id) => map.has(id)) : []);

/**
 * The broad majors the matching engine works with, from the chosen spheres and professions: a sphere with chosen
 * professions counts by them, a sphere alone — by its own majors. Most specific first, five at most.
 */
export function majorsFor({ spheres, professions } = {}) {
  const profs = known(professions, PROFESSION_BY_ID).map((id) => PROFESSION_BY_ID.get(id));
  const out = [];
  const push = (list) => list.forEach((m) => !out.includes(m) && out.push(m));
  profs.forEach((p) => push(p.majors.slice(0, 1)));
  profs.forEach((p) => push(p.majors));
  for (const id of known(spheres, SPHERE_BY_ID)) {
    if (!profs.some((p) => p.sphere === id)) push(SPHERE_BY_ID.get(id).majors);
  }
  return out.slice(0, 5);
}

/**
 * Usual ЕНТ pairs for the chosen professions: `pairs` — keys of UNT_PAIRS with the professions they belong to,
 * `open` — professions whose pair depends on the programme, `collegeOnly` — college specialities (no ЕНТ).
 */
export function untFor(professions) {
  const pairs = [];
  const open = [];
  const collegeOnly = [];
  for (const id of known(professions, PROFESSION_BY_ID)) {
    const p = PROFESSION_BY_ID.get(id);
    if (p.collegeOnly) collegeOnly.push(p);
    else if (!p.unt) open.push(p);
    else {
      const hit = pairs.find((x) => x.key === p.unt);
      if (hit) hit.professions.push(p);
      else pairs.push({ key: p.unt, professions: [p] });
    }
  }
  return { pairs, open, collegeOnly };
}

/** School subjects worth pulling up for the chosen spheres and professions (Russian names, most relevant first). */
export function subjectsFor({ spheres, professions } = {}) {
  const out = [];
  const push = (list) => (list || []).forEach((s) => !out.includes(s) && out.push(s));
  for (const id of known(professions, PROFESSION_BY_ID)) {
    const p = PROFESSION_BY_ID.get(id);
    push(p.subjects || PAIR_SUBJECTS[p.unt] || []);
  }
  const sphereIds = Array.from(new Set([...known(spheres, SPHERE_BY_ID), ...known(professions, PROFESSION_BY_ID).map((id) => PROFESSION_BY_ID.get(id).sphere)]));
  for (const id of sphereIds) push(SPHERE_BY_ID.get(id).subjects);
  return out;
}

/**
 * School subjects of one profession itself — its exam pair, without the wider list of its sphere: «историк» names
 * history and geography, not the biology the sphere lists for psychologists. Empty for a creative exam and for a
 * college speciality.
 */
export function ownSubjectsOf(professionId) {
  const p = PROFESSION_BY_ID.get(professionId);
  return p ? p.subjects || PAIR_SUBJECTS[p.unt] || [] : [];
}

/** Suggestions for «Интересы», «Навыки» and «Желаемая профессия» from the chosen spheres. */
export function suggestionsFor({ spheres, professions } = {}) {
  const sphereIds = Array.from(new Set([...known(spheres, SPHERE_BY_ID), ...known(professions, PROFESSION_BY_ID).map((id) => PROFESSION_BY_ID.get(id).sphere)]));
  const merge = (key) => {
    const lists = sphereIds.map((id) => SPHERE_BY_ID.get(id)[key]);
    const out = [];
    // Round-robin, so two spheres both get their first suggestions shown.
    for (let i = 0; i < 12; i++) for (const list of lists) if (list[i] && !out.includes(list[i])) out.push(list[i]);
    return out;
  };
  return { interests: merge('interests'), skills: merge('skills'), careers: merge('careers') };
}

/** Spheres that correspond to a set of majors — for profiles filled before professions existed. */
export function spheresOfMajors(majors) {
  const list = Array.isArray(majors) ? majors : [];
  const FIRST = { cs_ai: 'it', software_eng: 'it', data_science: 'it', robotics: 'engineering', engineering: 'engineering', business_finance: 'economics', economics: 'economics', medicine_bio: 'medicine', international_law: 'law', media_design: 'creative', natural_sciences: 'bio_chem', humanities: 'humanities', education: 'education', linguistics: 'international' };
  return Array.from(new Set(list.map((m) => FIRST[m]).filter(Boolean)));
}

/** Throws on a malformed catalogue (unknown sphere, major or pair; a duplicate id; a missing language). */
export function validateProfessions(validMajors) {
  const ids = new Set();
  const hasLangs = (t) => Boolean(t && t.ru && t.kk && t.en);
  for (const s of SPHERES) {
    if (!hasLangs(s.name) || !hasLangs(s.hint)) throw new Error(`sphere ${s.id}: a name or hint misses a language`);
    for (const m of s.majors) if (validMajors && !validMajors.includes(m)) throw new Error(`sphere ${s.id}: unknown major ${m}`);
    if (!PROFESSIONS.some((p) => p.sphere === s.id)) throw new Error(`sphere ${s.id} has no professions`);
  }
  for (const p of PROFESSIONS) {
    if (ids.has(p.id)) throw new Error(`duplicate profession id: ${p.id}`);
    ids.add(p.id);
    if (!SPHERE_BY_ID.has(p.sphere)) throw new Error(`profession ${p.id}: unknown sphere ${p.sphere}`);
    if (!hasLangs(p.name)) throw new Error(`profession ${p.id}: the name misses a language`);
    if (!p.majors.length) throw new Error(`profession ${p.id}: no majors`);
    for (const m of p.majors) if (validMajors && !validMajors.includes(m)) throw new Error(`profession ${p.id}: unknown major ${m}`);
    if (p.unt && !UNT_PAIRS[p.unt]) throw new Error(`profession ${p.id}: unknown ЕНТ pair ${p.unt}`);
    if (p.collegeOnly && p.unt) throw new Error(`profession ${p.id}: a college speciality has no ЕНТ pair`);
  }
  return { spheres: SPHERES.length, professions: PROFESSIONS.length };
}

// ---------------------------------------------------------------------------
// Which institutions really teach the chosen profession. The 14 broad majors are too coarse for that: «Медицина и
// биология» covers a medical university and an agrarian one with a veterinary faculty alike. So the choice is also
// compared with what the institution calls itself and its main programmes («Общая медицина», «Pedagogy», «Дизайн»).

/** Starts of words to look for in an institution's name and programmes; a trailing dot means the whole word. */
const SPHERE_STEMS = {
  medicine: ['general medicine', 'общая медицина', 'медицинск', 'medical', 'dentist', 'стоматолог', 'pharmac', 'фармац', 'nursing', 'сестринск', 'public health', 'здравоохран', 'pediatr', 'педиатр', 'pre-medicine', 'pre-med', 'лечебн'],
  bio_chem: ['biolog', 'биолог', 'biotech', 'биотех', 'chemi', 'хими', 'ecolog', 'эколог', 'biochem', 'life science', 'genetic', 'генетик', 'food tech', 'пищев'],
  math_physics: ['math', 'математ', 'physic', 'физик', 'astronom', 'астроном', 'statistic', 'geolog', 'геолог', 'geograph', 'географ'],
  it: ['comput', 'компьютерн', 'software', 'information', 'информацион', 'информатик', 'программ', 'data', 'данных', 'cyber', 'кибер', 'artificial', 'digital', 'цифров', 'it.', 'ict.'],
  engineering: ['engineer', 'инженер', 'robot', 'робот', 'mechan', 'механ', 'electr', 'электр', 'energy', 'энергет', 'petrol', 'нефт', 'mining', 'горн', 'civil', 'строит', 'architect', 'архитект', 'aerospace', 'авиа', 'transport', 'транспорт', 'metallurg', 'металлург', 'technological', 'institute of technology', 'university of technology', 'science and technology', 'технологический университет', 'технологический институт', 'technical universit', 'технический университет', 'технического университета', 'polytechn', 'политехн'],
  economics: ['econom', 'эконом', 'financ', 'финанс', 'business', 'бизнес', 'management', 'менеджмент', 'marketing', 'маркетинг', 'account', 'учет', 'аудит', 'logistic', 'логист', 'public policy', 'государственная политика', 'государственное управление'],
  law: ['law.', 'laws.', 'право.', 'права.', 'правовед', 'правоохран', 'юрид', 'юриспруд', 'legal', 'таможен', 'customs'],
  international: ['international relation', 'международн', 'diplom', 'дипломат', 'regional stud', 'регионовед', 'oriental', 'востоковед', 'translat', 'перевод', 'foreign language', 'иностранн', 'linguist', 'лингвист'],
  humanities: ['psycholog', 'психолог', 'histor', 'истор', 'philolog', 'филолог', 'philosoph', 'философ', 'sociolog', 'социолог', 'politic', 'политолог', 'humanit', 'гуманит', 'liberal arts', 'social work', 'социальная работа', 'culture', 'культуролог'],
  education: ['educat', 'pedagog', 'педагог', 'teach', 'учител', 'дошкольн', 'начальн', 'дефектолог'],
  creative: ['design', 'дизайн', 'art.', 'arts.', 'искусств', 'music', 'музык', 'консерватор', 'film', 'кино', 'theatr', 'театр', 'актер', 'acting', 'choreograph', 'хореограф', 'painting', 'живопис', 'художествен', 'цирк', 'режисс', 'fashion', 'journal', 'журналист', 'media', 'медиа'],
  agro: ['agr', 'аграр', 'агро', 'veterinar', 'ветеринар', 'forest', 'лесн', 'water resource', 'водные ресурсы', 'зоотех', 'сельск', 'land management', 'землеустр'],
  service: ['touris', 'туриз', 'hospitality', 'гостинич', 'ресторан', 'restaurant', 'culinar', 'повар', 'кулинар', 'hotel', 'парикмахер', 'sport', 'спорт', 'физическ'],
  trades: ['welding', 'свар', 'электромонт', 'автомех', 'automotive', 'станоч', 'machin', 'строит', 'construction', 'mechatron', 'мехатрон', 'монтаж', 'maintenance', 'швейн', 'техническое обслуживание'],
};

/** Professions narrower than their sphere: a vet is not looked for in every agrarian programme, an architect — in every engineering one. */
const PROFESSION_STEMS = {
  dentist: ['dentist', 'стоматолог'],
  pharmacist: ['pharmac', 'фармац'],
  nurse: ['nursing', 'сестринск', 'медицинск', 'medical'],
  biologist: ['biolog', 'биолог', 'biotech', 'биотех', 'genetic', 'life science'],
  biotech: ['biotech', 'биотех', 'biolog', 'биолог'],
  chemist: ['chemi', 'хими'],
  chem_engineer: ['chemical', 'химическ'],
  ecologist: ['ecolog', 'эколог', 'environment', 'окружающей сред'],
  food_tech: ['food', 'пищев', 'хлебопек', 'молочн', 'мясн'],
  pharma_tech: ['pharmac', 'фармац', 'biotech', 'биотех', 'chemi', 'хими'],
  biomedical: ['biomed', 'биомед', 'bioengineer', 'биоинженер', 'медицинская техника', 'medicine', 'pre-med', 'общая медицина', 'medical universit', 'medical school', 'медицинский университет', 'life science'],
  mathematician: ['math', 'математ', 'statistic'],
  physicist: ['physic', 'физик'],
  geologist: ['geolog', 'геолог', 'mining', 'горн'],
  geographer: ['geograph', 'географ'],
  civil: ['civil', 'строит', 'construction'],
  architect: ['architect', 'архитект', 'градостроит'],
  energy: ['energy', 'энергет', 'electr', 'электр', 'power'],
  oil_gas: ['petrol', 'нефт', 'oil'],
  transport: ['transport', 'транспорт', 'aviation', 'авиа', 'logistic', 'railway'],
  robotics: ['robot', 'робот', 'mechatron', 'мехатрон', 'automation', 'автоматизац'],
  mechanical: ['mechan', 'механ', 'mechatron', 'мехатрон', 'машиностроен', 'engineer', 'инженер', 'polytechn', 'политехн', 'technical universit', 'технический университет', 'технического университета', 'technological', 'institute of technology', 'university of technology', 'science and technology', 'технологический университет', 'технологический институт'],
  electronics: ['electron', 'электрон', 'радиотех', 'radio', 'telecom', 'телекоммуник', 'electrical', 'электротех', 'приборостро', 'automation', 'автоматик', 'автоматизац', 'engineer', 'инженер', 'polytechn', 'политехн', 'technical universit', 'технический университет', 'технического университета', 'technological', 'institute of technology', 'university of technology', 'science and technology', 'технологический университет', 'технологический институт'],
  accountant: ['account', 'учет', 'аудит', 'financ', 'финанс'],
  marketing: ['marketing', 'маркетинг'],
  logistics: ['logistic', 'логист'],
  public_admin: ['public administration', 'public policy', 'public affairs', 'policy', 'государственная политика', 'государственное управление', 'государственное и местное управление', 'государственная служба', 'государственного управления'],
  emergency: ['emergency', 'чрезвычайн', 'пожарн', 'спасат', 'fire safety', 'гражданская оборона', 'безопасность жизнедеятельности'],
  intl_relations: ['international relation', 'международные отношения', 'diplom', 'regional stud', 'регионовед'],
  translator: ['translat', 'перевод', 'foreign language', 'иностранн', 'linguist', 'лингвист'],
  orientalist: ['oriental', 'востоковед', 'chinese', 'korean', 'japanese', 'китайск'],
  psychologist: ['psycholog', 'психолог'],
  historian: ['histor', 'истор', 'archaeolog', 'археолог'],
  political: ['politic', 'политолог', 'public policy', 'государственная политика'],
  sociologist: ['sociolog', 'социолог'],
  social_work: ['social work', 'социальная работа', 'социальной работ'],
  librarian: ['library', 'библиотеч', 'archiv', 'архив', 'документационн'],
  philosopher: ['philosoph', 'философ'],
  designer: ['design', 'дизайн'],
  journalist: ['journal', 'журналист', 'media', 'медиа', 'mass communication', 'communication stud', 'communication and', 'communications and media'],
  film: ['film', 'кино', 'режисс', 'media', 'медиа'],
  musician: ['music', 'музык', 'консерватор', 'инструментальн', 'вокальн', 'пение', 'дирижир'],
  actor: ['acting', 'актер', 'theatr', 'театр', 'цирк', 'хореограф', 'choreograph'],
  artist: ['painting', 'живопис', 'art.', 'arts.', 'fine art', 'изобразительн', 'художествен', 'декоративно', 'академия искусств', 'колледж искусств', 'университет искусств'],
  veterinarian: ['veterinar', 'ветеринар'],
  agronomist: ['agronom', 'агроном', 'agr', 'аграр'],
  forestry: ['forest', 'лесн'],
  tourism: ['touris', 'туриз'],
  hospitality: ['hospitality', 'гостинич', 'ресторан', 'restaurant', 'hotel'],
  chef: ['culinar', 'повар', 'кулинар', 'ресторан', 'питани'],
  sport: ['sport', 'спорт', 'физическ'],
  beauty: ['парикмахер', 'косметолог', 'стилист', 'beauty', 'cosmetolog'],
  // The trades are taught by colleges, speciality by speciality: a welder is not looked for in every construction college.
  auto_mechanic: ['автомех', 'automotive', 'автомобил', 'автотранспорт'],
  welder: ['welding', 'свар'],
  electrician: ['электромонт', 'электрооборуд', 'электроснабж', 'electric'],
  builder: ['строит', 'construction', 'отделоч'],
  machine_operator: ['станоч', 'machin', 'токар', 'машиностроен'],
  tailor: ['швейн', 'портн', 'моделирование одежды', 'дизайн одежды', 'fashion'],
};

const foldStems = (list) => list.map((stem) => (stem.endsWith('.') ? ` ${foldText(stem.slice(0, -1))} ` : ` ${foldText(stem)}`));
const STEMS_OF_SPHERE = Object.fromEntries(Object.entries(SPHERE_STEMS).map(([id, list]) => [id, foldStems(list)]));
const STEMS_OF_PROFESSION = Object.fromEntries(Object.entries(PROFESSION_STEMS).map(([id, list]) => [id, foldStems(list)]));

const TEXT_CACHE = new WeakMap();
function institutionText(uni) {
  let text = TEXT_CACHE.get(uni);
  if (text === undefined) {
    text = ` ${foldText([uni.name, uni.ruName, uni.nativeName, ...(uni.flagshipPrograms || [])].filter(Boolean).join(' · '))} `;
    TEXT_CACHE.set(uni, text);
  }
  return text;
}

/**
 * How well an institution covers the chosen direction: 2 — its name or main programmes name the profession (or
 * the sphere, when no profession is chosen in it); 1 — only the broad major matches; 0 — nothing does. A school
 * teaches every subject, so it always answers 2; with nothing chosen every institution answers 1; with only the
 * broad majors chosen (profiles made before the professions catalogue) a matching major answers 2. A record with
 * `narrowProfile` lists the specialities the college itself names (a medical, arts, service college): it is
 * matched by them and never by the broad major alone.
 */
export function directionLevel({ spheres, professions, majors } = {}, uni) {
  if (!uni || uni.category === 'school') return 2;
  const profs = known(professions, PROFESSION_BY_ID).map((id) => PROFESSION_BY_ID.get(id));
  const sphereIds = known(spheres, SPHERE_BY_ID);
  const wanted = majors || [];
  const broad = (uni.supportedMajors || []).some((m) => wanted.includes(m));
  // Older profiles hold only the broad majors: for them the broad match is the whole answer.
  if (!profs.length && !sphereIds.length) return wanted.length ? (broad ? 2 : 0) : 1;
  // Institutions known only by name (the world list, hand-added ones) carry no programmes: the name decides.
  const text = institutionText(uni);
  const stems = [];
  for (const p of profs) stems.push(...(STEMS_OF_PROFESSION[p.id] || STEMS_OF_SPHERE[p.sphere] || []));
  for (const id of sphereIds) if (!profs.some((p) => p.sphere === id)) stems.push(...(STEMS_OF_SPHERE[id] || []));
  if (stems.some((stem) => text.includes(stem))) return 2;
  return broad && !uni.narrowProfile ? 1 : 0;
}
