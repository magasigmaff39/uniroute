import type { University } from '../../src/types/index';

export interface SearchField {
  text: string | undefined | null;
  weight: number;
}

export declare function foldText(text: string | undefined | null): string;
export declare function latinKey(word: string): string;
export declare function otherLayout(text: string): string | null;
export declare function searchItems<T>(items: T[], query: string, fieldsOf: (item: T) => SearchField[], options?: { limit?: number }): T[];
export declare function rankItems<T>(items: T[], query: string, fieldsOf: (item: T) => SearchField[]): { item: T; score: number }[] | null;
export declare function institutionFields(u: Partial<University>): SearchField[];
export declare function rankInstitutions<T extends Partial<University>>(list: T[], query: string): { item: T; score: number }[];
export declare function searchInstitutions<T extends Partial<University>>(list: T[], query: string, options?: { limit?: number }): T[];
export declare function matchingIds(list: Partial<University>[], query: string): Set<string>;
