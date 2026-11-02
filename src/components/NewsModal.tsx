import React, { useState, useEffect, useMemo } from 'react';
import { X, Newspaper, ExternalLink, Search, Calendar, Target, ShieldCheck, Bookmark, BookmarkCheck, EyeOff, Radio, Archive, Loader2, CalendarClock, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { ApplicantProfile, DeadlineItem, EducationalNewsItem, NewsPrefs } from '../types';
import type { Planner } from '../hooks/usePlanner';
import { EDUCATIONAL_NEWS } from '../../shared/data/news/index.js';
import { rankNews } from '../../shared/logic/newsRank.js';
import { goalOf } from '../../shared/logic/programs.js';
import { newsApi } from '../lib/api';
import { sortDeadlines } from '../utils/deadlines';
import { StatusBadge, daysText, formatDate } from './planner/ui';

interface NewsModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: ApplicantProfile;
  /** `page` renders inline as the «Новости вузов» cabinet section (no overlay, no close button). */
  variant?: 'modal' | 'page';
  /** Signed-in reader: saved / hidden items and tag interests are kept in the planner and follow the account. */
  planner?: Planner;
  /** Dates the applicant follows — the «Сроки» tab */
  deadlines?: DeadlineItem[];
}

type NewsTab = 'forYou' | 'live' | 'dates' | 'all' | 'saved';
const EMPTY_PREFS: NewsPrefs = { saved: [], hidden: [], tagWeights: {} };

export const NewsModal: React.FC<NewsModalProps> = ({ isOpen, onClose, profile, variant = 'modal', planner, deadlines = [] }) => {
  const isPage = variant === 'page';
  const { t, tx, lang } = useI18n();
  const [tab, setTab] = useState<NewsTab>('forYou');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [live, setLive] = useState<EducationalNewsItem[]>([]);
  const [liveState, setLiveState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [reloadKey, setReloadKey] = useState(0);
  // Guests keep their choices for this visit only.
  const [guestPrefs, setGuestPrefs] = useState<NewsPrefs>(EMPTY_PREFS);
  const prefs = planner?.planner.newsPrefs || guestPrefs;

  const goal = goalOf(profile);
  const regionsKey = (profile.targetRegions || []).join(',');
  const targetsKey = (profile.targetUniversityIds || []).join(',');

  // Close on Escape
  useEffect(() => {
    if (!isOpen || isPage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isPage, onClose]);

  // Live headlines for the applicant's goal, regions and universities (cached on the server).
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLiveState('loading');
    newsApi
      .live({ goal, regions: regionsKey ? regionsKey.split(',') : [], targets: targetsKey ? targetsKey.split(',') : [], lang })
      .then((res) => {
        if (cancelled) return;
        setLive(res.items);
        setLiveState('ok');
      })
      .catch(() => !cancelled && setLiveState('error'));
    return () => {
      cancelled = true;
    };
  }, [isOpen, goal, regionsKey, targetsKey, lang, reloadKey]);

  const ranked = useMemo(() => rankNews([...EDUCATIONAL_NEWS, ...live], { profile, goal, prefs }), [live, profile, goal, prefs]);
  const reasonsById = useMemo(() => new Map(ranked.map((r) => [r.item.id, r])), [ranked]);

  const displayedList = useMemo(() => {
    let list: EducationalNewsItem[];
    if (tab === 'forYou') list = ranked.filter((r) => r.score >= 30 || r.item.live).map((r) => r.item);
    else if (tab === 'live') list = ranked.filter((r) => r.item.live).map((r) => r.item).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    else if (tab === 'saved') list = [...EDUCATIONAL_NEWS, ...live].filter((n) => prefs.saved.includes(n.id));
    else list = [...EDUCATIONAL_NEWS].sort((a, b) => b.date.localeCompare(a.date));

    if (selectedTag) list = list.filter((n) => n.tags.includes(selectedTag));
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((n) => [n.title, n.summary, n.content, n.institutionName, ...n.tags].some((f) => String(f || '').toLowerCase().includes(q)));
    }
    return list;
  }, [tab, ranked, live, prefs.saved, selectedTag, searchQuery]);

  // Tags of the items the reader actually sees (not the whole base) — school tags do not crowd a master's feed.
  const visibleTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of ranked.slice(0, 30)) for (const tg of r.item.tags) counts.set(tg, (counts.get(tg) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([tg]) => tg);
  }, [ranked]);

  const upcomingDates = useMemo(() => sortDeadlines(deadlines.filter((d) => ['urgent', 'soon', 'upcoming'].includes(d.status) && (d.daysLeft ?? 999) <= 120), 'date'), [deadlines]);

  if (!isOpen) return null;

  const toggleSave = (id: string) => {
    if (planner) planner.saveNews(id);
    else setGuestPrefs((p) => ({ ...p, saved: p.saved.includes(id) ? p.saved.filter((x) => x !== id) : [id, ...p.saved] }));
  };
  const hide = (item: EducationalNewsItem) => {
    if (planner) planner.hideNews(item.id, item.tags);
    else setGuestPrefs((p) => ({ ...p, hidden: [item.id, ...p.hidden] }));
  };
  const pickTag = (tag: string) => {
    const on = selectedTag === tag;
    setSelectedTag(on ? null : tag);
    if (!on && planner) planner.likeTags([tag], 1);
  };

  const tabs: { id: NewsTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'forYou', label: t('news.tab.forYou'), icon: Target },
    { id: 'live', label: t('news.tab.live'), icon: Radio },
    { id: 'dates', label: t('news.tab.dates'), icon: CalendarClock },
    { id: 'all', label: t('news.tab.all'), icon: Newspaper },
    { id: 'saved', label: prefs.saved.length ? `${t('news.tab.saved')} · ${prefs.saved.length}` : t('news.tab.saved'), icon: Bookmark },
  ];

  return (
    <div
      className={isPage ? 'py-2 sm:py-4' : 'fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/40 backdrop-blur-[2px] animate-fadeIn'}
      onMouseDown={(e) => {
        if (!isPage && e.target === e.currentTarget) onClose();
      }}
      role={isPage ? undefined : 'dialog'}
      aria-modal={isPage ? undefined : true}
      aria-label={t('news.title')}
    >
      <div
        className={`relative w-full flex flex-col rounded-2xl bg-[var(--surface-raised)] border border-[var(--line)] overflow-hidden ${
          isPage ? 'shadow-[var(--shadow-card)]' : 'max-w-4xl max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] shadow-[var(--shadow-overlay)] animate-popIn'
        }`}
      >
        {/* Header (the page variant gets its title from the section header) */}
        {!isPage && (
          <div className="px-4 sm:px-6 py-4 border-b border-[var(--line)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="ar-icon-tile">
                <Newspaper className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white leading-tight sm:truncate">{t('news.title')}</h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">{t('news.subtitle')}</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="ar-btn ar-btn-icon shrink-0" aria-label={t('common.close')} title={t('common.close')}>
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-[var(--line)] space-y-3 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar -mx-1 px-1 py-0.5">
            {tabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setSelectedTag(null);
                  }}
                  aria-pressed={tab === item.id}
                  className="ar-chip shrink-0 whitespace-nowrap"
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {tab !== 'dates' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative w-full sm:w-72 shrink-0">
                <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={t('news.searchPlaceholder')} aria-label={t('news.searchPlaceholder')} className="ar-input min-h-10 py-2 pl-9 pr-10" />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-zinc-500 dark:hover:text-white dark:hover:bg-zinc-800"
                    aria-label={t('profile.targets.clear')}
                    title={t('profile.targets.clear')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto w-full min-w-0 hide-scrollbar py-0.5">
                {visibleTags.map((tag) => (
                  <button key={tag} type="button" onClick={() => pickTag(tag)} aria-pressed={selectedTag === tag} className="ar-chip shrink-0 whitespace-nowrap min-h-8 px-2.5 py-1 text-xs">
                    #{tx(tag)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Personalised hint */}
        {(tab === 'forYou' || tab === 'live') && (
          <div className="px-4 sm:px-6 py-2.5 bg-blue-50/60 border-b border-blue-100 dark:bg-blue-500/10 dark:border-blue-500/20 text-xs text-blue-800 dark:text-blue-200 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Target className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-300" />
              <span className="min-w-0">{t('news.hint', { goal: t(`goal.${goal}`) })}</span>
            </div>
            <span className="inline-flex items-center gap-2 shrink-0">
              {liveState === 'loading' && (
                <span className="inline-flex items-center gap-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('news.live.loading')}
                </span>
              )}
              {liveState === 'error' && <span>{t('news.live.error')}</span>}
              <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="inline-flex items-center gap-1 font-semibold hover:underline" aria-label={t('news.live.refresh')}>
                <RefreshCw className="w-3.5 h-3.5" /> {t('news.count', { n: displayedList.length })}
              </button>
            </span>
          </div>
        )}

        {/* Content */}
        <div className={`p-4 sm:p-6 space-y-3 flex-1 ${isPage ? '' : 'min-h-0 overflow-y-auto'}`}>
          {tab === 'dates' ? (
            upcomingDates.length ? (
              <ul className="ar-card divide-y divide-[var(--line)] overflow-hidden">
                {upcomingDates.map((d) => (
                  <li key={d.id} className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">{d.title ?? t(d.titleKey || '', d.titleVars)}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                        {d.date ? formatDate(d.date, lang) : '—'} · {daysText(t, d.daysLeft)}
                        {d.source === 'approximate' ? ` · ${t('dl.src.approximate').toLowerCase()}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={d.status} t={t} />
                      {d.url && (
                        <a href={d.url} target="_blank" rel="noreferrer" className="ar-btn ar-btn-secondary ar-btn-sm">
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-zinc-400">{t('news.dates.empty')}</div>
            )
          ) : displayedList.length === 0 ? (
            <div className="py-16 flex flex-col items-center text-center gap-3">
              <span className="ar-icon-tile w-12 h-12 rounded-2xl">
                <Newspaper className="w-6 h-6" />
              </span>
              <p className="text-sm text-slate-500 dark:text-zinc-400">{t(tab === 'saved' ? 'news.saved.empty' : tab === 'live' && liveState !== 'ok' ? 'news.live.error' : 'news.empty')}</p>
            </div>
          ) : (
            displayedList.map((item) => {
              const isExpanded = expandedId === item.id;
              const meta = reasonsById.get(item.id);
              const saved = prefs.saved.includes(item.id);
              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border bg-[var(--surface-raised)] transition-colors duration-200 overflow-hidden ${isExpanded ? 'border-blue-200 dark:border-blue-500/30' : 'border-[var(--line)] hover:border-[var(--line-strong)]'}`}
                >
                  <div className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {item.live && (
                          <span className="ar-badge ar-badge-green">
                            <Radio className="w-3 h-3" /> {t('news.badge.live')}
                          </span>
                        )}
                        {meta?.archived && (
                          <span className="ar-badge" title={t('news.archive.hint')}>
                            <Archive className="w-3 h-3" /> {t('news.badge.archive')}
                          </span>
                        )}
                        {item.badge && <span className="ar-badge ar-badge-rose">{tx(item.badge)}</span>}
                        <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">{tx(item.institutionName)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{item.date ? formatDate(item.date, lang, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</span>
                      </div>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug mb-1.5 break-words">{item.live ? item.title : tx(item.title)}</h3>
                    {item.summary && <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">{item.live ? item.summary : tx(item.summary)}</p>}

                    {tab !== 'all' && meta && meta.reasons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {meta.reasons.map((r) => (
                          <span key={r.key} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                            <Target className="w-3 h-3" /> {t(r.key, r.vars)}
                          </span>
                        ))}
                      </div>
                    )}

                    {isExpanded && item.content && (
                      <div className="mt-3.5 pt-3.5 border-t border-[var(--line)] space-y-3 text-sm text-slate-700 dark:text-zinc-300 animate-fadeIn">
                        <p className="leading-relaxed whitespace-pre-line">{tx(item.content)}</p>
                        {item.sourceTitle && (
                          <div className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span>{t('news.verifiedSource', { source: tx(item.sourceTitle) })}</span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-4 pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {item.tags.map((tg) => (
                          <button
                            key={tg}
                            type="button"
                            onClick={() => pickTag(tg)}
                            aria-pressed={selectedTag === tg}
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs transition-colors ${
                              selectedTag === tg
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-200'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white'
                            }`}
                          >
                            #{tx(tg)}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto min-w-0">
                        <button type="button" onClick={() => toggleSave(item.id)} aria-pressed={saved} className="ar-btn ar-btn-icon w-9 h-9" title={saved ? t('news.unsave') : t('news.save')} aria-label={saved ? t('news.unsave') : t('news.save')}>
                          {saved ? <BookmarkCheck className="w-4 h-4 text-blue-600 dark:text-blue-300" /> : <Bookmark className="w-4 h-4" />}
                        </button>
                        {tab !== 'saved' && (
                          <button type="button" onClick={() => hide(item)} className="ar-btn ar-btn-icon w-9 h-9" title={t('news.hide')} aria-label={t('news.hide')}>
                            <EyeOff className="w-4 h-4" />
                          </button>
                        )}
                        {item.content && (
                          <button type="button" onClick={() => setExpandedId(isExpanded ? null : item.id)} aria-expanded={isExpanded} className="ar-btn ar-btn-quiet ar-btn-sm">
                            {isExpanded ? t('common.hide') : t('common.details')}
                          </button>
                        )}
                        <a
                          href={item.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => planner?.likeTags(item.tags, 1)}
                          className="ar-btn ar-btn-primary ar-btn-sm"
                          title={item.originalUrl}
                        >
                          <span>{t('news.originalSource')}</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
