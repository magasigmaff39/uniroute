import type { ApplicantProfile, LanguagePlan, StudyGoal, TargetRegion } from '../../src/types';
import type { Program, ProgramType } from '../data/programs';

export interface ProgramPick {
  program: Program;
  fit: number;
  reasons: { key: string; vars?: Record<string, string | number> }[];
  deadline: string | null;
}

export type GradeScale = 'us4' | 'kz100' | 'kz5' | 'de' | 'pct';
export type CreditSystem = 'ects' | 'kz_new' | 'kz_old' | 'us';

export declare const COUNTRY_REGION: Record<string, TargetRegion | null>;
export declare function goalOf(profile: Partial<ApplicantProfile> | null | undefined): StudyGoal;
export declare function recommendPrograms(
  profile: (Partial<ApplicantProfile> & { languagePlan?: LanguagePlan | null }) | null,
  opts?: { goal?: StudyGoal; limit?: number; types?: ProgramType[] | null; programs?: Program[]; now?: Date },
): ProgramPick[];
export declare const GRADE_SCALES: GradeScale[];
export declare function toGpa4(value: number | string, scale: GradeScale): number | null;
export declare const CREDIT_SYSTEMS: Record<CreditSystem, number>;
export declare function creditsToEcts(credits: number | string, system: CreditSystem): number;
export declare function prerequisiteCoverage<T extends { requiredEcts: number | string; credits: number | string; system?: CreditSystem }>(
  rows: T[],
): { rows: (T & { have: number; required: number; missing: number; ok: boolean })[]; percent: number; missingAreas: number };
export declare function fundingBalance(p: { tuition?: number; waiverPct?: number; stipend?: number; months?: number; living?: number }): {
  tuitionPaid: number;
  income: number;
  living: number;
  cost: number;
  balance: number;
  coverage: number;
};
