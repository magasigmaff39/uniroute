// The university knowledge base lives in `shared/data/universities/` so the Express backend and the
// React frontend read exactly the same records. This module only re-exports it with the app's types.
import type { University, WorldUniversity } from '../types';
import {
  UNIVERSITY_DATABASE as SHARED_DATABASE,
  UNIVERSITY_BY_ID as SHARED_BY_ID,
  UNIVERSITY_COUNTS,
} from '../../shared/data/universities/index.js';
import { buildWorldUniversity } from '../../shared/logic/world.js';

export const UNIVERSITY_DATABASE: University[] = SHARED_DATABASE;
export const UNIVERSITY_BY_ID: Map<string, University> = SHARED_BY_ID;
export { UNIVERSITY_COUNTS };

/**
 * Universities of the open world list the applicant added: they join the id map, so the applicant's list,
 * dates, tasks and the route resolve them like any other — but not the base itself, so the picker, the radar
 * and the matching stay on the universities UniRoute knows in full.
 */
export function registerWorldUniversities(entries: WorldUniversity[] | undefined): void {
  for (const entry of entries || []) {
    if (entry && typeof entry.id === 'string' && entry.id.startsWith('w_') && !SHARED_BY_ID.has(entry.id)) SHARED_BY_ID.set(entry.id, buildWorldUniversity(entry));
  }
}

export const isWorld = (u: Pick<University, 'dataLevel'> | null | undefined): boolean => u?.dataLevel === 'world';

export function getUniversityById(id: string): University | undefined {
  return UNIVERSITY_BY_ID.get(id);
}
