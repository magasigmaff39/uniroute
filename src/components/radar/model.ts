// Geometry of the chance radar. Every number on it comes from the shared model (`estimateChance`): the distance
// from the centre is the estimated chance, the sector is the region. Nothing here is decorative or invented.
import type { ApplicantProfile, ChanceFactor, FitTier, TargetRegion, University } from '../../types';
import { estimateChance } from '../../../shared/logic/chance.js';

export const VIEW = 1000;
export const CENTER = VIEW / 2;
/** Radius of the outer rim of the dial. */
export const RIM = 452;
const R_MIN = 78;
const R_MAX = 430;

/** Tier limits of `estimateChance`: Dream below 30 %, Target 30–59 %, Safety from 60 %. */
export const SAFETY_FROM = 60;
export const TARGET_FROM = 30;

export const REGIONS: TargetRegion[] = ['kazakhstan', 'asia', 'europe', 'usa_canada'];

export const radiusOf = (probability: number) => R_MIN + ((96 - Math.min(96, Math.max(2, probability))) / 94) * (R_MAX - R_MIN);
export const RING_SAFETY = radiusOf(SAFETY_FROM);
export const RING_TARGET = radiusOf(TARGET_FROM);

/** Polar → chart coordinates; angles run clockwise from the top. */
export const polar = (radius: number, angle: number) => {
  const a = (angle * Math.PI) / 180;
  return { x: CENTER + radius * Math.sin(a), y: CENTER - radius * Math.cos(a) };
};

export interface RadarSector {
  region: TargetRegion;
  count: number;
  from: number;
  to: number;
}

export interface RadarPoint {
  id: string;
  uni: University;
  probability: number;
  tier: FitTier;
  factors: ChanceFactor[];
  angle: number;
  x: number;
  y: number;
}

const GAP = 5; // degrees between two sectors

/** Sectors share the dial by the number of universities in them, softened so a small region stays readable. */
export function buildSectors(universities: University[]): RadarSector[] {
  const counts = REGIONS.map((region) => ({ region, count: universities.filter((u) => u.region === region).length })).filter((s) => s.count > 0);
  if (!counts.length) return [];
  const free = 360 - GAP * counts.length;
  const weights = counts.map((s) => Math.pow(s.count, 0.7));
  const total = weights.reduce((a, b) => a + b, 0);
  let cursor = GAP / 2;
  return counts.map((s, i) => {
    const span = (weights[i] / total) * free;
    const sector = { ...s, from: cursor, to: cursor + span };
    cursor += span + GAP;
    return sector;
  });
}

/** Stable bearing for each university: only its distance changes when the applicant's numbers change. */
export function buildPoints(profile: ApplicantProfile, universities: University[], sectors: RadarSector[]): RadarPoint[] {
  const points: RadarPoint[] = [];
  for (const sector of sectors) {
    const members = universities.filter((u) => u.region === sector.region).sort((a, b) => a.id.localeCompare(b.id));
    const step = (sector.to - sector.from) / members.length;
    members.forEach((uni, i) => {
      const { probability, tier, factors } = estimateChance(profile, uni);
      const angle = sector.from + step * (i + 0.5);
      // Three shallow lanes keep neighbours with an equal chance from sitting on top of each other (about ±1.5 %).
      const lane = ((i % 3) - 1) * 6;
      const { x, y } = polar(radiusOf(probability) + lane, angle);
      points.push({ id: uni.id, uni, probability, tier, factors, angle, x, y });
    });
  }
  return points;
}

/** The curved route from the applicant to a university: leaves the centre and arrives along an S-bend. */
export function routePath(x: number, y: number) {
  const dx = x - CENTER;
  const dy = y - CENTER;
  const bend = 0.2;
  const c1 = { x: CENTER + dx * 0.34 - dy * bend, y: CENTER + dy * 0.34 + dx * bend };
  const c2 = { x: CENTER + dx * 0.66 + dy * bend, y: CENTER + dy * 0.66 - dx * bend };
  const f = (n: number) => n.toFixed(1);
  return `M${CENTER} ${CENTER} C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(x)} ${f(y)}`;
}

/** An arc for the sector captions; the lower half runs the other way so the text stays upright. */
export function arcPath(radius: number, from: number, to: number) {
  const mid = (from + to) / 2;
  const flip = mid > 90 && mid < 270;
  const large = to - from > 180 ? 1 : 0;
  const f = (n: number) => n.toFixed(1);
  const a = polar(radius, flip ? to : from);
  const b = polar(radius, flip ? from : to);
  return `M${f(a.x)} ${f(a.y)} A${radius} ${radius} 0 ${large} ${flip ? 0 : 1} ${f(b.x)} ${f(b.y)}`;
}

export const tierCounts = (points: RadarPoint[]) => ({
  Safety: points.filter((p) => p.tier === 'Safety').length,
  Target: points.filter((p) => p.tier === 'Target').length,
  Dream: points.filter((p) => p.tier === 'Dream').length,
});

/** The rule-based pool of the radar: the applicant's track, or universities when the track is open. */
export function radarPool(universities: University[], track?: string) {
  const wanted = track && track !== 'all' ? track : 'university';
  const pool = universities.filter((u) => (u.category || 'university') === wanted);
  return pool.length ? pool : universities;
}
