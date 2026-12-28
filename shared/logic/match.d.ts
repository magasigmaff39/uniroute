import type { ApplicantProfile, University, FitTier } from '../../src/types/index';

export interface PickedUniversity {
  id: string;
  name: string;
  shortName: string;
  fit: number;
  probability: number;
  tier: FitTier;
  reasons: string[];
}

export declare function scoreUniversityFit(profile: ApplicantProfile, uni: University): number;
/** Uncapped fit used for ranking. */
export declare function rawFit(profile: ApplicantProfile, uni: University): number;
/** 2 — the institution names the profession or the sphere among its main programmes, 1 — only the broad major matches, 0 — nothing. */
export declare function directionFit(profile: Pick<ApplicantProfile, 'targetMajors' | 'targetSpheres' | 'targetProfessions'>, uni: University): 0 | 1 | 2;
/** Whether the institution teaches what the applicant wants to study (a school teaches everything). */
export declare function teachesDirection(profile: Pick<ApplicantProfile, 'targetMajors' | 'targetSpheres' | 'targetProfessions'>, uni: University): boolean;
export declare function fitReasons(profile: ApplicantProfile, uni: University): string[];
export declare function pickTargetUniversities(profile: ApplicantProfile | null, universities: University[], opts?: { limit?: number }): PickedUniversity[];
