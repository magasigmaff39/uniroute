// Role-based cabinet: the study goal chosen on the first visit decides the menu order, the hub section, the
// key tests and documents, and whether the bachelor's applicant test is the entry point. Switching the goal
// keeps every answer — a 9th-grader's summer language school becomes a bachelor's application and, years
// later, a master's one in the same account.
import { BookOpen, Briefcase, GraduationCap, Languages, Microscope, Plane, School, Wrench, type LucideIcon } from 'lucide-react';
import type { AppSection, NavTarget, StudyGoal, TargetTrack } from '../types';

export interface GoalConfig {
  id: StudyGoal;
  icon: LucideIcon;
  /** The older track field the bachelor's engine reads */
  track: TargetTrack;
  /** Sections of this goal, in order; the ones outside `main` wait under «Ещё» */
  menu: AppSection[];
  /**
   * The short menu a person sees at once — where they are, what to do next, where to apply, papers and dates.
   * Everything else is one press away under «Ещё»: the survey showed that eighteen items in a row left people
   * not knowing where to start.
   */
  main: AppSection[];
  /** Where the home page sends the applicant first */
  hub: NavTarget;
  /** Whether the bachelor's applicant test is the entry point of this goal */
  usesTest: boolean;
}

export const GOALS: GoalConfig[] = [
  { id: 'language', icon: Languages, track: 'university', menu: ['home', 'route', 'languages', 'programs', 'documents', 'news'], main: ['home', 'route', 'languages', 'programs', 'documents', 'deadlines'], hub: { section: 'languages' }, usesTest: false },
  { id: 'school', icon: School, track: 'school', menu: ['home', 'route', 'profile', 'universities', 'programs', 'olympiads', 'documents', 'news'], main: ['home', 'route', 'profile', 'universities', 'documents', 'deadlines'], hub: { section: 'universities', sub: 'pick' }, usesTest: true },
  { id: 'college', icon: Wrench, track: 'college', menu: ['home', 'route', 'profile', 'universities', 'programs', 'grants', 'documents', 'news'], main: ['home', 'route', 'profile', 'universities', 'grants', 'documents', 'deadlines'], hub: { section: 'universities', sub: 'pick' }, usesTest: true },
  { id: 'bachelor', icon: GraduationCap, track: 'university', menu: ['home', 'route', 'profile', 'portfolio', 'universities', 'analysis', 'grants', 'documents', 'news'], main: ['home', 'route', 'profile', 'universities', 'grants', 'documents', 'deadlines'], hub: { section: 'universities', sub: 'pick' }, usesTest: true },
  { id: 'master', icon: BookOpen, track: 'university', menu: ['home', 'route', 'graduate', 'languages', 'programs', 'documents', 'news'], main: ['home', 'route', 'graduate', 'documents', 'deadlines'], hub: { section: 'graduate' }, usesTest: false },
  { id: 'phd', icon: Microscope, track: 'university', menu: ['home', 'route', 'graduate', 'programs', 'documents', 'news'], main: ['home', 'route', 'graduate', 'documents', 'deadlines'], hub: { section: 'graduate', sub: 'phd' }, usesTest: false },
  { id: 'mba', icon: Briefcase, track: 'university', menu: ['home', 'route', 'graduate', 'programs', 'documents', 'news'], main: ['home', 'route', 'graduate', 'documents', 'deadlines'], hub: { section: 'graduate' }, usesTest: false },
  { id: 'short', icon: Plane, track: 'university', menu: ['home', 'route', 'programs', 'languages', 'documents', 'news'], main: ['home', 'route', 'programs', 'documents', 'deadlines'], hub: { section: 'programs' }, usesTest: false },
];

export const GOAL_BY_ID = new Map(GOALS.map((g) => [g.id, g]));

/** Bachelor's when the applicant has not chosen yet (the behaviour of the cabinet before goals existed). */
export const goalConfig = (goal: StudyGoal | undefined): GoalConfig => GOAL_BY_ID.get(goal || 'bachelor') || GOALS[3];

/** Sections that never wait for the bachelor's applicant test. */
export const ALWAYS_OPEN: AppSection[] = ['home', 'news', 'settings', 'languages', 'programs', 'graduate', 'family', 'admin'];

/** Sections that also open without the test when the goal does not use it. */
export const OPEN_FOR_NON_TEST_GOALS: AppSection[] = ['route', 'documents', 'deadlines', 'tasks', 'profile'];

/** Every section that can appear in the menu, in the order of «Другие разделы». */
export const ALL_SECTIONS: AppSection[] = ['home', 'route', 'profile', 'portfolio', 'universities', 'analysis', 'grants', 'graduate', 'languages', 'programs', 'olympiads', 'documents', 'news'];

/** Preparation tools shown for every goal. */
export const TOOL_SECTIONS: AppSection[] = ['deadlines', 'tasks', 'family'];
