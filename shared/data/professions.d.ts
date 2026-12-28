import type { AppLanguage, IntendedMajor, TargetTrack } from '../../src/types/index';

export interface Text3 {
  ru: string;
  kk: string;
  en: string;
}

export interface Sphere {
  id: string;
  name: Text3;
  hint: Text3;
  majors: IntendedMajor[];
  subjects: string[];
  interests: string[];
  skills: string[];
  careers: string[];
}

export interface Profession {
  id: string;
  sphere: string;
  name: Text3;
  majors: IntendedMajor[];
  /** Key of UNT_PAIRS — the usual pair of profile subjects; null when it depends on the programme */
  unt: string | null;
  college?: boolean;
  collegeOnly?: boolean;
  aliases?: string[];
  subjects?: string[];
}

export declare const UNT_PAIRS: Record<string, Text3>;
export declare const SPHERES: Sphere[];
export declare const PROFESSIONS: Profession[];
export declare const SPHERE_BY_ID: Map<string, Sphere>;
export declare const PROFESSION_BY_ID: Map<string, Profession>;
export declare function pickText(text: Text3 | undefined | null, lang: AppLanguage | string): string;
export declare function searchProfessions(query: string, options?: { limit?: number; track?: TargetTrack }): Profession[];
export declare function ownSubjectsOf(professionId: string): string[];
export declare function professionsOf(sphereId: string, track?: TargetTrack): Profession[];
export declare function majorsFor(choice?: { spheres?: string[]; professions?: string[] }): IntendedMajor[];
export declare function untFor(professions: string[] | undefined): { pairs: { key: string; professions: Profession[] }[]; open: Profession[]; collegeOnly: Profession[] };
export declare function subjectsFor(choice?: { spheres?: string[]; professions?: string[] }): string[];
export declare function suggestionsFor(choice?: { spheres?: string[]; professions?: string[] }): { interests: string[]; skills: string[]; careers: string[] };
export declare function spheresOfMajors(majors: string[] | undefined): string[];
export declare function validateProfessions(validMajors?: string[]): { spheres: number; professions: number };

/**
 * How well an institution covers the chosen direction: 2 — its name or main programmes name the profession (or the
 * sphere); 1 — only the broad major matches; 0 — nothing does.
 */
export declare function directionLevel(
  choice: { spheres?: string[]; professions?: string[]; majors?: string[] } | undefined,
  uni: { category?: string; name?: string; ruName?: string; nativeName?: string; flagshipPrograms?: string[]; supportedMajors?: string[]; narrowProfile?: boolean } | null | undefined,
): 0 | 1 | 2;
