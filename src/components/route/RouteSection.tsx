// «Мой путь»: the applicant's own route to the next level of education — the stages from where they are now,
// the decisions behind it (and what changes when one changes), the applications and the checking of facts.
import React, { useMemo, useState } from 'react';
import type { AdmissionAnswer, ApplicantProfile, ApplicationRecord, NavTarget, PracticeAttempt, RouteCustomStep, RouteDecisionId, RouteState, StudyGoal } from '../../types';
import type { Planner } from '../../hooks/usePlanner';
import type { TasksStore } from '../../hooks/useTasks';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { SectionHeader, SectionTabs } from '../cabinet/ui';
import { buildRoute, decisionValue, patchFor, STEP_GOAL, type PlannedTask, type RouteView } from '../../utils/route';
import { PathTab } from './PathTab';
import { DecisionsTab } from './DecisionsTab';
import { ApplicationsTab } from './ApplicationsTab';
import { CheckTab } from './CheckTab';
import { PracticeTab } from './PracticeTab';

export type RouteTab = 'path' | 'decisions' | 'applications' | 'practice' | 'check';
const TABS: RouteTab[] = ['path', 'decisions', 'applications', 'practice', 'check'];
const TAB_KEY = 'admitroute_route_tab';

/** Everything the tabs need: the computed route and the ways to change it. */
export interface RouteActions {
  view: RouteView;
  profile: ApplicantProfile;
  route: RouteState;
  docs: { required: number; uploadedRequired: number; percent: number } | null;
  tasks: TasksStore;
  /** Changes a decision, keeps the previous value in the history and rebuilds the cabinet when the goal changes */
  decide: (decision: RouteDecisionId, value: string) => void;
  setBackups: (ids: string[]) => void;
  updateApplication: (id: string, patch: Partial<ApplicationRecord>) => void;
  addAnswer: (answer: Omit<AdmissionAnswer, 'id' | 'createdAt'>) => void;
  updateAnswer: (id: string, patch: Partial<AdmissionAnswer>) => void;
  removeAnswer: (id: string) => void;
  setNote: (key: string, text: string) => void;
  /** The applicant's own plan: add, edit, reorder and remove steps */
  setCustomSteps: (fn: (steps: RouteCustomStep[]) => RouteCustomStep[]) => void;
  /** Attempts at an official practice test (empty list removes the log) */
  logPractice: (testId: string, attempts: PracticeAttempt[]) => void;
  createTasks: (tasks: PlannedTask[]) => Promise<void>;
  addUniversity: (id: string) => void;
  openAddUniversity: () => void;
  removeUniversity: (id: string) => void;
  navigate: (target: NavTarget) => void;
  openTab: (tab: RouteTab, focus?: string) => void;
  focus?: string;
}

interface RouteSectionProps {
  profile: ApplicantProfile;
  effectiveProfile: ApplicantProfile;
  planner: Planner;
  tasks: TasksStore;
  docsProgress: { required: number; uploadedRequired: number; percent: number } | null;
  initialTab?: string;
  onSaveProfile: (patch: Partial<ApplicantProfile>) => void;
  onPickGoal: (goal: StudyGoal) => void;
  onNavigate: (target: NavTarget) => void;
  onAddUniversity: () => void;
  onAddUniversityId: (id: string) => void;
  onRemoveUniversity: (id: string) => void;
}

const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function readTab(initial?: string): RouteTab {
  if (initial && TABS.includes(initial as RouteTab)) return initial as RouteTab;
  try {
    const saved = sessionStorage.getItem(TAB_KEY);
    if (saved && TABS.includes(saved as RouteTab)) return saved as RouteTab;
  } catch {
    /* storage unavailable: start on the route itself */
  }
  return 'path';
}

export const RouteSection: React.FC<RouteSectionProps> = ({ profile, effectiveProfile, planner, tasks, docsProgress, initialTab, onSaveProfile, onPickGoal, onNavigate, onAddUniversity, onAddUniversityId, onRemoveUniversity }) => {
  const { t } = useI18n();
  const { notify } = useToast();
  const [tab, setTab] = useState<RouteTab>(() => readTab(initialTab));
  const [focus, setFocus] = useState<string | undefined>(undefined);
  const route = useMemo(() => planner.planner.route || {}, [planner.planner.route]);
  const view = useMemo(() => buildRoute({ profile: effectiveProfile, route, docs: docsProgress }), [effectiveProfile, route, docsProgress]);

  const openTab = (next: RouteTab, nextFocus?: string) => {
    setTab(next);
    setFocus(nextFocus);
    try {
      sessionStorage.setItem(TAB_KEY, next);
    } catch {
      /* ignore */
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const decide = (decision: RouteDecisionId, value: string) => {
    const from = decisionValue(decision, profile, route);
    const patch = patchFor(decision, value);
    if (Object.keys(patch.profile).length) onSaveProfile(patch.profile);
    planner.updateRoute((r) => ({
      ...r,
      ...patch.route,
      history: from === value ? r.history || [] : [{ id: uid('rc'), decision, from, to: value, at: new Date().toISOString() }, ...(r.history || [])].slice(0, 100),
    }));
    const goal = decision === 'step' ? STEP_GOAL[value as keyof typeof STEP_GOAL] : undefined;
    if (goal && goal !== (profile.studyGoal || 'bachelor')) onPickGoal(goal);
    else notify(t('route.saved'), 'success');
  };

  const actions: RouteActions = {
    view,
    profile: effectiveProfile,
    route,
    docs: docsProgress,
    tasks,
    decide,
    setBackups: (ids) => planner.updateRoute((r) => ({ ...r, backupIds: ids })),
    updateApplication: (id, patch) =>
      planner.updateRoute((r) => {
        const prev = r.applications?.[id] || { status: 'planning', channel: 'unknown', updatedAt: '' };
        return { ...r, applications: { ...(r.applications || {}), [id]: { ...prev, ...patch, updatedAt: new Date().toISOString() } } };
      }),
    addAnswer: (answer) => {
      planner.updateRoute((r) => ({ ...r, answers: [{ ...answer, id: uid('ans'), createdAt: new Date().toISOString() }, ...(r.answers || [])].slice(0, 300) }));
      notify(t('route.check.saved'), 'success');
    },
    updateAnswer: (id, patch) => planner.updateRoute((r) => ({ ...r, answers: (r.answers || []).map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
    removeAnswer: (id) => planner.updateRoute((r) => ({ ...r, answers: (r.answers || []).filter((a) => a.id !== id) })),
    setNote: (key, text) => planner.updateRoute((r) => ({ ...r, notes: { ...(r.notes || {}), [key]: text } })),
    setCustomSteps: (fn) => planner.updateRoute((r) => ({ ...r, customSteps: fn(r.customSteps || []) })),
    logPractice: (testId, attempts) =>
      planner.updateRoute((r) => {
        const practice = { ...(r.practice || {}) };
        if (attempts.length) practice[testId] = attempts;
        else delete practice[testId];
        return { ...r, practice };
      }),
    createTasks: async (items) => {
      await tasks.bulkCreate(items);
      notify(t('route.prep.toast', { n: items.length }), 'success');
    },
    addUniversity: onAddUniversityId,
    openAddUniversity: onAddUniversity,
    removeUniversity: onRemoveUniversity,
    navigate: onNavigate,
    openTab,
    focus,
  };

  const stepTitle = t(`route.step.${view.step}`);
  return (
    <div className="space-y-5 py-2 sm:py-4">
      <SectionHeader kicker={t('nav.section.route')} title={t('route.title', { step: stepTitle })} subtitle={t('route.subtitle')} />
      <SectionTabs<RouteTab>
        value={tab}
        onChange={(next) => openTab(next)}
        items={[
          { id: 'path', label: t('route.tab.path') },
          { id: 'decisions', label: t('route.tab.decisions') },
          { id: 'applications', label: view.list.items.length ? `${t('route.tab.applications')} (${view.list.items.length})` : t('route.tab.applications') },
          { id: 'practice', label: t('route.tab.practice') },
          { id: 'check', label: t('route.tab.check') },
        ]}
      />
      <div key={tab} className="animate-fadeIn">
        {tab === 'path' && <PathTab {...actions} />}
        {tab === 'decisions' && <DecisionsTab {...actions} />}
        {tab === 'applications' && <ApplicationsTab {...actions} />}
        {tab === 'practice' && <PracticeTab {...actions} />}
        {tab === 'check' && <CheckTab {...actions} />}
      </div>
    </div>
  );
};

export default RouteSection;
