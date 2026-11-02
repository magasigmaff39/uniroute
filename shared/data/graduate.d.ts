import type { IntendedMajor, TargetRegion, WritingKind } from '../../src/types';

export type GraduateDegree = 'MSc' | 'MA' | 'MBA' | 'LLM' | 'PhD';
export type GraduateType = 'course' | 'research';

export interface GraduateProgram {
  id: string;
  universityId: string | null;
  name: string;
  degree: GraduateDegree;
  type: GraduateType;
  majors: IntendedMajor[];
  region: TargetRegion;
  country: string;
  language: string;
  years: number;
  tuitionUSD: number | null;
  funding: { ta: boolean; ra: boolean; full: boolean; note: string };
  requirements: { ielts: number; gre: 'required' | 'optional' | 'no'; gmat?: 'required' | 'optional' | 'no'; workYears: number };
  deadline: string;
  url: string;
  note: string;
}

export interface GraduateScholarship {
  id: string;
  name: string;
  country: string;
  degree: ('master' | 'phd')[];
  coverage: string;
  coverageLevel: 'full' | 'partial';
  workYears: number;
  obligation: string | null;
  obligationType: 'none' | 'return' | 'work_off' | 'assistantship';
  deadline: string;
  eligibility: string;
  url: string;
  tips: string;
}

export interface WritingTemplate {
  title: string;
  words: [number, number];
  sections: { id: string; title: string; hint: string }[];
  skeleton: string;
}

export declare const GRADUATE_PROGRAMS: GraduateProgram[];
export declare const GRADUATE_SCHOLARSHIPS: GraduateScholarship[];
export declare const PHD_PORTALS: { id: string; name: string; region: string; search: string }[];
export declare const ACADEMIC_PORTFOLIO: string[];
export declare const POST_STUDY_WORK: { country: string; name: string; duration: string; url: string }[];
export declare const WRITING_TEMPLATES: Record<WritingKind, WritingTemplate>;
export declare const RECOMMENDER_GUIDES: { platform: string; steps: string[] }[];
