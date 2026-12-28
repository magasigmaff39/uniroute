// Official registries, portals and exam centres by country — where to check that a university is accredited,
// that a programme exists and what the rules of the current year are. Links were opened in November 2026.
// `kind` tells how far to trust a source: registries, government portals and exam centres are official;
// aggregators and open datasets help to search, but their facts must be checked on the university's own site.

/** @typedef {'registry' | 'portal' | 'exam' | 'scholarship' | 'aggregator' | 'dataset'} SourceKind */

/** @type {{ id: string; country: string; region: 'kazakhstan' | 'europe' | 'asia' | 'usa_canada' | 'world'; kind: SourceKind; name: string; url: string; what: string }[]} */
export const OFFICIAL_SOURCES = [
  // Казахстан
  { id: 'testcenter', country: 'Казахстан', region: 'kazakhstan', kind: 'exam', name: 'Национальный центр тестирования', url: 'https://testcenter.kz/', what: 'ЕНТ: даты, регистрация, профильные предметы, пороговые баллы года' },
  { id: 'enic_kz', country: 'Казахстан', region: 'kazakhstan', kind: 'registry', name: 'ENIC-Kazakhstan', url: 'https://enic-kazakhstan.edu.kz/', what: 'Аккредитованные вузы и признание документов об образовании, в том числе зарубежных' },
  { id: 'epvo', country: 'Казахстан', region: 'kazakhstan', kind: 'portal', name: 'ЕПВО — Единая платформа высшего образования', url: 'https://epvo.kz/', what: 'Вузы и образовательные программы в данных МНВО РК' },
  { id: 'egov', country: 'Казахстан', region: 'kazakhstan', kind: 'portal', name: 'eGov.kz', url: 'https://egov.kz/', what: 'Государственные услуги онлайн: часть заявлений в сфере образования подаётся здесь — нужен доступ по ЭЦП или SMS' },
  { id: 'bolashak', country: 'Казахстан', region: 'kazakhstan', kind: 'scholarship', name: 'Стипендия «Болашак»', url: 'https://bolashak.gov.kz/', what: 'Государственная стипендия на обучение за рубежом: условия, список вузов, сроки' },
  { id: 'nobd', country: 'Казахстан', region: 'kazakhstan', kind: 'registry', name: 'НОБД — Национальная образовательная база данных', url: 'https://nobd.edu.kz/', what: 'Сведения о школах и организациях образования' },
  { id: 'fincenter', country: 'Казахстан', region: 'kazakhstan', kind: 'portal', name: 'Финансовый центр', url: 'https://fincenter.kz/', what: 'Образовательные гранты и подушевое финансирование частных школ' },
  { id: 'bilemtihan', country: 'Казахстан', region: 'kazakhstan', kind: 'exam', name: 'Bilemtihan — приём в лицеи «Білім-инновация»', url: 'https://bilemtihan.kz/', what: 'Регистрация на вступительный экзамен в лицеи «Білім-инновация» (БИЛ): сроки и правила текущего года' },
  { id: 'nis_admission', country: 'Казахстан', region: 'kazakhstan', kind: 'exam', name: 'Назарбаев Интеллектуальные школы', url: 'https://www.nis.edu.kz/', what: 'Конкурсный отбор в 7 класс и на вакантные места: даты, формат теста, грант «Өркен»' },
  { id: 'daryn', country: 'Казахстан', region: 'kazakhstan', kind: 'portal', name: 'РНПЦ «Дарын»', url: 'https://daryn.kz/', what: 'Республиканские олимпиады и конкурсы научных проектов: положения, графики, результаты' },
  { id: 'uwc_kz', country: 'Казахстан', region: 'kazakhstan', kind: 'scholarship', name: 'UWC Kazakhstan', url: 'https://kz.uwc.org/', what: 'Национальный комитет United World Colleges: отбор и стипендии на два года IB за рубежом' },
  { id: 'mektep_pro', country: 'Казахстан', region: 'kazakhstan', kind: 'aggregator', name: 'Mektep.pro', url: 'https://kz.mektep.pro/', what: 'Каталог частных школ Алматы и Астаны' },
  // США и Канада
  { id: 'college_navigator', country: 'США', region: 'usa_canada', kind: 'registry', name: 'College Navigator (NCES)', url: 'https://nces.ed.gov/collegenavigator/', what: 'Официальная база Минобразования США: аккредитованные вузы, стоимость, доля зачисленных' },
  { id: 'college_scorecard', country: 'США', region: 'usa_canada', kind: 'registry', name: 'College Scorecard', url: 'https://collegescorecard.ed.gov/data/', what: 'Открытые государственные данные: стоимость, выпуск, заработки выпускников' },
  { id: 'educationusa', country: 'США', region: 'usa_canada', kind: 'portal', name: 'EducationUSA', url: 'https://www.educationusa.state.gov/', what: 'Бесплатные консультации Госдепартамента США о поступлении, центры в Алматы и Астане' },
  { id: 'dli', country: 'Канада', region: 'usa_canada', kind: 'registry', name: 'Список DLI (IRCC)', url: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit/prepare/designated-learning-institutions-list.html', what: 'Вузы и колледжи, учёба в которых даёт право на study permit' },
  { id: 'educanada', country: 'Канада', region: 'usa_canada', kind: 'portal', name: 'EduCanada', url: 'https://www.educanada.ca/', what: 'Государственный портал об учёбе в Канаде и её программах' },
  // Азия
  { id: 'studyinkorea', country: 'Южная Корея', region: 'asia', kind: 'portal', name: 'Study in Korea', url: 'https://www.studyinkorea.go.kr/', what: 'Портал Минобразования Кореи: вузы, стипендия GKS, порядок подачи' },
  { id: 'campuschina', country: 'Китай', region: 'asia', kind: 'scholarship', name: 'Campus China (CSC)', url: 'https://www.campuschina.org/', what: 'Государственный портал стипендий КНР и вузов, принимающих иностранцев' },
  { id: 'cucas', country: 'Китай', region: 'asia', kind: 'aggregator', name: 'CUCAS', url: 'https://www.cucas.cn/', what: 'Коммерческий агрегатор программ Китая на английском и китайском' },
  { id: 'studyinjapan', country: 'Япония', region: 'asia', kind: 'portal', name: 'Study in Japan (JASSO)', url: 'https://www.studyinjapan.go.jp/en/', what: 'Государственный портал об учёбе в Японии и стипендиях' },
  { id: 'turkiyeburslari', country: 'Турция', region: 'asia', kind: 'scholarship', name: 'Türkiye Bursları', url: 'https://www.turkiyeburslari.gov.tr/', what: 'Государственная стипендия Турции: обучение, общежитие, выплаты' },
  // Европа
  { id: 'daad', country: 'Германия', region: 'europe', kind: 'portal', name: 'DAAD', url: 'https://www.daad.de/en/', what: 'Немецкая служба академических обменов: программы, стипендии, требования' },
  { id: 'campusfrance', country: 'Франция', region: 'europe', kind: 'portal', name: 'Campus France', url: 'https://www.campusfrance.org/en', what: 'Государственное агентство Франции по учёбе для иностранцев' },
  { id: 'studyinnl', country: 'Нидерланды', region: 'europe', kind: 'portal', name: 'Study in NL (Nuffic)', url: 'https://www.studyinnl.org/', what: 'Официальный портал об учёбе в Нидерландах' },
  { id: 'hungaricum', country: 'Венгрия', region: 'europe', kind: 'scholarship', name: 'Stipendium Hungaricum', url: 'https://stipendiumhungaricum.hu/', what: 'Межправительственная стипендия Венгрии: полное обучение и выплаты' },
  { id: 'ucas', country: 'Великобритания', region: 'europe', kind: 'portal', name: 'UCAS', url: 'https://www.ucas.com/', what: 'Единая система подачи в вузы Великобритании' },
  // Мир
  { id: 'hipo', country: 'Весь мир', region: 'world', kind: 'dataset', name: 'University Domains List', url: 'https://github.com/Hipo/university-domains-list', what: 'Открытый список ~10 000 вузов мира с официальными доменами — помогает отличить сайт вуза от сайта посредника' },
];

/** Kinds whose information is official (the rest only help to search). */
export const OFFICIAL_KINDS = ['registry', 'portal', 'exam', 'scholarship'];
