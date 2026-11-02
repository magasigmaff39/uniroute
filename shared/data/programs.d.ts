import type { IntendedMajor, StudyGoal } from '../../src/types';

export type ProgramType =
  | 'language_school'
  | 'exam_camp'
  | 'uni_language'
  | 'foundation'
  | 'summer_school'
  | 'research'
  | 'exchange'
  | 'school_abroad'
  | 'internship'
  | 'cultural'
  | 'volunteering'
  | 'online'
  | 'vocational'
  | 'postgrad_cert';

/** full — everything paid by the programme; stipend — the participant is paid; partial — aid available. */
export type ProgramFunding = 'full' | 'stipend' | 'partial' | 'free' | 'paid';
export type TripGoal = 'short' | 'exam' | 'long' | 'foundation';

export interface Program {
  id: string;
  type: ProgramType;
  name: string;
  organizer: string;
  /** destination ids from shared/data/languages.js; empty = worldwide / online */
  countries: string[];
  language: string | null;
  audience: 'school' | 'student' | 'graduate' | 'any';
  ages: [number, number | null] | null;
  grades?: number[];
  duration: string;
  weeks: [number, number];
  intensity?: [number, number];
  housing?: string[];
  cost: string;
  funding: ProgramFunding;
  deadline: string;
  online: boolean;
  url: string;
  majors?: IntendedMajor[];
  eligibility?: string;
  /** Open only to some countries or universities — see `eligibility` */
  restricted?: boolean;
  description: string;
  tips: string;
}

export declare const PROGRAM_TYPES: Record<ProgramType, { label: string; goals: StudyGoal[] }>;
export declare const TRIP_GOALS: Record<TripGoal, ProgramType[]>;
export declare const PROGRAM_DATABASE: Program[];
export declare const PROGRAM_BY_ID: Map<string, Program>;
export declare const PROGRAM_COUNTS: { total: number; byType: Record<ProgramType, number> };
export declare const HIGH_SCHOOL_PROGRAMMES: { id: string; name: string; years: string; structure: string; recognition: string; bestFor: string }[];
export declare const GUARDIANSHIP_GUIDE: { country: string; rule: string }[];
