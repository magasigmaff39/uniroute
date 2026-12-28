import React from 'react';
import type { ShelfDecor as DecorKind } from '../../../data/courses';
import { BrandMark } from '../../ui/Brand';

/*
 * Objects that stand at the end of a shelf: a desk globe, a stack of books under a graduation cap, a telescope and
 * an arched bookend with the UniRoute mark. Flat shapes in the palette (colours are CSS variables from
 * library.css, so both themes work); purely decorative.
 */

const Globe = () => (
  <svg viewBox="0 0 76 118" className="lib-decor-art" style={{ '--dh': 118 } as React.CSSProperties} aria-hidden focusable="false">
    <rect x="17" y="108" width="42" height="9" rx="4.5" fill="var(--lib-decor-metal)" />
    <rect x="22" y="108" width="32" height="1.6" rx="0.8" fill="#fff" opacity="0.18" />
    <rect x="36.5" y="76" width="3" height="33" rx="1.5" fill="var(--lib-decor-metal)" />
    <path d="M7.5 46a30.5 30.5 0 0 0 61 0" fill="none" stroke="var(--lib-decor-metal)" strokeWidth="3" strokeLinecap="round" />
    <circle cx="38" cy="46" r="27" fill="var(--lib-globe-sea)" />
    <g transform="rotate(-23 38 46)">
      <path
        d="M22.5 29.5c3.6-3.9 10.4-5.3 14.8-2.6 2.6 1.6 1.4 5-1.9 6.1-2.8.9-3.4 3.6-6.4 4.6-3.7 1.2-7.4-.9-7.6-3.8-.1-1.6.2-3.1 1.1-4.3zM41.5 48.5c3.1-2.1 7.9-1.4 10 1.5 2.4 3.4.3 8.6-3.6 10.8-2.9 1.6-6.1.4-6.4-2.4-.2-2.6-2.2-4.6-1.4-6.7.3-1.3.7-2.4 1.4-3.2zM50 30.5c2.2-.6 4.6.6 5.4 2.6.6 1.6-.7 3-2.5 2.8-1.9-.2-3.9-1.2-4.2-2.9-.2-1.1.3-2.1 1.3-2.5z"
        fill="var(--lib-globe-land)"
      />
      <g fill="none" stroke="var(--lib-globe-line)" strokeWidth="0.85" opacity="0.5">
        <ellipse cx="38" cy="46" rx="27" ry="7.4" />
        <ellipse cx="38" cy="32.5" rx="23.4" ry="6.2" />
        <ellipse cx="38" cy="59.5" rx="23.4" ry="6.2" />
        <ellipse cx="38" cy="46" rx="11.5" ry="27" />
        <ellipse cx="38" cy="46" rx="21.5" ry="27" />
        <path d="M38 19v54" />
      </g>
    </g>
    <path d="M38 19a27 27 0 0 1 0 54a18 27 0 0 0 0-54z" fill="#000" opacity="0.2" />
    <circle cx="28.5" cy="34.5" r="8.5" fill="#fff" opacity="0.1" />
  </svg>
);

const Stack = () => (
  <svg viewBox="0 0 124 96" className="lib-decor-art" style={{ '--dh': 96 } as React.CSSProperties} aria-hidden focusable="false">
    <rect x="4" y="79" width="114" height="16" rx="2" fill="var(--lib-stack-1)" />
    <rect x="4" y="79" width="114" height="1.6" rx="0.8" fill="#fff" opacity="0.16" />
    <path d="M15 81.5v11M107 81.5v11" stroke="var(--lib-stack-1-foil)" strokeOpacity="0.4" />
    <rect x="44" y="84.5" width="34" height="5" rx="1" fill="var(--lib-stack-1-foil)" opacity="0.32" />
    <rect x="11" y="63" width="100" height="16" rx="2" fill="var(--lib-stack-2)" />
    <path d="M21 65.5v11M101 65.5v11" stroke="var(--lib-stack-2-foil)" strokeOpacity="0.3" />
    <rect x="40" y="68.5" width="42" height="5" rx="1" fill="var(--lib-stack-2-foil)" opacity="0.22" />
    <rect x="11" y="78" width="100" height="1.4" fill="#000" opacity="0.22" />
    <rect x="7" y="49" width="108" height="14" rx="2" fill="var(--lib-stack-3)" />
    <rect x="7" y="49" width="108" height="1.4" rx="0.7" fill="#fff" opacity="0.16" />
    <path d="M18 51.5v9M104 51.5v9" stroke="var(--lib-stack-1-foil)" strokeOpacity="0.4" />
    <rect x="7" y="62" width="108" height="1.4" fill="#000" opacity="0.22" />
    {/* The cap of the UniRoute mark, resting on the stack. */}
    <path d="M47.5 38h29l-1.4 10.2c-4.3 1.9-8.7 2.8-13.1 2.8s-8.8-.9-13.1-2.8z" fill="var(--lib-cap-dark)" />
    <path d="M62 20l38 11-38 11-38-11z" fill="var(--brand-cap)" />
    <path d="M24 31l38 11 38-11v2.4l-38 11-38-11z" fill="var(--lib-cap-dark)" />
    <circle cx="62" cy="31" r="2.2" fill="var(--lib-cap-dark)" />
    <path d="M62 31l29.5 2.6V47" fill="none" stroke="var(--lib-cap-dark)" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M89.6 46.5h3.8l1.1 8.5h-6z" fill="var(--lib-cap-dark)" />
  </svg>
);

const Telescope = () => (
  <svg viewBox="0 0 108 126" className="lib-decor-art" style={{ '--dh': 126 } as React.CSSProperties} aria-hidden focusable="false">
    <g stroke="var(--lib-decor-metal)" strokeLinecap="round" fill="none">
      <path d="M58 64L30 123M58 64l28 59M58 64l3 52" strokeWidth="2.6" />
      <path d="M41 100h34" strokeWidth="1.3" opacity="0.7" />
    </g>
    <rect x="53" y="56" width="10" height="10" rx="2" fill="var(--lib-decor-metal)" />
    <g transform="rotate(-24 58 56)">
      <rect x="34" y="44" width="24" height="4" rx="2" fill="var(--lib-decor-metal)" />
      <path d="M40 47.5v2.5M52 47.5v2.5" stroke="var(--lib-decor-metal)" strokeWidth="2" />
      <rect x="11" y="52.5" width="11" height="7" rx="1.5" fill="var(--lib-decor-metal)" />
      <rect x="20" y="49.5" width="66" height="13" rx="3" fill="var(--lib-tube)" />
      <rect x="20" y="49.5" width="66" height="2.2" rx="1.1" fill="#fff" opacity="0.14" />
      <rect x="47" y="49.5" width="4" height="13" fill="var(--lib-band)" />
      <rect x="80" y="47" width="19" height="18" rx="2.5" fill="var(--lib-tube-2)" />
      <rect x="96.4" y="48.6" width="2" height="14.8" rx="1" fill="#fff" opacity="0.3" />
    </g>
  </svg>
);

const Bookend = () => (
  <svg viewBox="0 0 56 110" className="lib-decor-art" style={{ '--dh': 110 } as React.CSSProperties} aria-hidden focusable="false">
    <path d="M6 110V46a22 22 0 0 1 44 0v64z" fill="var(--lib-decor-ceramic)" />
    <path d="M37 110V43c0-7.2-2.8-13.8-7.4-18.6C41.4 26.6 50 35.4 50 46v64z" fill="#000" opacity="0.12" />
    <path d="M6 46a22 22 0 0 1 44 0" fill="none" stroke="#fff" strokeOpacity="0.14" />
    <path d="M12 110V47a16 16 0 0 1 32 0v63" fill="none" stroke="var(--lib-mark)" strokeOpacity="0.16" />
    <BrandMark nested className="" x="16.5" y="52" width="23" height="25" capColor="var(--lib-mark-cap)" style={{ color: 'var(--lib-mark)' }} />
  </svg>
);

const ART: Record<DecorKind, React.FC> = { globe: Globe, stack: Stack, telescope: Telescope, bookend: Bookend };

export const ShelfDecor: React.FC<{ kind: DecorKind }> = ({ kind }) => {
  const Art = ART[kind];
  return <Art />;
};
