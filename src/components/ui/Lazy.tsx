import React, { Suspense, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';

/** Rows of placeholder lines for a list that is still loading. The shape matches what is about to appear. */
export const ListSkeleton: React.FC<{ rows?: number; className?: string; tile?: boolean }> = ({ rows = 3, className = '', tile = true }) => {
  const { t } = useI18n();
  return (
    <div role="status" className={`space-y-2.5 ${className}`}>
      <span className="sr-only">{t('common.loading')}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ar-card p-4 flex items-center gap-3" aria-hidden>
          {tile && <div className="skeleton w-10 h-10 shrink-0" />}
          <div className="flex-1 min-w-0 space-y-2">
            <div className="skeleton h-3.5" style={{ width: `${62 - (i % 3) * 10}%` }} />
            <div className="skeleton h-3" style={{ width: `${38 + (i % 3) * 8}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
};

/** Placeholder while a screen's code downloads: the outline of a section. It fades in after a moment, so a fast load shows nothing. */
export const LoadingBlock: React.FC = () => {
  const { t } = useI18n();
  return (
    <div role="status" className="ar-loading min-h-[40vh] space-y-6 py-2">
      <span className="sr-only">{t('common.loading')}</span>
      <div className="space-y-3" aria-hidden>
        <div className="skeleton h-3 w-28" />
        <div className="skeleton h-8 w-72 max-w-full" />
        <div className="skeleton h-3.5 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-hidden>
        {[0, 1, 2].map((i) => (
          <div key={i} className="ar-card p-5 space-y-3">
            <div className="skeleton h-3.5 w-2/3" />
            <div className="skeleton h-3 w-full" />
            <div className="skeleton h-3 w-4/5" />
          </div>
        ))}
      </div>
    </div>
  );
};

/** Mounts a lazily loaded dialog the first time it opens and keeps it mounted afterwards, as before the split. */
export const Deferred: React.FC<{ when: boolean; children: React.ReactNode }> = ({ when, children }) => {
  const [seen, setSeen] = useState(when);
  if (when && !seen) setSeen(true);
  return seen ? <Suspense fallback={null}>{children}</Suspense> : null;
};
