export interface PracticeTest {
  id: string;
  exam: string;
  name: string;
  provider: string;
  url: string;
  official: boolean;
  cost: 'free' | 'paid';
  format: 'online' | 'pdf' | 'app' | 'site';
  what: string;
}

export declare const PRACTICE_TESTS: PracticeTest[];
export declare const NO_PUBLIC_TEST: string[];
