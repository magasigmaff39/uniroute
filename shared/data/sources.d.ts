export type SourceKind = 'registry' | 'portal' | 'exam' | 'scholarship' | 'aggregator' | 'dataset';

export interface OfficialSource {
  id: string;
  country: string;
  region: 'kazakhstan' | 'europe' | 'asia' | 'usa_canada' | 'world';
  kind: SourceKind;
  name: string;
  url: string;
  what: string;
}

export declare const OFFICIAL_SOURCES: OfficialSource[];
export declare const OFFICIAL_KINDS: SourceKind[];
