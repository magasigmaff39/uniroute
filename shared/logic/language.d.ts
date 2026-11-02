import type { Destination, HousingType } from '../data/languages';

export interface StudyPlanResult {
  language: string;
  fromIndex: number;
  toIndex: number;
  fromLevel: string;
  targetLevel: string;
  factor: number;
  hours: number;
  hoursPerWeek: number;
  weeks: number;
  months: number;
  reached: boolean;
}

export interface PackageBudgetResult {
  destination: Destination;
  weeks: number;
  intensity: 20 | 30;
  housing: HousingType;
  housingFallback: boolean;
  lines: { course: number; housing: number; registration: number; insurance: number; visa: number; flight: number };
  total: number;
  perWeek: number;
}

export interface PlacementQuestion {
  id: string;
  level: string;
  answer: number;
}

export declare function cefrIndex(level: string | undefined | null): number;
export declare function cefrFromIndex(index: number): string;
export declare function hoursAt(index: number): number;
export declare function examToIndex(examId: string, score: number | string): number | null;
export declare function indexToExamScore(examId: string, index: number): number | string | null;
export declare function studyPlan(p: { language?: string; fromLevel: string; toIndex?: number; exam?: string; target?: number | string; hoursPerWeek?: number }): StudyPlanResult;
export declare function packageBudget(p: { destinationId: string; weeks?: number; intensity?: number; housing?: HousingType; withFlight?: boolean }): PackageBudgetResult | null;
export declare function scorePlacement(questions: PlacementQuestion[], answers: Record<string, number>): { level: string; right: number; total: number; perLevel: Record<string, { right: number; total: number }> };
