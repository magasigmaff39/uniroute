export interface LocalText {
  ru: string;
  kk: string;
  en: string;
}

export interface SubjectTopic {
  name: LocalText;
  advice: LocalText;
}

export interface Subject {
  name: LocalText;
  aliases: string[];
  topics: Record<string, SubjectTopic>;
}

export declare const SUBJECTS: Record<string, Subject>;
export declare const SUBJECT_IDS: string[];
export declare const MAJOR_SUBJECTS: Record<string, string[]>;
export declare function subjectIdOf(text: string): string | null;
export declare function detectSubjects(profile: { profileSubjects?: string[]; targetMajors?: string[] }): { subjects: string[]; source: 'profile' | 'major' | 'none'; unknown: string[] };
