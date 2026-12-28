import type { University } from '../types';

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** The six usual policies; anything else in the base is a sentence of the institution's own. */
const KNOWN = new Set(['required', 'optional', 'blind', 'unt', 'internal_exam', 'mixed']);

/**
 * What the institution asks to sit, in words. The base keeps either one of the usual policies («unt», «required»…)
 * or a sentence of its own — schools and colleges: «Письменный экзамен по математике…». A sentence is shown as
 * written; it used to be looked up as a dictionary key and came out as the key itself.
 */
export function testPolicyText(uni: Pick<University, 'admissions'>, t: Translate): string {
  const policy = uni.admissions?.testPolicy;
  if (!policy) return '';
  return KNOWN.has(policy) ? t(`uni.testPolicy.${policy}`) : t(policy);
}
