export type EducationGrade = 'grade_7' | 'grade_8' | 'grade_9' | 'grade_10' | 'grade_11' | 'grade_12' | 'college' | 'gap_year';

export type InstitutionCategory = 'university' | 'college' | 'school';

export type IntendedMajor =
  | 'cs_ai'
  | 'software_eng'
  | 'data_science'
  | 'robotics'
  | 'business_finance'
  | 'economics'
  | 'medicine_bio'
  | 'international_law'
  | 'media_design'
  | 'engineering'
  | 'natural_sciences'
  | 'humanities'
  | 'education'
  | 'linguistics';

export type TargetRegion = 'kazakhstan' | 'europe' | 'asia' | 'usa_canada';

export type BudgetTier = 'grant_only' | 'up_to_5k' | 'up_to_15k' | 'above_25k';

export type AdvisorTone = 'supportive' | 'strategic' | 'academic';

export type AppLanguage = 'kk' | 'en' | 'ru';

/**
 * How much the platform knows about the applicant: nothing yet, the 7-answer express test
 * (band estimates → preliminary AI verdict) or the detailed questionnaire (exact scores → precise verdict).
 */
export type AssessmentLevel = 'quick' | 'detailed';

export type TargetTrack = 'all' | 'university' | 'college' | 'school';

/**
 * What the applicant is preparing for. The cabinet rebuilds its menu, main filters, required tests and the
 * key document around it, and the same account follows the person from a summer language school in 9th
 * grade to the bachelor's and later the master's.
 */
export type StudyGoal = 'language' | 'school' | 'college' | 'bachelor' | 'master' | 'phd' | 'mba' | 'short';

/** Who uses the account: the applicant or a parent who follows the child's admission. */
export type UserRole = 'student' | 'parent';

export interface EducationalNewsItem {
  id: string;
  title: string;
  category: InstitutionCategory | 'all' | 'graduate' | 'language';
  region?: TargetRegion;
  majors?: IntendedMajor[];
  /** Headline from the live feed (Google News) rather than the curated base */
  live?: boolean;
  institutionId?: string;
  institutionName: string;
  date: string;
  summary: string;
  content: string;
  tags: string[];
  originalUrl: string;
  targetGrades?: string[];
  targetTrack?: TargetTrack;
  badge?: string;
  sourceTitle?: string;
}

export interface ApplicantProfile {
  /** Full name as used everywhere (kept in sync with first / last name). */
  name: string;
  firstName?: string;
  lastName?: string;
  birthDate?: string; // YYYY-MM-DD
  country?: string;
  city?: string;
  grade: EducationGrade;
  age: number;
  schoolType: 'nis' | 'bil' | 'rfms' | 'gymnasium' | 'standard' | 'international' | 'private' | 'college' | 'university';
  schoolName?: string;
  gpa: number; // Scale 1.0 - 4.0 or 2.0 - 5.0
  gpaScale: '4.0' | '5.0';
  profileSubjects: string[];

  // Standardized tests
  hasIelts: boolean;
  ieltsScore?: number;
  hasSat: boolean;
  satScore?: number;
  hasUnt: boolean;
  untScore?: number;
  /** TOEFL, ACT, Duolingo, AP… — anything besides IELTS / SAT / UNT */
  otherExams?: OtherExam[];
  englishLevel?: EnglishLevel;

  // Extracurriculars & awards (itemised entries live in the portfolio)
  olympiadLevel: 'none' | 'school' | 'city' | 'republican' | 'international';
  olympiadDetails?: string;
  leadershipActivities: string[];
  extracurriculars: string[];
  interests?: string[];
  skills?: string[];

  // Goals & Constraints
  targetUniversityIds: string[];
  /** Universities of the open world list the applicant added (their ids start with `w_` and sit in targetUniversityIds). */
  customUniversities?: WorldUniversity[];
  /** Programme and intake chosen for a university on the applicant's list */
  universityPlans?: Record<string, { program?: string; year?: string }>;
  targetTrack?: TargetTrack;
  /**
   * The broad majors the matching engine works with. Since the professions catalogue (shared/data/professions.js)
   * they are derived from targetSpheres and targetProfessions; profiles filled earlier keep their own list.
   */
  targetMajors: IntendedMajor[];
  /** Chosen spheres («Медицина и здоровье», «Право»…) — ids of SPHERES */
  targetSpheres?: string[];
  /** Chosen professions («Фармацевт», «Психолог»…) — ids of PROFESSIONS */
  targetProfessions?: string[];
  targetRegions: TargetRegion[];
  budgetTier: BudgetTier;
  /** Year of entry, e.g. '2027' (see utils/years for the choice offered) */
  targetYear: string;
  advisorTone: AdvisorTone;

  // Personal context for the AI advisor
  careerGoal?: string;          // desired profession
  careerPlans?: string;         // longer-term plans in the applicant's words
  allergies?: string;
  healthNotes?: string;
  dietaryNeeds?: string;
  climatePreference?: 'any' | 'warm' | 'cold' | 'mild';
  cityPreference?: 'any' | 'megacity' | 'mid_city' | 'campus_town';
  personalNotes?: string;
  languagesSpoken?: string[];

  /** Chosen on the first visit of the cabinet; undefined until then (the cabinet then offers the choice). */
  studyGoal?: StudyGoal;
  userRole?: UserRole;
  /** Full-time work experience in years — graduate scholarships (Chevening, DAAD EPOS, MBA) ask for it. */
  workExperienceYears?: number;
  /** Graduate applicants: the bachelor's degree and field they hold or are finishing. */
  bachelorDegree?: string;

  /** Set by the start test / detailed test; undefined until the applicant answers anything. */
  assessmentLevel?: AssessmentLevel;
  assessmentUpdatedAt?: string;
  quickTestAt?: string;
  detailedTestAt?: string;
  /** Where each fact came from — lets every later screen skip what the applicant already said. */
  fieldSources?: Partial<Record<ProfileFact, FactSource>>;
}

export type EnglishLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface OtherExam {
  id: string;
  name: string;
  score: string;
  date?: string;
}

/** One thing the applicant can tell the system about themselves (may span several profile fields). */
export type ProfileFact =
  | 'name'
  | 'birthDate'
  | 'age'
  | 'location'
  | 'grade'
  | 'targetTrack'
  | 'schoolType'
  | 'schoolName'
  | 'gpa'
  | 'profileSubjects'
  | 'english'
  | 'exams'
  | 'otherExams'
  | 'olympiadLevel'
  | 'olympiadDetails'
  | 'achievements'
  | 'projects'
  | 'experience'
  | 'leadership'
  | 'extracurriculars'
  | 'interests'
  | 'skills'
  | 'majors'
  | 'regions'
  | 'budget'
  | 'targetUniversities'
  | 'targetYear'
  | 'careerGoal'
  | 'careerPlans'
  | 'languages'
  | 'documents'
  | 'preferences';

/** Top-level sections of the signed-in cabinet (the left navigation). */
export type AppSection =
  | 'home'
  | 'route'
  | 'profile'
  | 'universities'
  | 'analysis'
  | 'deadlines'
  | 'tasks'
  | 'olympiads'
  | 'portfolio'
  | 'grants'
  | 'documents'
  | 'news'
  | 'settings'
  | 'languages'
  | 'programs'
  | 'graduate'
  | 'family'
  /** Admin panel: in the menu only for role 'admin'; the server checks the role on every call */
  | 'admin';

/** Blocks of the single profile. */
export type ProfileBlockId =
  | 'personal'
  | 'education'
  | 'admission'
  | 'skills'
  | 'exams'
  | 'achievements'
  | 'projects'
  | 'experience'
  | 'goals'
  | 'documents'
  | 'extra';

/** Where a link inside the cabinet leads. */
export interface NavTarget {
  section: AppSection;
  /** Profile block to scroll to / open for editing */
  block?: ProfileBlockId;
  /** A flow shown inside «Мой профиль»: the applicant test, its result, or «fill the gaps» */
  flow?: 'test' | 'result' | 'fill';
  /** Inner tab of «Университеты» (list / pick / compare) or «Анализ поступления» */
  sub?: string;
}
/** `quick` answers are ranges; `auto` means the system picked the value, not the applicant. */
export type FactSource = 'registration' | 'quick' | 'detailed' | 'profile' | 'portfolio' | 'auto';

export interface ReadinessScore {
  overall: number; // 0 - 100
  academic: number;
  language: number;
  portfolio: number;
  financialFeasibility: number;
}

export interface DiagnosticResult {
  readiness: ReadinessScore;
  strengths: { title: string; desc: string; icon: string }[];
  bottlenecks: { title: string; desc: string; severity: 'high' | 'medium' | 'info'; action: string }[];
  strategicAdvice: string;
  recommendedCategoryFocus: string;
}

export type FitTier = 'Dream' | 'Target' | 'Safety';

/** Official and social links of a university. Only verified public handles are stored. */
export interface UniversityLinks {
  website: string;
  admissions: string;
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  telegram?: string;
  linkedin?: string;
  facebook?: string;
  x?: string;
}

/** Campus, neighbourhood and infrastructure facts. */
export interface CampusInfo {
  neighborhoodSafety: number;      // 1 (dangerous) – 10 (very safe); estimate based on public crime indices
  neighborhoodNotes: string;       // where the campus is, how the district feels, transport
  equipment: string[];             // labs, makerspaces, supercomputers, studios
  dormitories: string;             // availability, price, guarantee for freshmen
  internalProjects: string[];      // research centres, incubators, flagship student projects
  studentClubs: string[];
}

/** What the admissions office rewards and what it penalises. */
export interface AdmissionsInsight {
  testPolicy: 'required' | 'optional' | 'blind' | 'unt' | 'internal_exam' | 'mixed';
  interview: boolean;
  likes: string[];
  dislikes: string[];
  commonPitfalls: string[];        // typical inconveniences / mistakes for applicants
  essayPrompts?: string[];
}

export interface UniversityStats {
  totalStudents?: number;
  internationalShare?: string;
  avgSat?: string;                 // e.g. '1500–1570'
  avgIelts?: number;
  studentFacultyRatio?: string;
  graduateEmployment?: string;
  medianStartingSalaryUSD?: number;
}

/** Environment facts relevant for allergies, diet and comfort. */
export interface UniversityEnvironment {
  climate: string;
  allergyNotes: string;            // pollen season, dust, humidity
  airQuality: string;
  foodOptions: string[];           // halal, vegetarian, kosher, gluten-free
  languagesOfInstruction: string[];
  cityPopulation?: string;
}

export interface University {
  id: string;
  name: string;
  nativeName: string;
  shortName: string;
  /** Full name in Russian (shared/data/universities/names.js) — what the Russian interface shows */
  ruName?: string;
  /** Everyday short name in Russian («КазНУ им. аль-Фараби», «НИШ») */
  ruShort?: string;
  /** Other abbreviations, former names and spellings — for the search only */
  aliases?: string[];
  /** Added by the applicant by hand (not from the base and not from the world list) */
  manual?: boolean;
  city: string;
  country: string;
  flag: string;
  region: TargetRegion;
  category?: InstitutionCategory;
  gradeLevel?: string;
  type?: 'public' | 'private' | 'autonomous' | 'national';
  founded?: number;
  worldRank?: string;
  nationalRank?: string;
  description: string;
  logo: string;
  coverImage: string;

  // Programs
  flagshipPrograms: string[];
  supportedMajors: IntendedMajor[];

  // Financials
  tuitionUSDPerYear: number;
  livingCostUSDPerYear: number;
  hasFullGrantOrScholarship: boolean;
  scholarshipName: string;
  scholarshipDescription: string;
  financialAidType: 'state_grant' | 'merit' | 'need_blind' | 'need_based' | 'bilateral';

  // Criteria & Admissions
  minGpa: number;
  minIelts: number;
  minSat?: number;
  minUnt?: number;
  acceptanceRate: string;
  admissionRequirements: string[];
  requiredDocuments?: string[];

  // Deadlines
  earlyDeadline?: string;
  regularDeadline: string;
  officialPortalUrl: string;

  // Extended knowledge base (optional so legacy entries keep compiling)
  links?: UniversityLinks;
  campus?: CampusInfo;
  admissions?: AdmissionsInsight;
  stats?: UniversityStats;
  environment?: UniversityEnvironment;

  // Matching specifics
  fitTier: FitTier;
  matchScore: number; // 0 - 100
  whyItFits: string;
  advantages: string[];
  cautions: string[];
  isDemoVerified: boolean;
  /** The record lists the specialities the college itself names: it is matched by them, never by the broad major alone. */
  narrowProfile?: boolean;

  /**
   * How deep the record is: `full` — the whole knowledge base (campus, environment, insights); `basic` — official
   * links and estimates the chance model needs, details to be checked on the official admissions page; `world` —
   * a university from the open world list: only the name, the country and the official site are known, so no
   * chance, grant or cost is estimated for it.
   */
  dataLevel?: 'full' | 'basic' | 'world';
  /** Month the official links and key facts were last checked (YYYY-MM). */
  verifiedAt?: string;
}

/** A university from the open world list (Hipo «university-domains-list»): name, country and official domain. */
export interface WorldUniversity {
  /** `w_` + the main domain (see shared/logic/world.js) */
  id: string;
  name: string;
  /** Country name as the world list writes it (English) */
  country: string;
  /** ISO 3166-1 alpha-2 */
  countryCode: string;
  city?: string;
  domains: string[];
  /** Official website */
  web: string;
  /** Id of the same university in the UniRoute knowledge base, when the official domains match */
  inBase?: string | null;
  /** What it is — set when the applicant added the institution by hand (the world list holds universities only) */
  category?: 'university' | 'college' | 'school';
  /** Added by hand: UniRoute knows only what the applicant typed */
  manual?: boolean;
}

export interface RoadmapSubtask {
  id: string;
  title: string;
  isCompleted: boolean;
  deadline?: string;
}

export interface RoadmapStep {
  id: string;
  title: string;
  category: 'exams' | 'documents' | 'essay' | 'deadlines' | 'extracurricular';
  timeFrame: 'immediate' | '1-2_months' | '3-6_months' | 'final';
  targetDate: string;
  description: string;
  isKeyMilestone: boolean;
  subtasks: RoadmapSubtask[];
  actionLink?: string;
  guidanceTip: string;
  templateAvailable?: boolean;
}

export interface PresetPersona {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  profile: ApplicantProfile;
}

// ---------------------------------------------------------------------------
// Backend-driven entities (tasks, documents, AI, chance estimation)
// ---------------------------------------------------------------------------

export type TaskCategory = 'sat' | 'ielts' | 'unt' | 'documents' | 'essay' | 'application' | 'olympiad' | 'portfolio' | 'other';
export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface UserTask {
  id: string;
  userId: string;
  title: string;
  description?: string;
  category: TaskCategory;
  status: TaskStatus;
  dueDate: string | null;        // ISO date (YYYY-MM-DD)
  completedAt: string | null;    // ISO datetime
  createdAt: string;
  updatedAt?: string;
  source?: string;
  /** Optional links: the university, planner deadline and olympiad the task belongs to */
  universityId?: string | null;
  deadlineKey?: string | null;
  olympiadId?: string | null;
  /** Derived on the server: done_on_time | done_late | overdue | upcoming | no_deadline */
  timeliness: 'done_on_time' | 'done_late' | 'overdue' | 'upcoming' | 'no_deadline';
}

// ---------------------------------------------------------------------------
// Admission planner: deadlines, favourite olympiads, the motivation-letter draft
// ---------------------------------------------------------------------------

export type DeadlineKind = 'application' | 'documents' | 'scholarship' | 'exam' | 'olympiad' | 'other';
/** official = the university's own date; recommended = computed from it; approximate = catalogue month; custom = the applicant's */
export type DeadlineSource = 'official' | 'recommended' | 'approximate' | 'custom';
export type DeadlineStatus = 'done' | 'passed' | 'urgent' | 'soon' | 'upcoming' | 'no_date';

export interface CustomDeadline {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  kind: DeadlineKind;
  universityId: string | null;
  note?: string;
}

export interface EssayProject {
  title: string;
  problem: string;
  role: string;
  methods: string;
  result: string;
  skills: string;
  link: string;
}

export interface EssayDraft {
  hook: string;
  projects: EssayProject[];
  university: { universityId: string; program: string; whyUniversity: string; whyProgram: string; features: string; opportunities: string; experienceLink: string };
  future: { academic: string; professional: string; direction: string; problems: string; howHelps: string };
  updatedAt?: string;
}

/** Graduate outreach: where a letter to a potential supervisor stands. */
export type OutreachStatus = 'draft' | 'sent' | 'read' | 'interview' | 'agreed' | 'declined';

export interface OutreachContact {
  id: string;
  name: string;
  university: string;
  lab?: string;
  email?: string;
  topic?: string;
  status: OutreachStatus;
  /** YYYY-MM-DD */
  sentAt?: string | null;
  followUpAt?: string | null;
  note?: string;
  updatedAt: string;
}

/** What the reader told the news feed: saved and hidden items and how much each tag interests them. */
export interface NewsPrefs {
  saved: string[];
  hidden: string[];
  tagWeights: Record<string, number>;
}

/** One line of an exchange semester's Learning Agreement: a home course and the host course that replaces it. */
export interface LearningAgreementRow {
  id: string;
  homeCourse: string;
  homeCredits: number;
  hostCourse: string;
  hostEcts: number;
}

/** Texts the writing studio drafts and reviews. */
export type WritingKind = 'cold_email' | 'sop' | 'research_proposal' | 'academic_cv' | 'recommendation' | 'sponsor_letter' | 'brag_sheet';

export interface LanguagePlan {
  language: string;
  /** CEFR level from the placement test or the applicant's own estimate */
  level: string;
  /** exam id and the score to reach, e.g. ielts / 6.5 */
  exam?: string;
  target?: number;
  hoursPerWeek?: number;
  testedAt?: string;
  testScore?: number;
}

// ---------------------------------------------------------------------------
// «Мой путь»: decisions of the route, applications, answers of the admissions offices
// ---------------------------------------------------------------------------

/** Decisions of the route. Where, funding and major mirror profile fields, so the whole cabinet follows them. */
export type RouteDecisionId = 'step' | 'where' | 'funding' | 'major' | 'primary';

/** The next level of education the applicant chose; the options depend on where they are now. */
export type RouteStep =
  | 'specialized_school'
  | 'stay_school'
  | 'college'
  | 'university'
  | 'university_short'
  | 'foundation'
  | 'work_then_study'
  | 'master'
  | 'phd'
  | 'mba';

/** Where an application stands — from the first idea to enrolment. */
export type ApplicationStatus = 'planning' | 'preparing' | 'submitted' | 'verified' | 'exam' | 'waiting' | 'accepted' | 'waitlist' | 'rejected' | 'enrolled';

/** How the documents reach the university. `unknown` until the applicant checked it. */
export type SubmissionChannel = 'online' | 'in_person' | 'email' | 'post' | 'unknown';

export interface ApplicationRecord {
  status: ApplicationStatus;
  channel: SubmissionChannel;
  /** The next date that matters for this application: exam, interview, results (YYYY-MM-DD) */
  nextDate?: string | null;
  nextLabel?: string;
  note?: string;
  updatedAt: string;
}

export type AnswerSource = 'phone' | 'visit' | 'website' | 'instagram' | 'email' | 'chat' | 'other';

/** One answer to a question the applicant asked an admissions office (or read on an official page). */
export interface AdmissionAnswer {
  id: string;
  /** null — a general question (the grant competition, the national test) */
  universityId: string | null;
  /** Question id from the checklist (see CLARIFY_TOPICS) or the applicant's own question */
  topic: string;
  answer: string;
  source: AnswerSource;
  /** Who answered: a name or a role ("assistant at the admissions office") */
  who?: string;
  /** YYYY-MM-DD */
  date: string;
  /** Confirmed in writing: an email, an official page, the admission rules */
  written: boolean;
  createdAt: string;
}

/** One change of a decision: kept so the applicant sees how the route evolved and can return to an earlier choice. */
export interface RouteChange {
  id: string;
  decision: RouteDecisionId;
  from: string;
  to: string;
  at: string;
}

/** Stages of «Мой путь» (the same ids as StageId in utils/route.ts). */
export type RouteStageId = 'decide' | 'exams' | 'list' | 'documents' | 'apply' | 'results' | 'after';

/** A step of the applicant's own plan: written by hand, proposed by the route or taken from a book of the library. */
export interface RouteCustomStep {
  id: string;
  stage: RouteStageId;
  title: string;
  /** YYYY-MM-DD, optional */
  date?: string;
  done: boolean;
  /** Who put the step into the plan */
  source: 'own' | 'auto' | 'book';
  /** Stable key of a proposed step (so it is not proposed twice) or the id of the book */
  ref?: string;
}

export interface RouteState {
  /** Chosen next step; undefined — the route shows its recommendation and asks to confirm it */
  step?: RouteStep;
  /** Countries inside the chosen regions the applicant focuses on (e.g. «Китай») */
  countries?: string[];
  /** The main university and the plan B */
  primaryId?: string | null;
  backupIds?: string[];
  applications?: Record<string, ApplicationRecord>;
  answers?: AdmissionAnswer[];
  history?: RouteChange[];
  /** Notes instead of a paper notebook: 'general' or a university id → text */
  notes?: Record<string, string>;
  /** Practice tests taken: test id (shared/data/practiceTests.js) → attempts, newest first */
  practice?: Record<string, PracticeAttempt[]>;
  /** The applicant's own plan: steps added by hand, accepted from the route's proposal or from a book */
  customSteps?: RouteCustomStep[];
}

/** One attempt at an official practice test, logged by the applicant. */
export interface PracticeAttempt {
  /** YYYY-MM-DD */
  date: string;
  /** The result as the test shows it: «6.5», «1320», «92/140» */
  score?: string;
}

export interface PlannerState {
  favoriteOlympiadIds: string[];
  /** Deadline id → date it was marked as done */
  deadlineDone: Record<string, string>;
  customDeadlines: CustomDeadline[];
  essay: EssayDraft | null;
  /** Courses, schools, summer programmes and scholarships the applicant follows (their dates go to «Дедлайны»). */
  favoriteProgramIds?: string[];
  outreach?: OutreachContact[];
  newsPrefs?: NewsPrefs;
  learningAgreement?: LearningAgreementRow[];
  drafts?: Partial<Record<WritingKind, string>>;
  languagePlan?: LanguagePlan | null;
  /** «Мой путь»: decisions, applications, answers of the admissions offices, notes */
  route?: RouteState;
}

/** One row of «Дедлайны», built from the universities, the favourite olympiads and the applicant's own dates. */
export interface DeadlineItem {
  id: string;
  kind: DeadlineKind;
  source: DeadlineSource;
  /** Dictionary key of the title (with vars) or a ready title for custom dates */
  titleKey?: string;
  titleVars?: Record<string, string | number>;
  title?: string;
  /** Note from the knowledge base ("ED", "загрузка IELTS/SAT") or the applicant's note */
  note?: string;
  universityId: string | null;
  olympiadId?: string | null;
  date: string | null;
  daysLeft: number | null;
  status: DeadlineStatus;
  /** Marked as done by the applicant (as opposed to a requirement already met) */
  manualDone: boolean;
  /** Requirement already satisfied by the profile (e.g. IELTS score above the minimum) */
  satisfied?: boolean;
  taskCategory: TaskCategory;
  url?: string;
}

// ---------------------------------------------------------------------------
// AI: comparison insights, portfolio feedback, essay feedback
// ---------------------------------------------------------------------------

export type ComparisonDimensionKey = 'requirements' | 'deadlines' | 'cost' | 'scholarships' | 'exams' | 'portfolio' | 'profileFit';

export interface ComparisonInsights {
  universityIds: string[];
  overview: string;
  dimensions: { key: ComparisonDimensionKey; summary: string; notes: { id: string; text: string }[]; consider: string }[];
  tradeoffs: string[];
  questions: string[];
  dataGaps: string[];
  model: string;
}

export interface PortfolioFeedback {
  universityIds: string[];
  field: PortfolioFieldId;
  fieldTitle: string;
  summary: string;
  strengths: { text: string; items: string[] }[];
  gaps: { text: string; why: string }[];
  relevant: { title: string; why: string }[];
  develop: { text: string; how: string }[];
  addDocuments: string[];
  addActivities: string[];
  perUniversity: { id: string; alignment: 'strong' | 'partial' | 'weak'; comment: string }[];
  recommendations: { title: string; detail: string; priority: 'high' | 'medium' | 'low' }[];
  model: string;
}

export type EssayStage = 'hook' | 'projects' | 'university' | 'future';
export type EssayIssueType = 'generic' | 'cliche' | 'no_example' | 'no_link' | 'no_result' | 'weak_university_link' | 'logic' | 'other';

export interface EssayFeedback {
  stage: EssayStage | 'all';
  summary: string;
  strengths: string[];
  issues: { type: EssayIssueType; quote: string; comment: string; suggestion: string }[];
  questions: string[];
  model: string;
}

export type DocumentKind =
  | 'passport'
  | 'transcript'
  | 'diploma'
  | 'ielts'
  | 'sat'
  | 'unt'
  | 'recommendation'
  | 'essay'
  | 'cv'
  | 'portfolio'
  | 'financial'
  | 'medical'
  | 'photo'
  | 'portfolio_proof'
  | 'sop'
  | 'research_proposal'
  | 'publications'
  | 'work_reference'
  | 'sponsor_letter'
  | 'bank_statement'
  | 'insurance'
  | 'acceptance_letter'
  | 'language_certificate'
  | 'learning_agreement'
  | 'other';

export interface UploadedDocument {
  id: string;
  userId: string;
  kind: DocumentKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  note?: string;
  /** Short factual summary produced by the AI when it read the scan */
  aiSummary?: string;
  downloadUrl: string;
}

export interface DocumentChecklistItem {
  kind: DocumentKind;
  title: string;
  description: string;
  required: boolean;
  uploaded: UploadedDocument | null;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt?: string;
  sources?: string[];
}

export interface ChanceFactor {
  label: string;
  impact: number;        // -30 … +30 percentage points
  note: string;
}

export interface ChanceEstimate {
  universityId: string;
  universityName: string;
  probability: number;    // 0 – 100
  tier: FitTier;
  factors: ChanceFactor[];
  /** Present when tests are missing: what score would move the applicant to each tier */
  projections?: {
    ifIelts?: { score: number; probability: number }[];
    ifSat?: { score: number; probability: number }[];
    ifUnt?: { score: number; probability: number }[];
  };
  prepPlan?: PrepPlan[];
}

export interface PrepPlan {
  exam: 'IELTS' | 'SAT' | 'UNT';
  targetScore: string;
  weeks: number;
  hoursPerWeek: number;
  milestones: string[];
  resources: { title: string; url: string }[];
}


// ---------------------------------------------------------------------------
// Portfolio
// ---------------------------------------------------------------------------

export type PortfolioItemType = 'olympiad' | 'competition' | 'project' | 'research' | 'leadership' | 'volunteering' | 'internship' | 'course' | 'publication' | 'sport' | 'art' | 'other';
export type PortfolioLevel = 'school' | 'city' | 'regional' | 'republican' | 'international';
export type PortfolioResult = 'participant' | 'finalist' | 'honorable_mention' | 'bronze' | 'silver' | 'gold' | 'winner' | 'none';
export type PortfolioFieldId = 'tech' | 'engineering' | 'science' | 'medicine' | 'business' | 'law' | 'humanities' | 'creative';
export type PortfolioCriterionId = 'academic' | 'depth' | 'achievements' | 'initiative' | 'impact' | 'evidence' | 'readiness';
/** highlight = 9–10, build the essay around it; keep = leave in; drop = may be excluded from the application */
export type PortfolioRecommendation = 'highlight' | 'keep' | 'drop';

/** Significance of one entry on the 1–10 scale, written by the AI evaluator (or the offline rules). */
export interface PortfolioItemRating {
  score: number;
  verdict: string;
  recommendation: PortfolioRecommendation;
  useInEssay: boolean;
  field: PortfolioFieldId;
  evaluatedAt: string;
}

export interface PortfolioItem {
  id: string;
  userId: string;
  type: PortfolioItemType;
  title: string;
  organization: string;
  level: PortfolioLevel | null;
  result: PortfolioResult | null;
  role: string;
  description: string;
  startDate: string | null;
  endDate: string | null;
  hoursPerWeek: number | null;
  links: string[];
  documentId: string | null;
  subjects: string[];
  olympiadId: string | null;
  /** Left out of the final application by the applicant (does not count towards the score). */
  excluded: boolean;
  ai: PortfolioItemRating | null;
  /** Deterministic 1–10 estimate (list endpoint only) */
  preScore?: number;
  createdAt: string;
  updatedAt: string;
}

export type PortfolioItemInput = Partial<Omit<PortfolioItem, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'ai'>> & { title: string };

export interface PortfolioScore {
  field: PortfolioFieldId;
  fieldTitle: string;
  total: number;
  tier?: 'exceptional' | 'strong' | 'developing' | 'early';
  criteria: { id: PortfolioCriterionId; title: string; score: number; weight: number; evidence: string[] }[];
  spike: string[];
  gaps: string[];
  itemCount: number;
  excludedCount?: number;
}

export interface PortfolioEvaluation {
  field: PortfolioFieldId;
  fieldTitle: string;
  computed: PortfolioScore;
  /** true when the engine picked the universities from the applicant's preferences (no manual list) */
  targetsAuto?: boolean;
  targets: { id: string; name: string; shortName?: string; fit?: number; probability?: number; tier?: FitTier; reasons?: string[] }[];
  overallScore: number;
  tier: 'exceptional' | 'strong' | 'developing' | 'early';
  headline: string;
  summary: string;
  criteria: { id: PortfolioCriterionId; title: string; score: number; computed: number; weight: number; comment: string; evidence: string[] }[];
  perUniversity: { id: string; name: string; fit: number; verdict: string; whatTheyValue: string; gaps: string[]; chance: number | null; links?: University['links'] }[];
  strengths: string[];
  gaps: string[];
  fieldAdvice: string;
  actionPlan: { title: string; why: string; deadline: string; category: TaskCategory; priority: 'high' | 'medium' | 'low' }[];
  suggestedCompetitions: { id: string; name: string; url: string; why: string }[];
  essayAngles: string[];
  redFlags: string[];
  /** One verdict per portfolio entry (1–10) */
  items: (PortfolioItemRating & { id: string; title: string })[];
  model: string;
  evaluatedAt?: string;
}

// ---------------------------------------------------------------------------
// Olympiads
// ---------------------------------------------------------------------------

export type OlympiadCategory = 'olympiad' | 'science_project' | 'hackathon' | 'robotics' | 'essay' | 'debate' | 'business' | 'program' | 'university' | 'creative' | 'skills';

export interface Olympiad {
  id: string;
  name: string;
  shortName: string;
  nameEn: string;
  category: OlympiadCategory;
  subjects: string[];
  majors: IntendedMajor[];
  organizer: string;
  level: 'school' | 'city' | 'regional' | 'republican' | 'international';
  region: 'kazakhstan' | 'cis' | 'international' | 'online';
  grades: number[];
  eligibility: string;
  timeline: { registration: string; stages: string; finals: string };
  monthsActive: number[];
  format: 'individual' | 'team' | 'project';
  online: boolean;
  cost: string;
  languages: string[];
  benefits: string[];
  recognition: { kazakhstan: number; usa: number; europe: number; asia: number };
  difficulty: number;
  officialUrl: string;
  description: string;
  tips: string;
  pathwayTo?: string[];
  /** How people also call it when they search: «векс», «лего». */
  aliases?: string[];
  /** How a pupil from Kazakhstan gets in when the competition is not Kazakhstani. */
  fromKazakhstan?: { how: 'national' | 'direct' | 'abroad'; note: string };
  /** How one gets in where the kind of the record does not tell: anyone signs up, or only the national team. */
  entry?: 'open' | 'team';
  /** Who alone may enter when it is not every pupil of the class: «Только для девушек», «Только для учеников сельских школ». */
  onlyFor?: string;
  /** Only for students of colleges (championships of professional skills). */
  audience?: 'college';
  /** Present in recommendation responses */
  fit?: number;
  reasons?: string[];
  nextActiveInMonths?: number;
  /** On the theme asked for (when the recommendations were asked with one) */
  onTopic?: boolean;
}

/**
 * What the pupil asks the «Совет ИИ» helper: themes (catalogue subjects), the class the advice is for, their
 * experience and a wish in their own words. Everything is optional — the rest comes from the profile.
 */
export interface OlympiadAsk {
  focus?: string[];
  grade?: number | 'college' | null;
  level?: ApplicantProfile['olympiadLevel'] | null;
  note?: string;
}

/** Where a competition stands on the pupil's way: enter now, the next level, a goal for a year or two. */
export type OlympiadStage = 'start' | 'next' | 'goal';

export interface OlympiadAdvice {
  recommendations: { id: string; fit: number; reasons: string[]; nextActiveInMonths: number }[];
  /** One sentence: what to start with. */
  headline?: string;
  summary: string;
  /** `fromRules` — a pick the platform added to a short list of the model: its text comes from the catalogue. */
  picks: { id: string; name: string; url: string; stage?: OlympiadStage; why: string; whenToRegister: string; prepPlan: string; targetResult: string; fromRules?: boolean }[];
  /** 3–4 steps for the nearest month. */
  firstSteps?: string[];
  yearPlan: string;
  warnings: string[];
  model: string;
}

// ---------------------------------------------------------------------------
// AI comparison
// ---------------------------------------------------------------------------

export interface UniversityComparison {
  universities: { id: string; name: string; chance: number | null; tier: FitTier | null; tuition: number; living: number; estimatedNetCost: number; safety: number | null; deadline: string; testPolicy: string | null; internationalShare: number | string | null; employment: number | string | null; links?: University['links'] }[];
  verdict: string;
  ranking: { id: string; name: string; rank: number; score: number; summary: string; pros: string[]; cons: string[]; bestFor: string; chance: number | null }[];
  matrixHighlights: { criterion: string; winnerId: string; note: string }[];
  strategy: string;
  risks: string[];
  nextSteps: { title: string; deadline: string; category: TaskCategory }[];
  model: string;
}

/** What the user currently sees — sent along with AI requests so the advisor has full context. */
export interface UiState {
  step?: number;
  section?: string;
  selectedForCompare?: string[];
  viewingUniversityId?: string;
  roadmapDone?: string;
  essayDraft?: string;
  language?: AppLanguage;
}
