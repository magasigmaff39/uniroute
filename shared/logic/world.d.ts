import type { TargetRegion, University, WorldUniversity } from '../../src/types/index';

export declare const COUNTRY_RU: Record<string, string>;
export declare function worldRegion(code: string): TargetRegion;
export declare function flagOf(code: string): string;
export declare function worldId(domains: string[] | undefined, name?: string): string;
export declare function worldWebsite(entry: { web_pages?: string[]; webPages?: string[]; web?: string; domains?: string[] }): string;
export declare function manualInstitution(input: { name: string; category: 'university' | 'college' | 'school'; countryCode: string; city?: string; web?: string }): WorldUniversity;
export declare function buildWorldUniversity(entry: WorldUniversity): University;
export declare function isWorldUniversity(u: University | null | undefined): boolean;
