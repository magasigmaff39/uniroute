// What the applicant wants to study, in the words of the professions catalogue (shared/data/professions.js): the
// chosen spheres and professions, their names, and what follows from them — the profile subjects of the ЕНТ and
// the school subjects that matter. Used by the profile editors, the test, the advice engine and «Мой путь».
import type { ApplicantProfile, IntendedMajor } from '../types';
import { PROFESSION_BY_ID, SPHERE_BY_ID, UNT_PAIRS, pickText, spheresOfMajors, subjectsFor, untFor } from '../../shared/data/professions.js';

type Direction = Pick<ApplicantProfile, 'targetSpheres' | 'targetProfessions' | 'targetMajors'>;

/** The spheres and professions of a profile; a profile filled before the catalogue existed shows the spheres of its majors. */
export function directionOf(p: Direction): { spheres: string[]; professions: string[] } {
  const professions = (p.targetProfessions || []).filter((id) => PROFESSION_BY_ID.has(id));
  const spheres = p.targetSpheres ? p.targetSpheres.filter((id) => SPHERE_BY_ID.has(id)) : spheresOfMajors(p.targetMajors || []);
  return { spheres, professions };
}

/** «Фармацевт, Психолог» — or the spheres when no profession is chosen; empty when the profile has neither. */
export function directionText(p: Direction, lang: string): string {
  const { spheres, professions } = directionOf(p);
  const named = professions.map((id) => pickText(PROFESSION_BY_ID.get(id)!.name, lang));
  const bare = spheres.filter((id) => !professions.some((pid) => PROFESSION_BY_ID.get(pid)!.sphere === id)).map((id) => pickText(SPHERE_BY_ID.get(id)!.name, lang));
  return [...named, ...bare].join(', ');
}

/**
 * The profile subjects of the ЕНТ for the chosen professions: one pair when every profession with a known pair
 * agrees on it, otherwise nothing — the applicant is sent to the official list instead of a guess.
 */
export function untPairText(p: Direction, lang: string): string {
  const { professions } = directionOf(p);
  const { pairs } = untFor(professions);
  return pairs.length === 1 && pairs[0].key !== 'creative' ? pickText(UNT_PAIRS[pairs[0].key], lang) : '';
}

/** A creative speciality is chosen: creative exams take the place of the profile subjects. */
export function hasCreativeExam(p: Direction): boolean {
  return untFor(directionOf(p).professions).pairs.some((x) => x.key === 'creative');
}

/** School subjects that matter most for the chosen direction (Russian names, the most important first). */
export function keySubjects(p: Direction, limit = 3): string[] {
  return subjectsFor(directionOf(p)).slice(0, limit);
}

// ---------------------------------------------------------------------------
// The direction as one value — the form «Мой путь» keeps in its history of decisions.

/**
 * «majors|spheres|professions» (ids, comma-separated). A profile filled before the professions catalogue holds
 * only the majors and is written the old way — «majors» — so the old history values keep working.
 */
export function encodeDirection(p: Direction): string {
  const majors = (p.targetMajors || []).join(',');
  if (!p.targetSpheres && !(p.targetProfessions || []).length) return majors;
  return [majors, (p.targetSpheres || []).join(','), (p.targetProfessions || []).join(',')].join('|');
}

/** The profile fields a direction value stands for. */
export function decodeDirection(value: string): Pick<ApplicantProfile, 'targetMajors' | 'targetSpheres' | 'targetProfessions'> {
  const [majors, spheres, professions] = value.split('|');
  const list = (text: string | undefined) => (text || '').split(',').filter(Boolean);
  if (spheres === undefined) return { targetMajors: list(majors) as IntendedMajor[], targetSpheres: undefined, targetProfessions: undefined };
  return { targetMajors: list(majors) as IntendedMajor[], targetSpheres: list(spheres), targetProfessions: list(professions) };
}

/** A direction value as a person reads it; empty for the old form (the caller names the majors instead). */
export function directionValueText(value: string, lang: string): string {
  return value.includes('|') ? directionText(decodeDirection(value), lang) : '';
}

/**
 * The profile subjects of the ЕНТ, line by line: the pair of every chosen profession, then the professions whose
 * pair depends on the programme. Empty when no profession is chosen — the caller then shows the usual pairs of
 * the broad majors.
 */
export function untLines(p: Direction, lang: string): { pair?: string; names: string }[] {
  const { pairs, open } = untFor(directionOf(p).professions);
  const names = (list: { name: { ru: string; kk: string; en: string } }[]) => list.map((x) => pickText(x.name, lang)).join('; ');
  return [...pairs.map((x) => ({ pair: pickText(UNT_PAIRS[x.key], lang), names: names(x.professions) })), ...(open.length ? [{ names: names(open) }] : [])];
}
