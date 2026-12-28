import type { Olympiad } from '../data/olympiads';
import type { SearchField } from './search';

export declare const COMPETITION_THEMES: { id: string; subjects: string[] }[];
export declare function cleanSubjects(ids: unknown): string[];
export declare function topicsOf(texts: string | (string | null | undefined)[]): string[];
export declare function gradeFromText(text: string | null | undefined): number | null;
export declare function competitionFields(o: Olympiad): SearchField[];
export declare function searchCompetitions<T extends Olympiad>(list: T[], query: string, options?: { limit?: number }): T[];
