// How a course looks as a book: thickness, height and spine ornament, derived from the course so a book keeps its
// look when other courses are added. Pure functions — the component only turns them into CSS variables.
import { createElement, type ReactElement } from 'react';
import {
  Atom,
  BookOpen,
  Calculator,
  CalendarClock,
  Code,
  Compass,
  Feather,
  FlaskConical,
  Globe,
  Landmark,
  Languages,
  Mail,
  MessagesSquare,
  Mic,
  PenLine,
  Presentation,
  ScrollText,
  Sigma,
  Target,
  Trophy,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import type { Course, CourseEmblem } from '../../../data/courses';

/** Spine ornaments: raised bands, a paper label at the head, a band of colour at the tail, double edge rules. */
export type SpineBinding = 'bands' | 'label' | 'block' | 'rule';

export interface BookShape {
  /** Spine width in px at scale 1. */
  thickness: number;
  /** Share of the tallest book on the shelf (0.8–1). */
  height: number;
  binding: SpineBinding;
}

const HEIGHTS = [0.8, 0.85, 0.89, 0.93, 0.97, 1];
const THICKNESS = [36, 40, 43, 47, 52];
const BINDINGS: SpineBinding[] = ['bands', 'label', 'block', 'rule'];

/** FNV-1a: a small stable hash, so the same id always gives the same book. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function bookShape(course: Course): BookShape {
  const h = hash(course.id);
  // A course with a known length is as thick as its content; a placeholder gets a stable size from its id.
  const thickness = course.lessons ? Math.round(Math.min(60, Math.max(32, 30 + course.lessons * 1.5))) : THICKNESS[h % THICKNESS.length];
  return {
    thickness,
    height: HEIGHTS[(h >>> 4) % HEIGHTS.length],
    binding: BINDINGS[(h >>> 9) % BINDINGS.length],
  };
}

export const EMBLEM_ICON: Record<CourseEmblem, LucideIcon> = {
  languages: Languages,
  mic: Mic,
  calculator: Calculator,
  scroll: ScrollText,
  globe: Globe,
  pen: PenLine,
  landmark: Landmark,
  mail: Mail,
  trophy: Trophy,
  messages: MessagesSquare,
  sigma: Sigma,
  code: Code,
  flask: FlaskConical,
  atom: Atom,
  feather: Feather,
  calendar: CalendarClock,
  presentation: Presentation,
  compass: Compass,
  target: Target,
};

/** The course's emblem as an icon element (the medallion on the cover, the middle of the library stamp). */
export const renderEmblem = (course: Course, props?: LucideProps & { x?: number; y?: number }): ReactElement =>
  createElement(EMBLEM_ICON[course.emblem] ?? BookOpen, props);

/** «07»: the volume number on the spine and the cover. */
export const volumeLabel = (n: number) => String(n).padStart(2, '0');
