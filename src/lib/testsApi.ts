// «Тест по предметам» — the client side of /api/tests. Questions arrive without answers; the server scores.
import { request } from './api';

export interface TestQuestion {
  id: string;
  subject: string;
  topic: string;
  difficulty: 1 | 2 | 3;
  text: string;
  options: string[];
}

export interface StartedTest {
  sessionId: string;
  expiresAt: string;
  subjects: string[];
  questions: TestQuestion[];
}

export interface SubjectScore {
  subject: string;
  correct: number;
  total: number;
  percent: number;
  weightedPercent: number;
}

export interface TopicScore {
  subject: string;
  topic: string;
  correct: number;
  total: number;
  percent: number;
}

export type Recommendation =
  | { kind: 'weak_topic'; subject: string; topic: string; percent: number; persistent: boolean; priority: 'high' }
  | { kind: 'subject_down' | 'subject_up'; subject: string; delta: number; priority: 'high' | 'low' }
  | { kind: 'strong_topic'; subject: string; topic: string; percent: number; priority: 'low' }
  | { kind: 'ready_harder'; priority: 'low' };

export interface ReviewItem {
  qid: string;
  subject: string;
  topic: string;
  difficulty: 1 | 2 | 3;
  correct: boolean;
  skipped?: boolean;
  missing?: boolean;
  text?: string;
  yourAnswer?: string | null;
  rightAnswer?: string;
  explanation?: string;
}

export interface TestResult {
  id: string;
  at: string;
  subjects: string[];
  score: number;
  total: number;
  answered: number;
  percent: number;
  weightedPercent: number;
  durationSec: number;
  perSubject: SubjectScore[];
  perTopic: TopicScore[];
  recommendations: Recommendation[];
  previousId: string | null;
  review: ReviewItem[];
}

export type TestResultSummary = Pick<TestResult, 'id' | 'at' | 'subjects' | 'score' | 'total' | 'percent' | 'weightedPercent' | 'perSubject' | 'durationSec'>;

export const testsApi = {
  start: (subjects: string[]) => request<StartedTest>('/tests/start', { method: 'POST', body: { subjects } }),
  submit: (sessionId: string, answers: Record<string, number>, durationSec: number) => request<TestResult>(`/tests/${sessionId}/submit`, { method: 'POST', body: { answers, durationSec } }),
  results: () => request<TestResultSummary[]>('/tests/results'),
  result: (id: string) => request<TestResult>(`/tests/results/${id}`),
};
