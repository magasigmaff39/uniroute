import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Hand, LibraryBig, MousePointer2, Search, X } from 'lucide-react';
import { COURSES, COURSE_SHELVES, type Course, type CourseShelf, type CourseShelfId } from '../../../data/courses';
import { COURSE_BOOKS, type CourseBook } from '../../../data/courseBooks';
import { useI18n } from '../../../i18n/I18nContext';
import { BrandMark } from '../../ui/Brand';
import { EmptyState } from '../../cabinet/ui';
import { BookCover } from './BookCover';
import { BookReader } from './BookReader';
import { ShelfDecor } from './ShelfDecor';
import { bookShape, volumeLabel } from './bookStyle';
import './library.css';

/** Volume numbers run through the whole library in the order of COURSES. */
const VOLUME = new Map(COURSES.map((c, i) => [c.id, i + 1]));

type ShelfFilter = CourseShelfId | 'all';

interface BookProps {
  course: Course;
  /** Position on its shelf: staggers the entrance. */
  index: number;
  /** Roving tab stop: one book per shelf is in the Tab order, arrows move between the others. */
  focusable: boolean;
  /** The book is open in the reader, so its place on the shelf is empty. */
  out: boolean;
  onOpen: (course: Course, el: HTMLButtonElement) => void;
  onFocusBook: (index: number) => void;
}

/**
 * One course as a cloth-bound book: the spine faces the room, the cover and the top of the page block are the
 * other faces of a CSS 3D box. Hover or keyboard focus pulls the book forward and turns it to show the cover.
 */
const Book: React.FC<BookProps> = ({ course, index, focusable, out, onOpen, onFocusBook }) => {
  const { t, tx } = useI18n();
  const shape = bookShape(course);
  const volume = VOLUME.get(course.id) ?? 1;
  const style = { '--t': shape.thickness, '--hr': shape.height, '--i': index } as React.CSSProperties;
  return (
    <li className="lib-slot" style={style} data-out={out || undefined}>
      <button
        type="button"
        className="lib-book"
        data-cloth={course.cloth}
        tabIndex={focusable ? 0 : -1}
        aria-label={`${tx(course.title)}. ${t(`lib.status.${COURSE_BOOKS[course.id] ? 'open' : course.status}`)}`}
        aria-haspopup="dialog"
        onClick={(e) => onOpen(course, e.currentTarget)}
        onFocus={() => onFocusBook(index)}
      >
        <span className="lib-face lib-spine" data-binding={shape.binding} aria-hidden>
          <span className="lib-spine-rule" />
          <span className="lib-spine-head">{volumeLabel(volume)}</span>
          <span className="lib-spine-title">{tx(course.spine || course.title)}</span>
          <span className="lib-spine-foot">
            <BrandMark className="lib-spine-mark" capColor="var(--foil-cap)" />
          </span>
        </span>
        <span className="lib-face lib-cover">
          <BookCover course={course} volume={volume} />
        </span>
        <span className="lib-face lib-top" aria-hidden />
      </button>
    </li>
  );
};

interface CubbyProps {
  shelf: CourseShelf;
  books: Course[];
  openId: string | null;
  onOpen: (course: Course, el: HTMLButtonElement) => void;
}

/** One compartment of the bookcase: books on as many boards as they need, an object at the end, a label on the board. */
const Cubby: React.FC<CubbyProps> = ({ shelf, books, openId, onOpen }) => {
  const { t } = useI18n();
  const listRef = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const current = Math.min(active, books.length - 1);
  const headingId = `lib-shelf-${shelf.id}`;

  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const last = books.length - 1;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key === 'ArrowRight' ? Math.min(last, current + 1) : Math.max(0, current - 1);
    setActive(next);
    listRef.current?.querySelectorAll<HTMLButtonElement>('.lib-book')[next]?.focus();
  };

  return (
    <section className="lib-cubby" aria-labelledby={headingId}>
      <h3 id={headingId} className="lib-label">
        <span className="truncate">{t(`lib.shelf.${shelf.id}`)}</span>
        <span className="lib-label-count">{volumeLabel(books.length)}</span>
      </h3>
      <ul ref={listRef} role="list" className="lib-books" onKeyDown={onKeyDown}>
        {books.map((course, i) => (
          <Book key={course.id} course={course} index={i} focusable={i === current} out={openId === course.id} onOpen={onOpen} onFocusBook={setActive} />
        ))}
        <li className="lib-decor" aria-hidden style={{ '--i': books.length } as React.CSSProperties}>
          <ShelfDecor kind={shelf.decor} />
        </li>
      </ul>
    </section>
  );
};

interface CourseLibraryProps {
  /** Ids of the books whose plan is already in «Мой путь». */
  plannedIds?: string[];
  /** Puts the plan of a book into «Мой путь»; absent — the reader has no such button. */
  onAddPlan?: (course: Course, book: CourseBook) => void;
}

/** «Курсы»: UniRoute's courses as a bookcase — a shelf per topic, a search, and a book that opens on click. */
export const CourseLibrary: React.FC<CourseLibraryProps> = ({ plannedIds, onAddPlan }) => {
  const { t, tx, lang } = useI18n();
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const needle = query.trim().toLocaleLowerCase(lang);
  const found = useMemo(() => {
    if (!needle) return COURSES;
    // Search what the reader sees (translated) and the original text, so a Russian query works in any language.
    const hit = (text: string) => text.toLocaleLowerCase(lang).includes(needle) || tx(text).toLocaleLowerCase(lang).includes(needle);
    // The pages are searched too: a query like «грант» finds every book that explains it.
    const pagesText = (id: string) => {
      const b = COURSE_BOOKS[id];
      return b ? [...b.facts, ...b.chapters.flatMap((ch) => [ch.title, ch.text]), ...b.sources.map((s) => s.name)] : [];
    };
    return COURSES.filter((c) => [c.title, c.spine ?? '', c.subtitle, c.description, ...c.topics, ...pagesText(c.id)].some(hit));
  }, [needle, lang, tx]);

  const perShelf = useMemo(() => COURSE_SHELVES.map((shelf) => ({ shelf, books: found.filter((c) => c.shelf === shelf.id) })), [found]);
  const visible = perShelf.filter((s) => s.books.length > 0 && (filter === 'all' || s.shelf.id === filter));
  const openCourse = openId ? COURSES.find((c) => c.id === openId) : undefined;

  const openBook = useCallback((course: Course, el: HTMLButtonElement) => {
    triggerRef.current = el;
    setOpenId(course.id);
  }, []);

  // The reader has finished closing: the book goes back on the shelf and takes the focus back.
  const closeBook = useCallback(() => {
    setOpenId(null);
    const el = triggerRef.current;
    window.requestAnimationFrame(() => el?.focus({ preventScroll: true }));
  }, []);

  const reset = () => {
    setQuery('');
    setFilter('all');
  };

  const chips: { id: ShelfFilter; label: string; count: number }[] = [
    { id: 'all', label: t('lib.all'), count: found.length },
    ...perShelf.map(({ shelf, books }) => ({ id: shelf.id, label: t(`lib.shelf.${shelf.id}`), count: books.length })),
  ];

  return (
    <div className="lib-root space-y-4 animate-fadeIn">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-x-8 gap-y-2">
        <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed max-w-2xl">{t('lib.intro')}</p>
        <p className="lib-hint lib-hint-pointer">
          <MousePointer2 aria-hidden /> {t('lib.hintPointer')}
        </p>
        <p className="lib-hint lib-hint-touch">
          <Hand aria-hidden /> {t('lib.hintTouch')}
        </p>
      </div>

      <div className="flex flex-col-reverse md:flex-row md:items-center gap-3">
        <div role="group" aria-label={t('lib.shelves')} className="flex-1 min-w-0 flex gap-2 overflow-x-auto hide-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
          {chips.map((chip) => (
            <button key={chip.id} type="button" className="ar-chip shrink-0" aria-pressed={filter === chip.id} onClick={() => setFilter(chip.id)}>
              {chip.label}
              <span className="font-mono text-[11px] tabular-nums opacity-70">{chip.count}</span>
            </button>
          ))}
        </div>
        <div className="relative md:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('lib.search')}
            aria-label={t('lib.search')}
            className="ar-input min-h-10 py-2 pl-9 pr-10 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="ar-btn ar-btn-icon w-8 h-8 absolute right-1 top-1/2 -translate-y-1/2" aria-label={t('lib.clearSearch')} title={t('lib.clearSearch')}>
              <X />
            </button>
          )}
        </div>
      </div>

      {visible.length ? (
        <div className="lib-case">
          <div className="lib-cubbies">
            {visible.map(({ shelf, books }) => (
              <Cubby key={shelf.id} shelf={shelf} books={books} openId={openId} onOpen={openBook} />
            ))}
          </div>
        </div>
      ) : (
        <EmptyState icon={<LibraryBig className="w-6 h-6" />} title={t('lib.empty')} text={t('lib.emptyText')} cta={t('lib.reset')} onClick={reset} />
      )}

      {openCourse && <BookReader key={openCourse.id} course={openCourse} volume={VOLUME.get(openCourse.id) ?? 1} planAdded={plannedIds?.includes(openCourse.id)} onAddPlan={onAddPlan} onClosed={closeBook} />}
    </div>
  );
};
