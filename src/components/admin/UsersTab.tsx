// «Пользователи» of the admin panel: search by name, e-mail (prefix) or id, a filter for blocked accounts, and the
// card of one account. The list stays mounted while a card is open, so «Назад» returns to the same search.
import React, { useEffect, useState } from 'react';
import { Ban, Search } from 'lucide-react';
import type { UserAccount } from '../../lib/auth';
import { adminApi, type AdminUser } from '../../lib/adminApi';
import { errorText } from '../../lib/errorText';
import { useI18n } from '../../i18n/I18nContext';
import { ErrorState } from '../cabinet/ui';
import { formatDateTime } from './format';
import { UserBadges } from './UserBadges';
import { UserPanel } from './UserPanel';
import { useAdminQuery } from './useAdminQuery';

export const UsersTab: React.FC<{ self: UserAccount; openId: string | null; onOpen: (id: string | null) => void }> = ({ self, openId, onOpen }) => {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [blockedOnly, setBlockedOnly] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(id);
  }, [query]);

  const { data, error, loading } = useAdminQuery<{ items: AdminUser[]; total: number }>(JSON.stringify([debounced, blockedOnly, reload]), () => adminApi.users(debounced, blockedOnly));
  const rows = data?.items ?? null;
  const total = data?.total ?? 0;

  return (
    <>
      {openId && (
        <UserPanel
          id={openId}
          self={self}
          onBack={() => onOpen(null)}
          onChanged={() => setReload((r) => r + 1)}
        />
      )}
      <div className="space-y-4" hidden={Boolean(openId)}>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <label className="relative flex-1 min-w-0">
            <span className="sr-only">{t('admin.users.search')}</span>
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('admin.users.search')} className="ar-input !pl-10" maxLength={120} />
          </label>
          <button type="button" aria-pressed={blockedOnly} onClick={() => setBlockedOnly((v) => !v)} className="ar-chip shrink-0">
            <Ban className="w-3.5 h-3.5" /> {t('admin.users.blockedOnly')}
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400">{t('admin.users.hint', { total })}</p>

        {error && !rows ? (
          <ErrorState title={t('admin.loadError')} text={errorText(error, t, lang)} retry={t('common.retry')} onRetry={() => setReload((r) => r + 1)} />
        ) : rows === null ? (
          <div className="space-y-2" aria-busy>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="skeleton h-16 rounded-xl" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="ar-empty py-10 text-sm text-slate-500 dark:text-zinc-400">{debounced || blockedOnly ? t('admin.users.none') : t('admin.users.empty')}</p>
        ) : (
          <ul className={`ar-card divide-y divide-[var(--line)] overflow-hidden ${loading ? 'ar-viz-busy' : ''}`} aria-busy={loading}>
            {rows.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => onOpen(u.id)} className="w-full text-left px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 hover:bg-[var(--surface-subtle)] transition-colors">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {`${u.firstName} ${u.lastName || ''}`.trim() || '—'}
                      {u.id === self.id && <span className="font-normal text-slate-500 dark:text-zinc-400"> · {t('admin.users.you')}</span>}
                    </span>
                    <span className="block text-xs text-slate-500 dark:text-zinc-400 truncate">{u.gmail}</span>
                  </span>
                  <UserBadges user={u} />
                  <span className="text-xs text-slate-500 dark:text-zinc-400 sm:w-44 sm:text-right shrink-0">{t('admin.users.seen', { time: formatDateTime(u.lastSeenAt || u.lastLoginAt || u.createdAt, lang) })}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
};
