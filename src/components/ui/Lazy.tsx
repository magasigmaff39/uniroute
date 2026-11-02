import React, { Suspense, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

/** Placeholder while a screen's code downloads; it fades in after a moment, so a fast load shows nothing. */
export const LoadingBlock: React.FC = () => {
  const { t } = useI18n();
  return (
    <div role="status" className="ar-loading min-h-[40vh] flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-zinc-400">
      <Loader2 className="w-4 h-4 animate-spin" /> {t('common.loading')}
    </div>
  );
};

/** Mounts a lazily loaded dialog the first time it opens and keeps it mounted afterwards, as before the split. */
export const Deferred: React.FC<{ when: boolean; children: React.ReactNode }> = ({ when, children }) => {
  const [seen, setSeen] = useState(when);
  if (when && !seen) setSeen(true);
  return seen ? <Suspense fallback={null}>{children}</Suspense> : null;
};
