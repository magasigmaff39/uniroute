import React, { useId } from 'react';

/*
 * The UniRoute mark: the letter U drawn as a road, with a graduation cap waiting at the end of the route.
 * Geometry lives in a 374×403 box. The road takes `currentColor` (ink on light, white on dark); the lane
 * markings are cut out of it with a mask, so they show whatever is behind the mark. The cap takes
 * `--brand-cap`, which the light and dark themes define.
 */
export const MARK_W = 374;
export const MARK_H = 403;

/** Centre line of the road: left arm down, half-turn, right arm up (stops short, under the cap). */
const ROAD = 'M43 85V242.5A117.5 117.5 0 0 0 278 242.5V157';
/** Length of ROAD = 157.5 + π·117.5 + 85.5 ≈ 612.1 = 12.5 periods, so both ends start with a dash. */
const LANE_DASH = '24.48 24.48';
const CAP_BOARD = 'M191 42 278 0l85 42-85 38z';
const CAP_BASE = 'M227 64l51 22 51-22v34c-15 9-32 13-51 13s-36-4-51-13z';

type MarkProps = Omit<React.SVGProps<SVGSVGElement>, 'children'> & {
  /** Overrides `--brand-cap` (e.g. inside the radar, which is always on a night background). */
  capColor?: string;
  /** Drawn inside another <svg>: sized by its x/y/width/height attributes, so no CSS box sizing. */
  nested?: boolean;
};

export const BrandMark: React.FC<MarkProps> = ({ className = 'h-7', capColor, nested = false, ...rest }) => {
  const maskId = `ur-lane-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      viewBox={`0 0 ${MARK_W} ${MARK_H}`}
      fill="none"
      aria-hidden
      focusable="false"
      className={nested ? className : `${className} aspect-[374/403] w-auto shrink-0 select-none`}
      {...rest}
    >
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={MARK_W} height={MARK_H}>
        <rect width={MARK_W} height={MARK_H} fill="#fff" />
        <path d={ROAD} stroke="#000" strokeWidth="11" strokeDasharray={LANE_DASH} />
      </mask>
      <path d={ROAD} stroke="currentColor" strokeWidth="86" mask={`url(#${maskId})`} />
      <g fill={capColor ?? 'var(--brand-cap)'}>
        <path d={CAP_BOARD} />
        <path d={CAP_BASE} />
        <path d="M363 42v53" stroke={capColor ?? 'var(--brand-cap)'} strokeWidth="8" strokeLinecap="round" />
        <circle cx="363" cy="103" r="11" />
      </g>
    </svg>
  );
};

/** Mark + wordmark; the tagline is the lockup line under the name ("Education Navigation"). */
export const BrandLogo: React.FC<{ tagline?: string; size?: 'sm' | 'md' | 'lg'; className?: string }> = ({ tagline, size = 'md', className = '' }) => {
  // The mark is as tall as the whole text block: name alone, or name + tagline.
  const mark = size === 'lg' ? 'h-11' : size === 'sm' ? (tagline ? 'h-7' : 'h-6') : tagline ? 'h-8' : 'h-7';
  const name = size === 'lg' ? 'text-[22px]' : size === 'sm' ? 'text-[15px]' : 'text-[17px]';
  return (
    <span className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
      <BrandMark className={`${mark} text-slate-950 dark:text-white`} />
      <span className="min-w-0 text-left">
        <span className={`block font-display font-bold tracking-[-0.02em] leading-none text-slate-950 dark:text-white ${name}`}>UniRoute</span>
        {tagline && <span className="block mt-1 text-[11px] font-medium leading-none text-slate-500 dark:text-zinc-400 truncate">{tagline}</span>}
      </span>
    </span>
  );
};
