import type { ApplicantProfile, EducationalNewsItem, NewsPrefs, StudyGoal, TargetRegion } from '../../src/types';

export interface RankedNews {
  item: EducationalNewsItem;
  score: number;
  reasons: { key: string; vars?: Record<string, string | number> }[];
  archived: boolean;
  ageDays: number | null;
}

export declare const GOAL_CATEGORIES: Record<StudyGoal, string[]>;
export declare function newsRegion(item: EducationalNewsItem): TargetRegion | null;
export declare function rankNews(
  items: EducationalNewsItem[],
  ctx?: { profile?: Partial<ApplicantProfile> | null; goal?: StudyGoal | null; prefs?: Partial<NewsPrefs> | null; now?: Date },
): RankedNews[];
export declare function liveNewsQueries(p: { goal?: string; regions?: string[]; targets?: string[]; lang?: string }): { q: string; label: string; institutionId?: string }[];
