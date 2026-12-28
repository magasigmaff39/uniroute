// Geometry of the road on «Мой путь»: a smooth curve through the stops, its length, and the point at any
// share of that length. Pure functions — the component only draws the result and animates along it.

export interface Pt {
  x: number;
  y: number;
}

export type LabelSide = 'above' | 'below' | 'right';

export interface RoadLayout {
  /** viewBox size */
  w: number;
  h: number;
  /** Width of the asphalt, in viewBox units */
  width: number;
  points: Pt[];
  sides: LabelSide[];
}

export interface Road extends RoadLayout {
  d: string;
  /** Length of the curve in viewBox units */
  total: number;
  /** Share of the length (0–1) at each stop */
  fractions: number[];
  /** Point at a share of the length */
  at: (fraction: number) => Pt;
}

type Cubic = [Pt, Pt, Pt, Pt];

/**
 * Where the stops stand. Wide: the road winds left to right, the stages alternately on a crest (label above) and in
 * a dip (label below), so neighbouring labels never meet. Tall (phones): it winds down the left edge, labels on the right.
 */
export function roadLayout(count: number, wide: boolean): RoadLayout {
  const last = count - 1;
  if (wide) {
    const points = Array.from({ length: count }, (_, i) => ({ x: 50 + (i * 900) / last, y: i === 0 || i === last ? 158 : i % 2 ? 108 : 198 }));
    const sides: LabelSide[] = points.map((_, i) => (i === 0 || i === last ? 'below' : i % 2 ? 'above' : 'below'));
    return { w: 1000, h: 300, width: 30, points, sides };
  }
  // A narrow column drawn at 1 unit = 1 px; the labels take the rest of the width.
  const step = 66;
  const points = Array.from({ length: count }, (_, i) => ({ x: i === 0 || i === last ? 54 : i % 2 ? 36 : 72, y: 34 + i * step }));
  return { w: 108, h: 68 + last * step, width: 20, points, sides: points.map(() => 'right' as const) };
}

/** Catmull–Rom through the points, written as cubic Béziers: the curve passes exactly through every stop. */
function toCubics(points: Pt[]): Cubic[] {
  const out: Cubic[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    out.push([p1, { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }, { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }, p2]);
  }
  return out;
}

function bezier([a, b, c, d]: Cubic, t: number): Pt {
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return { x: w0 * a.x + w1 * b.x + w2 * c.x + w3 * d.x, y: w0 * a.y + w1 * b.y + w2 * c.y + w3 * d.y };
}

const fmt = (p: Pt) => `${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}`;

/** The road through a layout: its path, its length (sampled), the share of the length at every stop. */
export function buildRoad(layout: RoadLayout): Road {
  const cubics = toCubics(layout.points);
  const d = `M${fmt(layout.points[0])}${cubics.map(([, c1, c2, p]) => ` C${fmt(c1)} ${fmt(c2)} ${fmt(p)}`).join('')}`;
  const SAMPLES = 48;
  const lengths: number[] = [0];
  const pts: Pt[] = [layout.points[0]];
  const atStop: number[] = [0];
  let length = 0;
  for (const cubic of cubics) {
    let prev = cubic[0];
    for (let k = 1; k <= SAMPLES; k += 1) {
      const p = bezier(cubic, k / SAMPLES);
      length += Math.hypot(p.x - prev.x, p.y - prev.y);
      lengths.push(length);
      pts.push(p);
      prev = p;
    }
    atStop.push(length);
  }
  const total = length || 1;
  const at = (fraction: number): Pt => {
    const target = Math.min(1, Math.max(0, fraction)) * total;
    let lo = 0;
    let hi = lengths.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    if (lo === 0) return pts[0];
    const span = lengths[lo] - lengths[lo - 1] || 1;
    const r = (target - lengths[lo - 1]) / span;
    return { x: pts[lo - 1].x + (pts[lo].x - pts[lo - 1].x) * r, y: pts[lo - 1].y + (pts[lo].y - pts[lo - 1].y) * r };
  };
  return { ...layout, d, total, fractions: atStop.map((l) => l / total), at };
}

/** Share of the road at a fractional stop index (2.5 = halfway between the third and the fourth stop). */
export function fractionAt(road: Road, index: number): number {
  const i = Math.max(0, Math.min(road.fractions.length - 1, Math.floor(index)));
  const next = Math.min(road.fractions.length - 1, i + 1);
  return road.fractions[i] + (road.fractions[next] - road.fractions[i]) * (index - i);
}
