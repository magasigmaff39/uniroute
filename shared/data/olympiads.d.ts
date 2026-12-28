import type { IntendedMajor } from '../../src/types';

export type OlympiadCategory = 'olympiad' | 'science_project' | 'hackathon' | 'robotics' | 'essay' | 'debate' | 'business' | 'program' | 'university' | 'creative' | 'skills';
export type OlympiadLevel = 'school' | 'city' | 'regional' | 'republican' | 'international';
export type OlympiadRegion = 'kazakhstan' | 'cis' | 'international' | 'online';

export interface Olympiad {
  id: string;
  name: string;
  shortName: string;
  nameEn: string;
  category: OlympiadCategory;
  subjects: string[];
  majors: IntendedMajor[];
  organizer: string;
  level: OlympiadLevel;
  region: OlympiadRegion;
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
  /** How people also call it when they search: «векс», «лего», «фёрст». */
  aliases?: string[];
  /**
   * How a pupil from Kazakhstan gets in when the competition is not Kazakhstani: `national` — there is a stage or
   * an operator in the country, `direct` — one registers with the organiser, `abroad` — only by travelling at
   * one's own cost. The note says who, where and when.
   */
  fromKazakhstan?: { how: 'national' | 'direct' | 'abroad'; note: string };
  /**
   * How one gets in, where the kind of the record does not tell: `open` — anyone signs up (an international
   * contest written at one's own school), `team` — only as a member of the national team.
   */
  entry?: 'open' | 'team';
  /** Who alone may enter when it is not every pupil of the class: «Только для девушек», «Только для учеников сельских школ». */
  onlyFor?: string;
  /** Only for students of colleges (WorldSkills); school competitions leave it out. */
  audience?: 'college';
}

export declare const OLYMPIAD_SUBJECTS: { id: string; label: string }[];
export declare const OLYMPIAD_CATEGORIES: Record<OlympiadCategory, string>;
export declare const OLYMPIAD_DATABASE: Olympiad[];
export declare const OLYMPIAD_BY_ID: Map<string, Olympiad>;
export declare const OLYMPIAD_COUNTS: { total: number; kazakhstan: number; international: number };
