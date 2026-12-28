import { uniShort } from './utils/uniName';
import React, { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { FileText } from 'lucide-react';
import { Header } from './components/Header';
import { LandingPage } from './components/landing/LandingPage';
import { HomeSection } from './components/cabinet/HomeSection';
import { SectionHeader } from './components/cabinet/ui';
import { BrandLogo } from './components/ui/Brand';
import { Deferred, LoadingBlock } from './components/ui/Lazy';
import type { AuthMode } from './components/AuthModal';
import type { AnalysisTab } from './components/cabinet/AnalysisSection';
import type { UniTab } from './components/universities/UniversitiesSection';
import type { PortfolioTab } from './components/portfolio/PortfolioSection';
import type { LanguagesTab } from './components/languages/LanguagesSection';
import type { ProgramsTab } from './components/programs/ProgramsSection';
import type { GraduateTab } from './components/graduate/GraduateSection';
import type { FamilyTab } from './components/family/FamilySection';
import { lazyNamed } from './utils/lazy';
import { ALWAYS_OPEN, OPEN_FOR_NON_TEST_GOALS, goalConfig } from './utils/goals';
import { goalOf } from '../shared/logic/programs.js';
import { getActiveUser, logoutUser, refreshSession, finishGoogleRedirect, UserAccount } from './lib/auth';
import { track, trackScreen } from './lib/analytics';
import { authApi, documentsApi, portfolioApi, setUiState } from './lib/api';
import { useI18n } from './i18n/I18nContext';
import { useToast } from './context/ToastContext';
import { useSidebar } from './hooks/useSidebar';
import { usePlanner } from './hooks/usePlanner';
import { useTasks } from './hooks/useTasks';
import { buildDeadlines } from './utils/deadlines';

import type {
  ApplicantProfile,
  AppSection,
  FactSource,
  NavTarget,
  PortfolioItem,
  PortfolioItemInput,
  ProfileBlockId,
  ProfileFact,
  RoadmapStep,
  StudyGoal,
  University,
  UploadedDocument,
  UserRole,
  WorldUniversity,
} from './types';
import { PRESET_PERSONAS } from './data/presets';
import { UNIVERSITY_BY_ID, isWorld, registerWorldUniversities } from './data/universities';
import { runDiagnostic, matchUniversities, generateRoadmap, getNextAction } from './utils/engine';
import { mergePortfolio, nextStep, profileCompleteness, withAnswers } from './utils/profileInsights';

// The title page and «Главная» ship with the app; every other screen and dialog downloads the first time it opens.
const AdmissionTest = lazyNamed(() => import('./components/test/AdmissionTest'), 'AdmissionTest');
const Step3Diagnostic = lazyNamed(() => import('./components/Step3Diagnostic'), 'Step3Diagnostic');
const Step4Recommendations = lazyNamed(() => import('./components/Step4Recommendations'), 'Step4Recommendations');
const Step5Comparison = lazyNamed(() => import('./components/Step5Comparison'), 'Step5Comparison');
const Step6Roadmap = lazyNamed(() => import('./components/Step6Roadmap'), 'Step6Roadmap');
const Step7NextAction = lazyNamed(() => import('./components/Step7NextAction'), 'Step7NextAction');
const EssayArchitectModal = lazyNamed(() => import('./components/EssayArchitectModal'), 'EssayArchitectModal');
const DeadlineCalendarModal = lazyNamed(() => import('./components/DeadlineCalendarModal'), 'DeadlineCalendarModal');
const AuthModal = lazyNamed(() => import('./components/AuthModal'), 'AuthModal');
const EmailDeliveryModal = lazyNamed(() => import('./components/EmailDeliveryModal'), 'EmailDeliveryModal');
const AIAssistantWidget = lazyNamed(() => import('./components/AIAssistantWidget'), 'AIAssistantWidget');
const DocumentsModal = lazyNamed(() => import('./components/DocumentsModal'), 'DocumentsModal');
const PortfolioModal = lazyNamed(() => import('./components/PortfolioModal'), 'PortfolioModal');
const OlympiadsModal = lazyNamed(() => import('./components/OlympiadsModal'), 'OlympiadsModal');
const NewsModal = lazyNamed(() => import('./components/NewsModal'), 'NewsModal');
const GrantsSection = lazyNamed(() => import('./components/cabinet/GrantsSection'), 'GrantsSection');
const AnalysisSection = lazyNamed(() => import('./components/cabinet/AnalysisSection'), 'AnalysisSection');
const SettingsSection = lazyNamed(() => import('./components/cabinet/SettingsSection'), 'SettingsSection');
const AdminSection = lazyNamed(() => import('./components/admin/AdminSection'), 'AdminSection');
const ProfileSection = lazyNamed(() => import('./components/profile/ProfileSection'), 'ProfileSection');
const ProfileWizard = lazyNamed(() => import('./components/profile/ProfileWizard'), 'ProfileWizard');
const UniversitiesSection = lazyNamed(() => import('./components/universities/UniversitiesSection'), 'UniversitiesSection');
const AddUniversityDialog = lazyNamed(() => import('./components/universities/AddUniversityDialog'), 'AddUniversityDialog');
const DeadlinesSection = lazyNamed(() => import('./components/planner/DeadlinesSection'), 'DeadlinesSection');
const TasksSection = lazyNamed(() => import('./components/planner/TasksSection'), 'TasksSection');
const PortfolioSection = lazyNamed(() => import('./components/portfolio/PortfolioSection'), 'PortfolioSection');
const LanguagesSection = lazyNamed(() => import('./components/languages/LanguagesSection'), 'LanguagesSection');
const ProgramsSection = lazyNamed(() => import('./components/programs/ProgramsSection'), 'ProgramsSection');
const GraduateSection = lazyNamed(() => import('./components/graduate/GraduateSection'), 'GraduateSection');
const FamilySection = lazyNamed(() => import('./components/family/FamilySection'), 'FamilySection');
const SharedView = lazyNamed(() => import('./components/family/SharedView'), 'SharedView');
const RouteSection = lazyNamed(() => import('./components/route/RouteSection'), 'RouteSection');

const DEFAULT_PROFILE: ApplicantProfile = PRESET_PERSONAS[0].profile;

/**
 * Sections that work before the applicant test; every other one leads to the test. Goals that do not start
 * from the bachelor's test (language school, master's, PhD, MBA, short programmes) also open their documents,
 * dates, tasks and profile right away.
 */
const needsTest = (target: NavTarget, usesTest = true) =>
  !ALWAYS_OPEN.includes(target.section) && !(target.section === 'profile' && target.flow === 'test') && (usesTest || !OPEN_FOR_NON_TEST_GOALS.includes(target.section));

/** A guest link (?share=…) opens the read-only page for a parent, teacher or mentor instead of the app. */
const SHARE_TOKEN = (() => {
  try {
    return new URLSearchParams(window.location.search).get('share');
  } catch {
    return null;
  }
})();

/** Free-text facts of the demo persona a fresh account starts from (the first test clears them the same way). */
const PERSONA_CLEANUP: Partial<ApplicantProfile> = { targetUniversityIds: [], universityPlans: {}, olympiadDetails: '', leadershipActivities: [], extracurriculars: [], careerGoal: '', personalNotes: '', profileSubjects: [] };

/** Roadmap check marks the applicant set by hand ("stepId/subtaskId" → done), kept in the browser across reloads. */
const ROADMAP_PROGRESS_KEY = 'admitroute_roadmap_progress';
type RoadmapProgress = Record<string, boolean>;
function readRoadmapProgress(): RoadmapProgress {
  try {
    const parsed = JSON.parse(localStorage.getItem(ROADMAP_PROGRESS_KEY) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as RoadmapProgress) : {};
  } catch {
    return {};
  }
}
function saveRoadmapProgress(stepId: string, subtaskId: string, done: boolean) {
  try {
    const progress = readRoadmapProgress();
    progress[`${stepId}/${subtaskId}`] = done;
    localStorage.setItem(ROADMAP_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* storage unavailable (private mode): the marks simply stay for this visit */
  }
}
function applyRoadmapProgress(steps: RoadmapStep[]): RoadmapStep[] {
  const progress = readRoadmapProgress();
  return steps.map((step) => ({
    ...step,
    subtasks: step.subtasks.map((sub) => {
      const saved = progress[`${step.id}/${sub.id}`];
      return typeof saved === 'boolean' ? { ...sub, isCompleted: saved } : sub;
    }),
  }));
}

type DocsProgress = { required: number; uploadedRequired: number; percent: number };

/** What the registration form really asked: a password sign-up gives all four, Google only the name. */
function accountFactsOf(user: UserAccount | null): ProfileFact[] {
  if (!user) return [];
  const googleOnly = (user.providers || []).length > 0 && !(user.providers || []).includes('password');
  return googleOnly ? ['name'] : ['name', 'age', 'grade', 'targetTrack'];
}

/**
 * Registration data fills the profile only where the applicant has not changed it — what they told the
 * profile later wins over what the account form remembers.
 */
function withAccount(profile: ApplicantProfile, user: UserAccount): ApplicantProfile {
  const own = profile.fieldSources || {};
  const facts = accountFactsOf(user);
  const next = { ...profile };
  // The guest test used to open with the demo persona's name already typed in; whoever finished it that way has
  // that name in the profile. It was never theirs — the name of the account replaces it.
  const personaName = profile.name === DEFAULT_PROFILE.name && !profile.firstName;
  if (!own.name || personaName) {
    next.firstName = user.firstName;
    next.lastName = user.lastName;
    next.name = `${user.firstName} ${user.lastName}`.trim();
  }
  if (facts.includes('age') && !own.age && !profile.birthDate) next.age = user.age;
  if (facts.includes('grade') && !own.grade) next.grade = user.grade;
  if (facts.includes('targetTrack') && !own.targetTrack) next.targetTrack = user.targetTrack || profile.targetTrack || 'university';
  // A score next to «не сдавал» is a leftover of the demo persona an account starts from, never the applicant's own.
  if (!next.hasIelts) next.ieltsScore = undefined;
  if (!next.hasSat) next.satScore = undefined;
  if (!next.hasUnt) next.untScore = undefined;
  return next;
}

export function App() {
  const { t, lang } = useI18n();
  const { notify } = useToast();
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => getActiveUser());
  // Signed-in cabinet docks the navigation panel on desktop; the title page only gets the drawer.
  const sidebar = useSidebar(Boolean(currentUser));
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<AuthMode>('register');
  const openAuth = (mode: AuthMode = 'register') => {
    setAuthMode(mode);
    setIsAuthModalOpen(true);
  };
  const [isEmailModalOpen, setIsEmailModalOpen] = useState<boolean>(false);
  const [isOlympiadsModalOpen, setIsOlympiadsModalOpen] = useState<boolean>(false);
  const [isNewsModalOpen, setIsNewsModalOpen] = useState<boolean>(false);
  const [isEssayModalOpen, setIsEssayModalOpen] = useState<boolean>(false);
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState<boolean>(false);
  const [isPortfolioModalOpen, setIsPortfolioModalOpen] = useState<boolean>(false);
  const [isAddUniOpen, setIsAddUniOpen] = useState<boolean>(false);
  const [portfolioDraft, setPortfolioDraft] = useState<Partial<PortfolioItemInput> | null>(null);

  const [profile, setProfile] = useState<ApplicantProfile>(() => {
    try {
      const saved = localStorage.getItem('admitroute_profile');
      const parsed = saved ? JSON.parse(saved) : {};
      const base = { ...DEFAULT_PROFILE, ...parsed, extracurriculars: parsed.extracurriculars || DEFAULT_PROFILE.extracurriculars, targetUniversityIds: parsed.targetUniversityIds || DEFAULT_PROFILE.targetUniversityIds };
      const user = getActiveUser();
      return user ? withAccount(base, user) : base;
    } catch {
      return DEFAULT_PROFILE;
    }
  });
  // Universities of the open world list the applicant added become resolvable by id before anything below
  // (or any screen) reads the list. Idempotent and cheap, so it simply runs on every render.
  registerWorldUniversities(profile.customUniversities);

  // Navigation. Every session (including the first one after registration) starts on «Главная».
  const [section, setSection] = useState<AppSection>('home');
  const [flow, setFlow] = useState<NavTarget['flow'] | null>(null);
  const [focusBlock, setFocusBlock] = useState<ProfileBlockId | undefined>(undefined);
  const [uniTab, setUniTab] = useState<UniTab>('list');
  const [analysisTab, setAnalysisTab] = useState<AnalysisTab>('universities');
  const [portfolioTab, setPortfolioTab] = useState<PortfolioTab | undefined>(undefined);
  /** Inner tab requested for «Языки», «Курсы и программы», «Магистратура» and «Семья» (`NavTarget.sub`). */
  const [subTab, setSubTab] = useState<string | undefined>(undefined);
  // Bumped on every navigation so the opened screen starts fresh (its own tabs, scroll, test state).
  const [navKey, setNavKey] = useState(0);

  const [guestTakingTest, setGuestTakingTest] = useState<boolean>(false);

  // Statistics: which screen is open (the sections have no URLs of their own).
  const screenName = currentUser ? section : guestTakingTest ? 'guest_test' : 'landing';
  useEffect(() => {
    trackScreen(screenName);
  }, [screenName]);

  // The rest of what the applicant told the system lives on the server: portfolio entries and documents.
  const [portfolioItems, setPortfolioItems] = useState<PortfolioItem[]>([]);
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [docsProgress, setDocsProgress] = useState<DocsProgress | null>(null);

  // One selection: the universities the applicant picked are «Мой список» and the comparison at the same time,
  // so adding or removing a university anywhere updates the comparison immediately.
  const selectedForCompare = useMemo(() => profile.targetUniversityIds || [], [profile.targetUniversityIds]);

  // Planner (favourite olympiads, deadline statuses, own dates, essay draft) and the preparation tasks.
  const planner = usePlanner(currentUser?.id);
  const tasksStore = useTasks(currentUser?.id);

  // Validate the cached session against the backend once (or finish a redirect-based Google sign-in),
  // and pull the server-side profile if newer.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let user: UserAccount | null = null;
      try {
        user = await finishGoogleRedirect(lang);
        if (user && !cancelled) notify(`${t('auth.toast.welcome')}, ${user.firstName}`, 'success');
      } catch {
        user = null;
      }
      if (!user) user = await refreshSession();
      if (cancelled) return;
      setCurrentUser(user);
      if (user) {
        try {
          const remote = await authApi.getProfile();
          if (!cancelled && remote.profile) {
            const localUpdated = Number(localStorage.getItem('admitroute_profile_updated') || 0);
            if (!localUpdated || Date.parse(remote.updatedAt || '') > localUpdated) {
              setProfile((prev) => ({ ...prev, ...remote.profile }));
            }
          }
        } catch {
          /* backend offline — keep local */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // Runs once on start: the session check must not repeat when the language or toasts change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist locally always; sync to the server (debounced) when logged in.
  const syncTimer = useRef<number | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem('admitroute_profile', JSON.stringify(profile));
      localStorage.setItem('admitroute_profile_updated', String(Date.now()));
    } catch (e) {
      console.warn('LocalStorage save failed', e);
    }
    if (!currentUser) return;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      authApi.saveProfile(profile).catch(() => undefined);
    }, 1200);
    return () => {
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
    };
  }, [profile, currentUser]);

  // Portfolio and documents: loaded once per session and kept current by the pages that change them.
  const regionsKey = profile.targetRegions.join(',');
  const goal = goalOf(profile);
  // The test already asks where the applicant is going, so a passed test settles the goal without a second question.
  const knownGoal: StudyGoal | undefined = profile.studyGoal || (profile.assessmentLevel ? (goal as StudyGoal) : undefined);
  const goalCfg = goalConfig(knownGoal);
  const userId = currentUser?.id;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    portfolioApi
      .list()
      .then((res) => !cancelled && setPortfolioItems(res.items))
      .catch(() => undefined);
    documentsApi
      .list()
      .then((res) => !cancelled && setDocuments(res.items))
      .catch(() => undefined);
    documentsApi
      .checklist(regionsKey ? regionsKey.split(',') : [], goal)
      .then((res) => !cancelled && setDocsProgress(res.progress))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId, regionsKey, goal]);

  /** Every change of the profile goes through here: records the source and confirms it was saved. */
  const saveProfile = (patch: Partial<ApplicantProfile>, source: FactSource = 'profile', quiet = false) => {
    if (!Object.keys(patch).length) return;
    setProfile((prev) => withAnswers(prev, patch, source));
    if (!quiet) notify(t('pf.saved'), 'success');
  };

  // Every analysis sees the whole picture: the profile plus what the portfolio proves.
  const accountFacts = useMemo(() => accountFactsOf(currentUser), [currentUser]);
  const profileCtx = useMemo(() => ({ accountFacts, portfolio: portfolioItems, documents }), [accountFacts, portfolioItems, documents]);
  const effectiveProfile = useMemo(() => mergePortfolio(profile, portfolioItems), [profile, portfolioItems]);
  const diagnostic = useMemo(() => runDiagnostic(effectiveProfile), [effectiveProfile]);
  const matchedUniversities = useMemo(() => matchUniversities(effectiveProfile), [effectiveProfile]);
  const activePortfolioCount = portfolioItems.filter((it) => !it.excluded).length;
  const completeness = useMemo(() => profileCompleteness(profile, profileCtx), [profile, profileCtx]);
  const next = nextStep(profile, completeness, docsProgress?.percent ?? null);
  const myUniversities = useMemo(
    () => (profile.targetUniversityIds || []).map((id) => UNIVERSITY_BY_ID.get(id)).filter((u): u is University => Boolean(u)),
    // customUniversities: a university of the world list becomes resolvable in the same render it is added
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile.targetUniversityIds, profile.customUniversities],
  );
  // Grants are estimated only where UniRoute knows the university (the world list has no data on funding).
  const knownUniversities = useMemo(() => myUniversities.filter((u) => !isWorld(u)), [myUniversities]);
  const grantUniversities = knownUniversities.length ? knownUniversities : matchedUniversities.slice(0, 6);
  // Every tracked date (home page widget) and the menu hints: deadlines within two weeks and tasks still open.
  const deadlineItems = useMemo(
    () => (currentUser ? buildDeadlines({ profile: effectiveProfile, universities: myUniversities, planner: planner.planner }) : []),
    [currentUser, effectiveProfile, myUniversities, planner.planner],
  );
  // Before the bachelor's test the profile is still the demo persona: its universities must not raise alarms in the menu.
  const showPlanBadges = Boolean(profile.assessmentLevel) || !goalCfg.usesTest;
  const urgentDeadlines = showPlanBadges ? deadlineItems.filter((d) => d.status === 'urgent').length : 0;
  const openTasks = tasksStore.tasks.filter((x) => x.status !== 'done').length;

  const [roadmap, setRoadmap] = useState<RoadmapStep[]>(() => applyRoadmapProgress(generateRoadmap(profile, matchedUniversities)));
  useEffect(() => {
    setRoadmap((prevRoadmap) => {
      const freshSteps = applyRoadmapProgress(generateRoadmap(effectiveProfile, matchedUniversities));
      return freshSteps.map((fresh) => {
        const matchingPrev = prevRoadmap.find((p) => p.id === fresh.id);
        if (!matchingPrev) return fresh;
        return {
          ...fresh,
          subtasks: fresh.subtasks.map((fst) => {
            const prevSub = matchingPrev.subtasks.find((pst) => pst.id === fst.id);
            return prevSub ? { ...fst, isCompleted: prevSub.isCompleted } : fst;
          }),
        };
      });
    });
  }, [effectiveProfile, matchedUniversities]);

  useEffect(() => {
    const total = roadmap.reduce((n, s) => n + s.subtasks.length, 0);
    const done = roadmap.reduce((n, s) => n + s.subtasks.filter((x) => x.isCompleted).length, 0);
    setUiState({ section: flow ? `${section}:${flow}` : section, selectedForCompare, roadmapDone: total ? `${done}/${total}` : undefined, language: lang });
  }, [section, flow, selectedForCompare, roadmap, lang]);

  const nextAction = useMemo(() => getNextAction(roadmap), [roadmap]);
  const activeRoadmapStep = useMemo(() => roadmap.find((s) => s.id === nextAction.stepId) || roadmap[0], [roadmap, nextAction]);

  const testPassed = Boolean(profile.assessmentLevel);
  const navigate = (requested: NavTarget) => {
    // Until the applicant test is done there is nothing to compute from: every section except the home page,
    // the news and the settings leads to the test.
    let target = requested;
    if (!testPassed && needsTest(requested, goalCfg.usesTest)) {
      if (requested.section !== 'profile' || requested.flow) notify(t('test.required'), 'info');
      target = { section: 'profile', flow: 'test' };
    }
    setSection(target.section);
    setFlow(target.section === 'profile' ? target.flow ?? null : null);
    setFocusBlock(target.block);
    setSubTab(['languages', 'programs', 'graduate', 'family', 'route'].includes(target.section) ? target.sub : undefined);
    if (target.section === 'universities') setUniTab((target.sub as UniTab) || 'list');
    if (target.section === 'analysis') {
      setAnalysisTab(target.sub === 'readiness' || target.sub === 'plan' || target.sub === 'next' ? target.sub : 'universities');
      if (target.sub === 'add') setIsAddUniOpen(true);
    }
    if (target.section === 'portfolio') setPortfolioTab(target.sub === 'entries' || target.sub === 'compare' || target.sub === 'feedback' ? target.sub : undefined);
    setNavKey((k) => k + 1);
    if (!target.block) window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSuccess = async (user: UserAccount, isNew?: boolean) => {
    setCurrentUser(user);
    setIsAuthModalOpen(false);
    track(isNew ? 'sign_up' : 'login');
    // Prefer the profile stored on the server for this account (multi-device); otherwise keep local edits.
    let remoteProfile: Partial<ApplicantProfile> | null = null;
    try {
      remoteProfile = (await authApi.getProfile()).profile;
    } catch {
      /* ignore */
    }
    const merged = withAccount({ ...profile, ...(remoteProfile || {}) }, user);
    setProfile(merged);
    setGuestTakingTest(false);
    // After registration or sign-in everything starts on the home page (it offers the test when needed).
    setSection('home');
    setFlow(null);
    setNavKey((k) => k + 1);
    window.scrollTo({ top: 0 });
  };

  const handleLogout = () => {
    logoutUser();
    setCurrentUser(null);
    // The answers stay with the account on the server: whoever uses this device next starts from the demo profile
    // and does not carry the previous account's data into their own when signing in.
    setProfile(DEFAULT_PROFILE);
    setPortfolioItems([]);
    setDocuments([]);
    setDocsProgress(null);
    setGuestTakingTest(false);
    setSection('home');
    setFlow(null);
    window.scrollTo({ top: 0 });
  };

  // Starting over erases the answers (not the portfolio or documents), so it asks first.
  const handleReset = () => {
    if (!window.confirm(t('reset.confirm'))) return;
    setProfile(currentUser ? withAccount({ ...DEFAULT_PROFILE }, currentUser) : DEFAULT_PROFILE);
    setSection('profile');
    setFlow('test');
    setNavKey((k) => k + 1);
  };

  // The motivation letter builds on the profile and the university list, so it also waits for the test.
  const openEssay = () => (testPassed ? setIsEssayModalOpen(true) : navigate({ section: 'profile', flow: 'test' }));

  /** The goal rebuilds the cabinet; on a fresh account it also drops the demo persona's universities and texts. */
  const pickGoal = (next: StudyGoal) => {
    setProfile((prev) => {
      const updated = withAnswers(prev, { studyGoal: next, targetTrack: goalConfig(next).track }, 'profile');
      const ownList = prev.fieldSources?.targetUniversities && prev.fieldSources.targetUniversities !== 'auto';
      return prev.assessmentLevel || ownList ? updated : { ...updated, ...PERSONA_CLEANUP };
    });
    notify(t('goal.saved', { goal: t(`goal.${next}`) }), 'success');
    setNavKey((k) => k + 1);
  };
  const setRole = (role: UserRole) => saveProfile({ userRole: role });

  // The applicant's own university list — the same list everywhere (profile, universities, analysis, grants).
  const addUniversity = (id: string, plan: { program?: string; year?: string }) => {
    setProfile((prev) => {
      const ids = Array.from(new Set([...(prev.targetUniversityIds || []), id]));
      return withAnswers(prev, { targetUniversityIds: ids, universityPlans: { ...(prev.universityPlans || {}), [id]: plan } }, 'profile');
    });
    notify(t('uni.added', { name: uniShort(UNIVERSITY_BY_ID.get(id)) || id }), 'success');
  };
  /**
   * A university of the open world list, or an institution the applicant typed in by hand: kept in the profile itself
   * (name, kind, country, official site) and put on the list.
   */
  const addWorldUniversity = (entry: WorldUniversity, plan: { program?: string; year?: string }) => {
    const record: WorldUniversity = {
      id: entry.id,
      name: entry.name,
      country: entry.country,
      countryCode: entry.countryCode,
      city: entry.city || '',
      domains: (entry.domains || []).slice(0, 5),
      web: entry.web,
      ...(entry.category ? { category: entry.category } : {}),
      ...(entry.manual ? { manual: true } : {}),
    };
    registerWorldUniversities([record]);
    setProfile((prev) => {
      const ids = Array.from(new Set([...(prev.targetUniversityIds || []), record.id]));
      const custom = [...(prev.customUniversities || []).filter((c) => c.id !== record.id), record];
      return withAnswers(prev, { targetUniversityIds: ids, universityPlans: { ...(prev.universityPlans || {}), [record.id]: plan }, customUniversities: custom }, 'profile');
    });
    notify(t('uni.added', { name: record.name }), 'success');
  };
  const removeUniversity = (id: string) => {
    setProfile((prev) => {
      const plans = { ...(prev.universityPlans || {}) };
      delete plans[id];
      const patch: Partial<ApplicantProfile> = { targetUniversityIds: (prev.targetUniversityIds || []).filter((x) => x !== id), universityPlans: plans };
      if (id.startsWith('w_')) patch.customUniversities = (prev.customUniversities || []).filter((c) => c.id !== id);
      return withAnswers(prev, patch, 'profile');
    });
    notify(t('uni.removed', { name: uniShort(UNIVERSITY_BY_ID.get(id)) || id }), 'info');
  };
  const toggleMyList = (id: string) => ((profile.targetUniversityIds || []).includes(id) ? removeUniversity(id) : addUniversity(id, { year: profile.targetYear }));

  const handleToggleSubtask = (stepId: string, subtaskId: string) => {
    const current = roadmap.find((step) => step.id === stepId)?.subtasks.find((task) => task.id === subtaskId);
    if (!current) return;
    const done = !current.isCompleted;
    saveRoadmapProgress(stepId, subtaskId, done);
    setRoadmap((prev) =>
      prev.map((step) =>
        step.id !== stepId ? step : { ...step, subtasks: step.subtasks.map((task) => (task.id !== subtaskId ? task : { ...task, isCompleted: done })) },
      ),
    );
  };

  const handleExportRoadmap = () => {
    let content = `ПЕРСОНАЛЬНЫЙ МАРШРУТ ПОСТУПЛЕНИЯ В УНИВЕРСИТЕТ\r\n`;
    content += `Платформа: UniRoute\r\n`;
    content += `Кандидат: ${profile.name || 'Абитуриент'} (${profile.grade}, ${profile.schoolType.toUpperCase()})\r\n`;
    content += `GPA: ${profile.gpa} | Язык: IELTS ${profile.ieltsScore || '—'} | SAT: ${profile.satScore || '—'} | ЕНТ: ${profile.untScore || '—'}\r\n`;
    content += `Финансирование: ${profile.budgetTier === 'grant_only' ? 'Только 100% грант' : profile.budgetTier}\r\n`;
    content += `Дата формирования: ${new Date().toLocaleDateString('ru-RU')}\r\n\r\n`;
    content += `========================================================\r\n\r\n`;
    roadmap.forEach((step, idx) => {
      content += `ЭТАП ${idx + 1}: ${step.title.toUpperCase()}\r\n`;
      content += `Срок: ${step.targetDate} [Категория: ${step.category}]\r\n`;
      content += `Описание: ${step.description}\r\n`;
      content += `Рекомендация: ${step.guidanceTip}\r\n`;
      content += `Контрольные действия:\r\n`;
      step.subtasks.forEach((st) => {
        content += `  [${st.isCompleted ? 'X' : ' '}] ${st.title}\r\n`;
      });
      content += `\r\n--------------------------------------------------------\r\n\r\n`;
    });
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.setAttribute('download', `uniroute_plan_${profile.name || 'applicant'}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (SHARE_TOKEN)
    return (
      <Suspense fallback={<LoadingBlock />}>
        <SharedView token={SHARE_TOKEN} />
      </Suspense>
    );

  // Title page / guest flow: the visitor may take the same applicant test before registering.
  if (!currentUser) {
    const guestHeader = (onReset: () => void, overHero = false) => (
      <Header key={overHero ? 'title' : 'test'} currentUser={null} sidebar={sidebar} onOpenAuth={openAuth} onLogout={handleLogout} onReset={onReset} onOpenNewsModal={() => setIsNewsModalOpen(true)} overHero={overHero} />
    );
    const leaveTest = () => {
      setGuestTakingTest(false);
      window.scrollTo({ top: 0 });
    };
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col font-sans overflow-x-clip transition-colors duration-300">
        {guestTakingTest ? (
          <>
            {guestHeader(leaveTest)}
            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
              <Suspense fallback={<LoadingBlock />}>
                <AdmissionTest
                  currentUser={null}
                  profile={profile}
                  completeness={completeness}
                  diagnostic={diagnostic}
                  portfolio={[]}
                  onComplete={setProfile}
                  onPortfolioChange={() => undefined}
                  onExit={leaveTest}
                  onHome={leaveTest}
                  onRegister={() => openAuth('register')}
                />
              </Suspense>
            </main>
          </>
        ) : (
          <>
            {guestHeader(() => window.scrollTo({ top: 0, behavior: 'smooth' }), true)}
            <main className="flex-1">
              <LandingPage
                onStartQuickTest={() => {
                  setGuestTakingTest(true);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onRegister={() => openAuth('register')}
                onLogin={() => openAuth('login')}
              />
            </main>
          </>
        )}
        <Deferred when={isAuthModalOpen}>
          <AuthModal isOpen={isAuthModalOpen} initialMode={authMode} onClose={() => setIsAuthModalOpen(false)} onSuccess={handleAuthSuccess} />
        </Deferred>
        <Deferred when={isNewsModalOpen}>
          <NewsModal isOpen={isNewsModalOpen} onClose={() => setIsNewsModalOpen(false)} profile={profile} />
        </Deferred>
      </div>
    );
  }

  const admissionTest = (initialPhase: 'test' | 'result') => (
    <AdmissionTest
      currentUser={currentUser}
      profile={profile}
      completeness={completeness}
      diagnostic={diagnostic}
      portfolio={portfolioItems}
      initialPhase={initialPhase}
      onComplete={setProfile}
      onPortfolioChange={setPortfolioItems}
      onExit={() => navigate({ section: 'home' })}
      onHome={() => navigate({ section: 'home' })}
      onNavigate={navigate}
    />
  );

  const renderSection = () => {
    // Safety net for states reached without navigate() (e.g. a reset): no test — the test.
    if (!testPassed && needsTest({ section, flow: flow ?? undefined }, goalCfg.usesTest)) return admissionTest('test');
    switch (section) {
      case 'home':
        return (
          <HomeSection
            user={currentUser}
            profile={effectiveProfile}
            completeness={completeness}
            diagnostic={diagnostic}
            next={next}
            grants={{ withGrant: grantUniversities.filter((u) => u.hasFullGrantOrScholarship).length, total: grantUniversities.length }}
            universities={myUniversities}
            deadlines={deadlineItems}
            tasks={tasksStore.tasks}
            portfolioCount={activePortfolioCount}
            essay={planner.planner.essay}
            favoriteOlympiads={planner.planner.favoriteOlympiadIds.length}
            onNavigate={navigate}
            onOpenEssay={openEssay}
            onPickGoal={pickGoal}
            onRoleChange={setRole}
          />
        );

      case 'route':
        return (
          <RouteSection
            profile={profile}
            effectiveProfile={effectiveProfile}
            planner={planner}
            tasks={tasksStore}
            docsProgress={docsProgress}
            initialTab={subTab}
            onSaveProfile={(patch) => saveProfile(patch, 'profile', true)}
            onPickGoal={pickGoal}
            onNavigate={navigate}
            onAddUniversity={() => setIsAddUniOpen(true)}
            onAddUniversityId={(id) => addUniversity(id, { year: profile.targetYear })}
            onRemoveUniversity={removeUniversity}
          />
        );

      case 'news':
        return (
          <div className="space-y-6">
            <SectionHeader kicker={t('nav.section.news')} title={t('news.title')} subtitle={t('news.subtitle')} />
            <NewsModal variant="page" isOpen onClose={() => navigate({ section: 'home' })} profile={profile} planner={planner} deadlines={showPlanBadges ? deadlineItems : []} />
          </div>
        );

      case 'languages':
        return <LanguagesSection profile={profile} planner={planner} tasks={tasksStore} initialTab={subTab as LanguagesTab | undefined} onSaveProfile={(patch) => saveProfile(patch)} />;

      case 'programs':
        return <ProgramsSection profile={profile} planner={planner} initialTab={subTab as ProgramsTab | undefined} />;

      case 'graduate':
        return <GraduateSection profile={profile} planner={planner} initialTab={subTab as GraduateTab | undefined} onSaveProfile={(patch) => saveProfile(patch, 'profile', true)} />;

      case 'family':
        return (
          <FamilySection
            profile={profile}
            planner={planner}
            universities={myUniversities}
            deadlines={showPlanBadges ? deadlineItems : []}
            tasks={tasksStore}
            docsProgress={docsProgress}
            initialTab={subTab as FamilyTab | undefined}
          />
        );

      case 'profile':
        if (flow === 'test' || flow === 'result') return admissionTest(flow);
        if (flow === 'fill') {
          return (
            <ProfileWizard
              mode="fill"
              profile={profile}
              completeness={completeness}
              portfolio={portfolioItems}
              onSave={(patch) => saveProfile(patch)}
              onPortfolioChange={setPortfolioItems}
              onFinish={() => navigate({ section: 'profile' })}
              onExit={() => navigate({ section: 'profile' })}
            />
          );
        }
        return (
          <ProfileSection
            user={currentUser}
            profile={profile}
            effectiveProfile={effectiveProfile}
            completeness={completeness}
            portfolio={portfolioItems}
            documents={documents}
            docsProgress={docsProgress}
            focusBlock={focusBlock}
            onSave={(patch) => saveProfile(patch)}
            onPortfolioChange={setPortfolioItems}
            onNavigate={navigate}
            onAddUniversity={() => setIsAddUniOpen(true)}
            onRemoveUniversity={removeUniversity}
            onOpenPortfolioAI={() => setIsPortfolioModalOpen(true)}
            onOpenOlympiads={() => setIsOlympiadsModalOpen(true)}
          />
        );

      case 'universities':
        return (
          <UniversitiesSection
            profile={profile}
            myUniversities={myUniversities}
            tab={uniTab}
            onTabChange={setUniTab}
            onAdd={() => setIsAddUniOpen(true)}
            onRemove={removeUniversity}
            onNavigate={navigate}
            pick={
              <Suspense fallback={<LoadingBlock />}>
                <Step4Recommendations
                  universities={matchedUniversities}
                  profile={effectiveProfile}
                  selectedForCompare={selectedForCompare}
                  onToggleCompare={toggleMyList}
                  onNext={() => setUniTab('compare')}
                  onBack={() => setUniTab('list')}
                  onAddOwn={() => setIsAddUniOpen(true)}
                />
              </Suspense>
            }
            compare={
              <Suspense fallback={<LoadingBlock />}>
                <Step5Comparison
                  allUniversities={matchedUniversities}
                  selectedIds={selectedForCompare}
                  onToggleUni={removeUniversity}
                  onAddUniversity={() => setIsAddUniOpen(true)}
                  onPick={() => setUniTab('pick')}
                  onNext={() => navigate({ section: 'analysis' })}
                  onBack={() => setUniTab('pick')}
                  profile={effectiveProfile}
                  isAuthenticated
                />
              </Suspense>
            }
          />
        );

      case 'analysis':
        return (
          <AnalysisSection
            profile={profile}
            effectiveProfile={effectiveProfile}
            completeness={completeness}
            portfolioCount={activePortfolioCount}
            documents={documents}
            docs={docsProgress}
            universities={myUniversities}
            tab={analysisTab}
            onTabChange={setAnalysisTab}
            onNavigate={navigate}
            onAddUniversity={() => setIsAddUniOpen(true)}
            onRemoveUniversity={removeUniversity}
            onCompare={() => navigate({ section: 'universities', sub: 'compare' })}
            onOpenTasks={() => navigate({ section: 'tasks' })}
            onOpenDeadlines={() => navigate({ section: 'deadlines' })}
            readiness={
              <Suspense fallback={<LoadingBlock />}>
                <Step3Diagnostic embedded profile={effectiveProfile} diagnostic={diagnostic} onNext={() => setAnalysisTab('plan')} onBack={() => setAnalysisTab('universities')} />
              </Suspense>
            }
            plan={
              <Suspense fallback={<LoadingBlock />}>
                <Step6Roadmap
                  embedded
                  roadmap={roadmap}
                  profile={effectiveProfile}
                  onToggleSubtask={handleToggleSubtask}
                  onNext={() => setAnalysisTab('next')}
                  onBack={() => setAnalysisTab('universities')}
                  onExportRoadmap={handleExportRoadmap}
                  onOpenEmailModal={() => setIsEmailModalOpen(true)}
                />
              </Suspense>
            }
            nextAction={
              <Suspense fallback={<LoadingBlock />}>
                <Step7NextAction
                  embedded
                  currentStepData={nextAction}
                  activeRoadmapStep={activeRoadmapStep}
                  onToggleSubtask={handleToggleSubtask}
                  onBack={() => setAnalysisTab('plan')}
                  onRestart={() => navigate({ section: 'home' })}
                  onOpenEssayModal={openEssay}
                  onOpenCalendarModal={() => navigate({ section: 'deadlines' })}
                  onOpenEmailModal={() => setIsEmailModalOpen(true)}
                />
              </Suspense>
            }
          />
        );

      case 'deadlines':
        return (
          <DeadlinesSection
            profile={effectiveProfile}
            universities={myUniversities}
            planner={planner}
            tasks={tasksStore}
            onNavigate={navigate}
            onAddUniversity={() => setIsAddUniOpen(true)}
            onOpenCalendar={() => setIsCalendarModalOpen(true)}
          />
        );

      case 'tasks':
        return (
          <TasksSection
            profile={effectiveProfile}
            universities={myUniversities}
            planner={planner}
            tasks={tasksStore}
            onNavigate={navigate}
            onOpenEssay={openEssay}
          />
        );

      case 'olympiads':
        return (
          <div className="space-y-6">
            <SectionHeader kicker={t('nav.section.olympiads')} title={t('olympiads.page.title')} subtitle={t('olympiads.page.subtitle')} />
            <OlympiadsModal
              variant="page"
              isOpen
              onClose={() => navigate({ section: 'home' })}
              isAuthenticated
              onOpenAuth={() => openAuth('login')}
              profile={effectiveProfile}
              favoriteIds={planner.planner.favoriteOlympiadIds}
              onToggleFavorite={planner.toggleFavorite}
              tasks={tasksStore.tasks}
              onCreateTask={tasksStore.create}
              onOpenTasks={() => navigate({ section: 'tasks' })}
              onOpenDeadlines={() => navigate({ section: 'deadlines' })}
              onAddToPortfolio={(draft) => {
                setPortfolioDraft(draft);
                navigate({ section: 'portfolio', sub: 'entries' });
              }}
            />
          </div>
        );

      case 'portfolio':
        return (
          <PortfolioSection
            profile={profile}
            effectiveProfile={effectiveProfile}
            universities={myUniversities}
            items={portfolioItems}
            documents={documents}
            tasks={tasksStore}
            initialTab={portfolioTab}
            onAddItem={setPortfolioDraft}
            onNavigate={navigate}
            onAddUniversity={() => setIsAddUniOpen(true)}
            entries={
              <Suspense fallback={<LoadingBlock />}>
                <PortfolioModal
                  variant="page"
                  isOpen
                  onClose={() => navigate({ section: 'home' })}
                  isAuthenticated
                  onOpenAuth={() => openAuth('login')}
                  profile={profile}
                  selectedForCompare={selectedForCompare}
                  draft={isPortfolioModalOpen ? null : portfolioDraft}
                  onDraftConsumed={() => setPortfolioDraft(null)}
                  onItemsChange={setPortfolioItems}
                />
              </Suspense>
            }
          />
        );

      case 'grants':
        return (
          <GrantsSection
            profile={effectiveProfile}
            completeness={completeness}
            documents={documents}
            portfolioCount={activePortfolioCount}
            universities={grantUniversities}
            ownList={myUniversities.length > 0}
            onNavigate={navigate}
            onAddUniversity={() => setIsAddUniOpen(true)}
          />
        );

      case 'documents':
        return (
          <div className="space-y-6">
            <SectionHeader
              kicker={t('nav.section.documents')}
              title={t('documents.title')}
              subtitle={t('documents.subtitle')}
              aside={
                <button type="button" onClick={openEssay} className="ar-btn ar-btn-ghost text-xs">
                  <FileText className="w-3.5 h-3.5" /> {t('header.essay')}
                </button>
              }
            />
            <DocumentsModal
              variant="page"
              isOpen
              onClose={() => navigate({ section: 'home' })}
              isAuthenticated
              onOpenAuth={() => openAuth('login')}
              profile={profile}
              onProgressChange={setDocsProgress}
              onFilesChange={setDocuments}
            />
          </div>
        );

      case 'settings':
        return (
          <SettingsSection
            user={currentUser}
            profile={profile}
            onSave={(patch) => saveProfile(patch)}
            onRetakeTest={() => navigate({ section: 'profile', flow: 'test' })}
            onReset={handleReset}
            onLogout={handleLogout}
            onUserChange={setCurrentUser}
          />
        );

      case 'admin':
        return <AdminSection user={currentUser} />;
    }
  };

  return (
    <div className="ar-has-tabbar min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col font-sans overflow-x-clip transition-colors duration-300">
      <Header
        currentUser={currentUser}
        sidebar={sidebar}
        onOpenAuth={openAuth}
        onLogout={handleLogout}
        onReset={handleReset}
        onOpenNewsModal={() => setIsNewsModalOpen(true)}
        section={section}
        onNavigate={navigate}
        badges={{ profile: completeness.percent, urgentDeadlines, openTasks }}
        testPassed={testPassed}
        onOpenEssay={openEssay}
        goal={knownGoal}
      />

      <div className="ar-shell flex-1 flex flex-col min-w-0" data-sidebar={sidebar.docked && sidebar.open ? 'docked' : undefined}>
        <main key={navKey} className="ar-page flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <Suspense fallback={<LoadingBlock />}>{renderSection()}</Suspense>
        </main>

        <footer className="border-t border-[var(--line)] py-6 mt-10 text-xs text-slate-500 dark:text-zinc-400">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
            <BrandLogo size="sm" tagline={t('header.tagline')} />
            <p className="text-center sm:text-right">
              © {new Date().getFullYear()} UniRoute · {currentUser.gmail}
            </p>
          </div>
        </footer>
      </div>

      <Deferred when={isAddUniOpen}>
        <AddUniversityDialog
          open={isAddUniOpen}
          onClose={() => setIsAddUniOpen(false)}
          existingIds={profile.targetUniversityIds || []}
          defaultYear={profile.targetYear}
          defaultKind={profile.targetTrack === 'college' || profile.targetTrack === 'school' ? profile.targetTrack : 'all'}
          onAdd={addUniversity}
          onAddWorld={addWorldUniversity}
        />
      </Deferred>

      <Deferred when={isEssayModalOpen}>
        <EssayArchitectModal
          isOpen={isEssayModalOpen}
          onClose={() => setIsEssayModalOpen(false)}
          profile={profile}
          universities={myUniversities}
          portfolio={portfolioItems}
          initialDraft={planner.planner.essay}
          onSaveDraft={planner.saveEssay}
        />
      </Deferred>

      <Deferred when={isCalendarModalOpen}>
        <DeadlineCalendarModal isOpen={isCalendarModalOpen} onClose={() => setIsCalendarModalOpen(false)} />
      </Deferred>

      <Deferred when={isAuthModalOpen}>
        <AuthModal isOpen={isAuthModalOpen} initialMode={authMode} onClose={() => setIsAuthModalOpen(false)} onSuccess={handleAuthSuccess} />
      </Deferred>

      <Deferred when={isEmailModalOpen}>
        <EmailDeliveryModal
          isOpen={isEmailModalOpen}
          onClose={() => setIsEmailModalOpen(false)}
          userEmail={currentUser.gmail || ''}
          studentName={profile.name || `${currentUser.firstName} ${currentUser.lastName}`}
          readinessScore={diagnostic.readiness.overall}
          roadmap={roadmap}
          matchedUnis={matchedUniversities}
        />
      </Deferred>

      <Deferred when={isNewsModalOpen}>
        <NewsModal isOpen={isNewsModalOpen} onClose={() => setIsNewsModalOpen(false)} profile={profile} planner={planner} deadlines={showPlanBadges ? deadlineItems : []} />
      </Deferred>

      {/* Portfolio AI evaluation (entries themselves are edited inside «Мой профиль») */}
      <Deferred when={isPortfolioModalOpen}>
        <PortfolioModal
          isOpen={isPortfolioModalOpen}
          onClose={() => setIsPortfolioModalOpen(false)}
          isAuthenticated
          onOpenAuth={() => openAuth('login')}
          profile={profile}
          selectedForCompare={selectedForCompare}
          draft={isPortfolioModalOpen ? portfolioDraft : null}
          onDraftConsumed={() => setPortfolioDraft(null)}
          onItemsChange={setPortfolioItems}
        />
      </Deferred>

      {/* Olympiad catalogue: «add to portfolio» opens the portfolio with the form prefilled */}
      <Deferred when={isOlympiadsModalOpen}>
        <OlympiadsModal
          isOpen={isOlympiadsModalOpen}
          onClose={() => setIsOlympiadsModalOpen(false)}
          isAuthenticated
          onOpenAuth={() => openAuth('login')}
          profile={profile}
          favoriteIds={planner.planner.favoriteOlympiadIds}
          onToggleFavorite={planner.toggleFavorite}
          tasks={tasksStore.tasks}
          onCreateTask={tasksStore.create}
          onOpenTasks={() => {
            setIsOlympiadsModalOpen(false);
            navigate({ section: 'tasks' });
          }}
          onOpenDeadlines={() => {
            setIsOlympiadsModalOpen(false);
            navigate({ section: 'deadlines' });
          }}
          onAddToPortfolio={(draft) => {
            setPortfolioDraft(draft);
            setIsOlympiadsModalOpen(false);
            setIsPortfolioModalOpen(true);
          }}
        />
      </Deferred>

      <Suspense fallback={null}>
        <AIAssistantWidget profile={profile} isAuthenticated />
      </Suspense>
    </div>
  );
}

export default App;
