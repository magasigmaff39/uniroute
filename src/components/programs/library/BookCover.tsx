import React from 'react';
import type { Course } from '../../../data/courses';
import { useI18n } from '../../../i18n/I18nContext';
import { COURSE_BOOKS } from '../../../data/courseBooks';
import { renderEmblem, volumeLabel } from './bookStyle';

/**
 * The front board of a book: cloth, a hinge groove by the spine, a double rule, the emblem medallion, the title
 * and a «Скоро» stamp. Sized by its box (container units), so the same cover serves the 150 px face on the shelf
 * and the full-size cover that opens in the reader. Decorative — the button or the page carries the text for
 * assistive technology.
 */
export const BookCover: React.FC<{ course: Course; volume: number }> = ({ course, volume }) => {
  const { t, tx } = useI18n();
  const title = tx(course.title);
  // A book with written pages can be read today, whatever the state of the full course.
  const state = COURSE_BOOKS[course.id] ? 'open' : course.status;
  // The longest word has to fit the frame (about 68% of the cover) without breaking: a glyph of the display face
  // is ~0.64em wide, so the size is capped by the word's length. Short titles keep the full 10cqw.
  const longest = title.split(/\s+/).reduce((n, word) => Math.max(n, word.length), 1);
  const fit = { '--fit': Math.min(10, 68 / (0.64 * longest)).toFixed(2) } as React.CSSProperties;
  return (
    <span className="lib-cover-art" data-cloth={course.cloth} aria-hidden>
      <span className="lib-cover-hinge" />
      <span className="lib-cover-frame">
        <span className="lib-cover-kicker">
          UniRoute · {volumeLabel(volume)}
        </span>
        <span className="lib-cover-medal">{renderEmblem(course)}</span>
        <span className="lib-cover-title" style={fit}>
          {title}
        </span>
        <span className="lib-cover-sub">{tx(course.subtitle)}</span>
        <span className="lib-cover-foot">
          <span>{t(`lib.level.${course.level}`)}</span>
          <span className="lib-stamp" data-status={state}>
            {t(`lib.stamp.${state}`)}
          </span>
        </span>
      </span>
    </span>
  );
};
