export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type HousingType = 'homestay' | 'residence' | 'apartment';

export interface StudyLanguage {
  id: string;
  label: string;
  native: string;
  factor: number;
  exams: string[];
  countries: string[];
}

export interface LanguageExam {
  id: string;
  name: string;
  language: string;
  scale: 'band' | 'level';
  /** band exams: [score, CEFR index] points */
  points?: [number, number][];
  targets?: number[];
  /** level exams: certificate level → CEFR index */
  levels?: Record<string, number>;
  validity: string;
  typical: string;
  format: string;
  url: string;
}

export interface Destination {
  id: string;
  label: string;
  flag: string;
  languages: string[];
  course20: number;
  course30: number | null;
  homestay: number | null;
  residence: number | null;
  apartment: number | null;
  registration: number;
  insuranceWeek: number;
  visa: number;
  flight: number;
}

export interface VisaRule {
  country: string;
  short: string;
  long: string;
  work: string;
  switch: string;
  url: string;
}

export declare const CEFR_LEVELS: CefrLevel[];
export declare const CEFR_HOURS: Record<'A0' | CefrLevel, number>;
export declare const CEFR_DESCRIPTIONS: Record<CefrLevel, string>;
export declare const STUDY_LANGUAGES: StudyLanguage[];
export declare const LANGUAGE_EXAMS: LanguageExam[];
export declare const DESTINATIONS: Destination[];
export declare const VISA_RULES: VisaRule[];
export declare const LANGUAGE_RESOURCES: Record<string, { title: string; url: string }[]>;
export declare const HOUSING_TYPES: HousingType[];
export declare const DESTINATION_BY_ID: Map<string, Destination>;
export declare const EXAM_BY_ID: Map<string, LanguageExam>;
export declare const LANGUAGE_BY_ID: Map<string, StudyLanguage>;
