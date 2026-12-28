import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, BookmarkCheck, Check, ListPlus, X } from 'lucide-react';
import type { Course } from '../../../data/courses';
import { COURSE_BOOKS, type CourseBook } from '../../../data/courseBooks';
import { useI18n } from '../../../i18n/I18nContext';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { BrandMark } from '../../ui/Brand';
import { BookCover } from './BookCover';
import { renderEmblem, volumeLabel } from './bookStyle';

type Phase = 'closed' | 'open' | 'closing';
type Side = 'left' | 'right' | 'single';
type PageSpec = { kind: 'title' } | { kind: 'facts' } | { kind: 'chapter'; index: number } | { kind: 'plan' } | { kind: 'mistakes' } | { kind: 'sources' };

/** Long enough for the cover to shut and the book to drop (see .lib-modal transitions in library.css). */
const CLOSE_MS = 760;
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
const BOOKMARK_KEY = 'admitroute_lib_bookmarks';
const SOURCE_BADGE = { official: 'ar-badge-blue', practice: 'ar-badge-signal', free: '' } as const;

/** Where the reader stopped in each book; lives in the browser only. */
function readBookmark(id: string): number {
  try {
    const all = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || '{}') as Record<string, number>;
    return Number.isInteger(all[id]) && all[id] > 0 ? all[id] : 0;
  } catch {
    return 0;
  }
}

function writeBookmark(id: string, page: number) {
  try {
    const all = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || '{}') as Record<string, number>;
    all[id] = page;
    localStorage.setItem(BOOKMARK_KEY, JSON.stringify(all));
  } catch {
    /* private mode or quota: the book simply opens on its title page next time */
  }
}

function pagesOf(book: CourseBook | undefined): PageSpec[] {
  if (!book) return [{ kind: 'title' }];
  return [{ kind: 'title' }, { kind: 'facts' }, ...book.chapters.map((_, index) => ({ kind: 'chapter' as const, index })), { kind: 'plan' }, { kind: 'mistakes' }, { kind: 'sources' }];
}

/** A round library stamp for the endpaper: the motto around the rim, the course emblem in the middle. */
const ExLibris: React.FC<{ emblem: React.ReactNode; text: string }> = ({ emblem, text }) => {
  const ring = `lib-ring-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg viewBox="0 0 160 160" className="lib-exlibris" aria-hidden focusable="false">
      <defs>
        <path id={ring} d="M80 80m-59 0a59 59 0 1 1 118 0a59 59 0 1 1-118 0" />
      </defs>
      <circle cx="80" cy="80" r="76" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="80" cy="80" r="70.5" fill="none" stroke="currentColor" strokeWidth="0.6" />
      <circle cx="80" cy="80" r="47.5" fill="none" stroke="currentColor" strokeWidth="0.6" />
      <text className="lib-exlibris-text" fill="currentColor">
        <textPath href={`#${ring}`} textLength={Math.round(2 * Math.PI * 59) - 4} lengthAdjust="spacing">
          {text}
        </textPath>
      </text>
      {emblem}
    </svg>
  );
};

interface BookReaderProps {
  course: Course;
  volume: number;
  /** The plan of this book is already in «Мой путь». */
  planAdded?: boolean;
  /** Puts the plan of the book into «Мой путь» as the applicant's own steps; absent — the button is hidden. */
  onAddPlan?: (course: Course, book: CourseBook) => void;
  /** Called once the closing animation has finished; the parent unmounts the reader and returns focus. */
  onClosed: () => void;
}

/**
 * The open book. It mounts closed — the cover facing the reader — and opens on the next frame: the cover swings
 * 180° around the spine and becomes the endpaper on the left, the title page is on the right. The pages turn:
 * a leaf swings over the spine, on a wide screen as a spread of two pages, on a narrow one page at a time.
 * Arrow keys, the buttons in the page footers and a swipe turn the pages; the contents on the title page jump
 * to a chapter. A modal dialog: focus stays inside, Escape and a click outside close it.
 */
export const BookReader: React.FC<BookReaderProps> = ({ course, volume, planAdded, onAddPlan, onClosed }) => {
  const { t, tx } = useI18n();
  const wide = useMediaQuery('(min-width: 860px)', true);
  const [phase, setPhase] = useState<Phase>('closed');
  const [page, setPage] = useState(0);
  const [flip, setFlip] = useState<{ to: number; dir: 'next' | 'prev' } | null>(null);
  const [bookmark] = useState(() => readBookmark(course.id));
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const titleId = useId();
  const vol = volumeLabel(volume);
  const shelfName = t(`lib.shelf.${course.shelf}`);
  const book = COURSE_BOOKS[course.id];
  const pages = useMemo(() => pagesOf(book), [book]);
  const total = pages.length;
  const last = total - 1;

  // On a spread the right-hand page has an even number: page 0 faces the endpaper, then 1|2, 3|4…
  const spreadOf = (p: number) => Math.ceil(p / 2);
  const spread = spreadOf(page);
  const canPrev = page > 0;
  const canNext = wide ? spread * 2 + 1 <= last : page < last;

  // Two frames: the closed state has to be painted once, or there is nothing for the cover to turn from.
  useEffect(() => {
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setPhase('open'));
    });
    const focus = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 80);
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
      window.clearTimeout(focus);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'closing') return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(onClosed, reduce ? 0 : CLOSE_MS);
    return () => window.clearTimeout(id);
  }, [phase, onClosed]);

  useEffect(() => {
    if (page > 0) writeBookmark(course.id, page);
  }, [course.id, page]);

  const go = useCallback(
    (target: number) => {
      const to = Math.max(0, Math.min(last, target));
      if (flip || to === page) return;
      // On a spread both pages of the target are already visible when it is the same spread.
      if (wide && spreadOf(to) === spreadOf(page)) {
        setPage(to);
        return;
      }
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) setPage(to);
      else setFlip({ to, dir: to > page ? 'next' : 'prev' });
    },
    [flip, last, page, wide],
  );
  const next = useCallback(() => go(wide ? Math.min(last, (spread + 1) * 2) : page + 1), [go, wide, last, spread, page]);
  const prev = useCallback(() => go(wide ? Math.max(0, (spread - 1) * 2) : page - 1), [go, wide, spread, page]);

  // Escape closes; arrows turn the pages; Tab and Shift+Tab cycle inside the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPhase('closing');
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        next();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        prev();
        return;
      }
      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        go(e.key === 'Home' ? 0 : last);
        return;
      }
      if (e.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest('[aria-hidden="true"]'));
      if (!items.length) return;
      const first = items[0];
      const lastItem = items[items.length - 1];
      const active = document.activeElement;
      const outside = !root.contains(active);
      if (e.shiftKey ? outside || active === first : outside || active === lastItem) {
        e.preventDefault();
        (e.shiftKey ? lastItem : first).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, go, last]);

  const close = () => setPhase('closing');
  const closeOnBackdrop = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) close();
  };
  const finishFlip = useCallback(() => {
    setFlip((current) => {
      if (current) setPage(current.to);
      return null;
    });
  }, []);
  // A background tab pauses CSS animations, so `animationend` may never come: the turn also ends on a timer.
  useEffect(() => {
    if (!flip) return;
    const id = window.setTimeout(finishFlip, 900);
    return () => window.clearTimeout(id);
  }, [flip, finishFlip]);
  const onTouchStart = (e: React.TouchEvent) => {
    const p = e.touches[0];
    touchRef.current = { x: p.clientX, y: p.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start) return;
    const p = e.changedTouches[0];
    const dx = p.clientX - start.x;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(p.clientY - start.y) * 1.5) return;
    if (dx < 0) next();
    else prev();
  };

  const pageTitle = (spec: PageSpec): string => {
    if (spec.kind === 'title') return tx(course.title);
    if (spec.kind === 'chapter') return tx(book?.chapters[spec.index].title);
    return t(`lib.page.${spec.kind}`);
  };

  const body = (spec: PageSpec, live: boolean): React.ReactNode => {
    if (spec.kind === 'title') {
      return (
        <>
          <h2 id={live ? titleId : undefined} className="lib-page-title">
            {tx(course.title)}
          </h2>
          <p className="lib-page-sub">{tx(course.subtitle)}</p>
          <div className="lib-page-badges">
            <span className={`ar-badge ${book ? 'ar-badge-green' : 'ar-badge-signal'}`}>{t(book ? 'lib.status.open' : 'lib.status.soon')}</span>
            <span className="ar-badge">
              {t('lib.level')}: {t(`lib.level.${course.level}`).toLocaleLowerCase()}
            </span>
            {book ? <span className="ar-badge">{t('lib.pages', { n: total })}</span> : null}
          </div>
          <p className="lib-page-text">{tx(course.description)}</p>
          <h3 className="lib-page-toc-title">{t(book ? 'lib.contents' : 'lib.inside')}</h3>
          {book ? (
            <ol className="lib-toc lib-toc-nav">
              {pages.slice(1).map((p, i) => (
                <li key={i}>
                  <button type="button" onClick={() => go(i + 1)} tabIndex={live ? 0 : -1}>
                    <span className="lib-toc-n">{volumeLabel(i + 2)}</span>
                    <span className="min-w-0">{pageTitle(p)}</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <ol className="lib-toc">
              {course.topics.map((topic, i) => (
                <li key={topic}>
                  <span className="lib-toc-n">{volumeLabel(i + 1)}</span>
                  <span>{tx(topic)}</span>
                </li>
              ))}
            </ol>
          )}
          {course.status === 'open' && course.url ? (
            <a href={course.url} target="_blank" rel="noreferrer" className="ar-btn ar-btn-primary mt-5" tabIndex={live ? 0 : -1}>
              {t('lib.start')} <ArrowUpRight />
            </a>
          ) : null}
        </>
      );
    }
    if (!book) return null;
    if (spec.kind === 'facts') {
      return (
        <>
          <h3 className="lib-page-h">{t('lib.page.facts')}</h3>
          <ul className="lib-facts">
            {book.facts.map((fact) => (
              <li key={fact}>{tx(fact)}</li>
            ))}
          </ul>
        </>
      );
    }
    if (spec.kind === 'chapter') {
      const chapter = book.chapters[spec.index];
      return (
        <>
          <p className="lib-page-kicker">{t('lib.chapter', { n: spec.index + 1 })}</p>
          <h3 className="lib-page-h">{tx(chapter.title)}</h3>
          <p className="lib-page-text">{tx(chapter.text)}</p>
          <h4 className="lib-page-toc-title">{t('lib.whatToDo')}</h4>
          <ul className="lib-points">
            {chapter.points.map((point) => (
              <li key={point}>
                <Check aria-hidden /> <span>{tx(point)}</span>
              </li>
            ))}
          </ul>
        </>
      );
    }
    if (spec.kind === 'plan') {
      return (
        <>
          <h3 className="lib-page-h">{t('lib.page.plan')}</h3>
          <ol className="lib-plan">
            {book.plan.map((step) => (
              <li key={step.what}>
                <span className="lib-plan-when">{tx(step.when)}</span>
                <span>{tx(step.what)}</span>
              </li>
            ))}
          </ol>
          {onAddPlan ? (
            <div className="lib-plan-add">
              {planAdded ? (
                <p className="lib-plan-done">
                  <BookmarkCheck aria-hidden /> {t('lib.plan.added')}
                </p>
              ) : (
                <button type="button" onClick={() => onAddPlan(course, book)} className="ar-btn ar-btn-primary ar-btn-sm" tabIndex={live ? 0 : -1}>
                  <ListPlus /> {t('lib.plan.add')}
                </button>
              )}
              <p className="lib-page-note">{t('lib.plan.hint')}</p>
            </div>
          ) : null}
        </>
      );
    }
    if (spec.kind === 'mistakes') {
      return (
        <>
          <h3 className="lib-page-h">{t('lib.page.mistakes')}</h3>
          <ul className="lib-facts lib-mistakes">
            {book.mistakes.map((m) => (
              <li key={m}>{tx(m)}</li>
            ))}
          </ul>
        </>
      );
    }
    return (
      <>
        <h3 className="lib-page-h">{t('lib.page.sources')}</h3>
        <p className="lib-page-note">{t('lib.sources.hint')}</p>
        <ul className="lib-sources">
          {book.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer" tabIndex={live ? 0 : -1}>
                <span className="lib-source-name">
                  {tx(s.name)} <ArrowUpRight aria-hidden />
                </span>
                <span className="lib-source-note">{tx(s.note)}</span>
              </a>
              <span className={`ar-badge ${SOURCE_BADGE[s.kind]}`}>{t(`lib.src.${s.kind}`)}</span>
            </li>
          ))}
        </ul>
      </>
    );
  };

  /** One sheet of paper. `live` pages are interactive; the faces of a turning leaf are a picture of the page. */
  const sheet = (index: number | null, side: Side, live: boolean): React.ReactNode => {
    const spec = index !== null && index >= 0 && index <= last ? pages[index] : null;
    const showClose = live && side !== 'left';
    const showPrev = live && side !== 'right' && canPrev;
    const showNext = live && side !== 'left' && canNext;
    return (
      <>
        <header className="lib-page-head">
          <p className="ar-kicker min-w-0 truncate">{side === 'left' ? tx(course.spine || course.title) : `${shelfName} · ${t('lib.volume', { n: vol })}`}</p>
          {showClose ? (
            <button ref={closeRef} type="button" onClick={close} className="ar-btn ar-btn-icon shrink-0" aria-label={t('lib.close')} title={t('lib.close')}>
              <X />
            </button>
          ) : (
            <span className="lib-page-head-gap" aria-hidden />
          )}
        </header>
        <div className="lib-page-body" key={index ?? 'blank'}>
          {spec ? (
            body(spec, live)
          ) : (
            <div className="lib-page-end">
              <BrandMark className="lib-page-end-mark" />
              <p>{t('lib.end')}</p>
            </div>
          )}
        </div>
        <footer className="lib-page-foot">
          {side !== 'right' ? (
            <button type="button" onClick={prev} disabled={!showPrev} className="ar-btn ar-btn-quiet ar-btn-sm" tabIndex={live ? 0 : -1} aria-label={t('lib.prev')}>
              <ArrowLeft /> <span className="lib-foot-label">{t('lib.prev')}</span>
            </button>
          ) : (
            <span />
          )}
          <span className="lib-page-num" aria-hidden={!live}>
            {spec && total > 1 ? t('lib.pageOf', { n: (index as number) + 1, total }) : ''}
          </span>
          {side !== 'left' ? (
            <button type="button" onClick={next} disabled={!showNext} className="ar-btn ar-btn-secondary ar-btn-sm" tabIndex={live ? 0 : -1} aria-label={t('lib.next')}>
              <span className="lib-foot-label">{page === 0 ? t('lib.read') : t('lib.next')}</span> <ArrowRight />
            </button>
          ) : (
            <span />
          )}
        </footer>
      </>
    );
  };

  // What lies still while a leaf turns, and what is drawn on the two faces of the leaf.
  const target = flip ? flip.to : page;
  const targetSpread = spreadOf(target);
  let leftIndex: number | null = null;
  let rightIndex: number | null;
  let front: number | null = null;
  let back: number | null = null;
  if (wide) {
    const forward = flip?.dir === 'next';
    const leftSpread = flip ? (forward ? spread : targetSpread) : spread;
    const rightSpread = flip ? (forward ? targetSpread : spread) : spread;
    leftIndex = leftSpread > 0 ? leftSpread * 2 - 1 : null;
    rightIndex = rightSpread * 2;
    if (flip) {
      front = (forward ? spread : targetSpread) * 2;
      back = (forward ? targetSpread : spread) * 2 - 1;
    }
  } else {
    rightIndex = flip ? (flip.dir === 'next' ? target : page) : page;
    if (flip) front = flip.dir === 'next' ? page : target;
  }

  return createPortal(
    <div className="lib-modal" data-state={phase} onMouseDown={closeOnBackdrop}>
      <div ref={dialogRef} className="lib-reader" role="dialog" aria-modal="true" aria-labelledby={titleId} data-cloth={course.cloth} onMouseDown={closeOnBackdrop}>
        <div className="lib-reader-lift">
          <div className="lib-reader-book" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            <div className="lib-reader-board" aria-hidden />

            {wide && leftIndex !== null ? (
              <section className="lib-reader-page lib-reader-left" aria-label={pageTitle(pages[leftIndex])} inert={flip ? true : undefined}>
                {sheet(leftIndex, 'left', !flip)}
              </section>
            ) : null}

            <article className="lib-reader-page" aria-live="polite" inert={flip ? true : undefined}>
              {sheet(rightIndex, wide ? 'right' : 'single', !flip)}
              {/* The title of the dialog must exist even when the title page is not on screen. */}
              {rightIndex !== 0 || flip ? (
                <h2 id={titleId} className="sr-only">
                  {tx(course.title)}
                </h2>
              ) : null}
            </article>

            {flip ? (
              <div className="lib-flip" data-dir={flip.dir} aria-hidden onAnimationEnd={finishFlip}>
                <div className="lib-flip-face lib-flip-front">{sheet(front, wide ? 'right' : 'single', false)}</div>
                <div className="lib-flip-face lib-flip-back">{wide ? sheet(back, 'left', false) : null}</div>
              </div>
            ) : null}

            {/* The front board: the cover outside, the endpaper with the library stamp inside. */}
            <div className="lib-reader-leaf" aria-hidden>
              <div className="lib-reader-face lib-reader-front">
                <BookCover course={course} volume={volume} />
              </div>
              <div className="lib-reader-face lib-reader-back">
                <div className="lib-endpaper">
                  <ExLibris emblem={renderEmblem(course, { x: 58, y: 58, size: 44 })} text={t('lib.exLibris')} />
                  <p className="lib-endpaper-vol">{t('lib.volume', { n: vol })}</p>
                  <p className="lib-endpaper-shelf">{shelfName}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {book && phase === 'open' ? (
          <div className="lib-reader-bar">
            {bookmark > 0 && page === 0 && !flip ? (
              <button type="button" onClick={() => go(bookmark)} className="lib-reader-resume">
                <BookmarkCheck aria-hidden /> {t('lib.continue', { n: Math.min(bookmark, last) + 1 })}
              </button>
            ) : (
              <span className="lib-reader-hint">{t(wide ? 'lib.flipHint' : 'lib.swipeHint')}</span>
            )}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
};
