import React, { useMemo, useState } from 'react';
import type { ApplicantProfile, University } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { UNIVERSITY_DATABASE } from '../../data/universities';
import { pickTargetUniversities } from '../../../shared/logic/match.js';
import { ChanceRadar } from './ChanceRadar';
import { buildPoints, buildSectors, radarPool, tierCounts, type RadarPoint } from './model';
import { RadarLegend, RadarReadout } from './parts';

interface ProfileRadarProps {
  profile: ApplicantProfile;
  /** Default: every institution of the applicant's track. */
  universities?: University[];
  /** Always labelled on the dial (the applicant's own list). The model's picks fill it up. */
  labelIds?: string[];
  dimIds?: Set<string>;
  sweep?: boolean;
  title?: string;
  subtitle?: string;
  /** Buttons under the readout; they receive the university the route points at. */
  actions?: (point: RadarPoint) => React.ReactNode;
  className?: string;
}

/**
 * The applicant's own chart: the dial beside a readout of what the route points at. A night screen set into the page
 * in either theme, so it reads as the same instrument on the title page, the test result and the cabinet.
 */
export const ProfileRadar: React.FC<ProfileRadarProps> = ({ profile, universities, labelIds = [], dimIds, sweep = false, title, subtitle, actions, className = '' }) => {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<string | null>(null);

  const pool = useMemo(() => universities ?? radarPool(UNIVERSITY_DATABASE, profile.targetTrack), [universities, profile.targetTrack]);
  const sectors = useMemo(() => buildSectors(pool), [pool]);
  const points = useMemo(() => buildPoints(profile, pool, sectors), [profile, pool, sectors]);
  const counts = useMemo(() => tierCounts(points), [points]);
  const picks = useMemo(() => pickTargetUniversities(profile, pool, { limit: 5 }), [profile, pool]);

  const inPool = (id: string) => points.some((p) => p.id === id);
  const labels = useMemo(() => {
    const own = labelIds.filter(inPool);
    return [...own, ...picks.map((p) => p.id).filter((id) => !own.includes(id))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelIds, picks, points]);

  // Until the applicant picks a dot, the route leads to their own first university, or else to the model's Target pick.
  const fallbackId = labelIds.find(inPool) ?? picks.find((p) => p.tier === 'Target')?.id ?? picks[0]?.id ?? null;
  const selected = points.find((p) => p.id === (chosen ?? fallbackId)) ?? null;

  return (
    <section className={`dark relative isolate rounded-3xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] overflow-hidden shadow-[0_30px_80px_-40px_rgb(36_89_236/0.55)] ${className}`}>
      <div className="ar-sky" aria-hidden />
      <div className="ar-stars" aria-hidden />
      <div className="relative grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-0">
        <div className="relative p-3 sm:p-6">
          <div className="ar-grid" aria-hidden />
          <ChanceRadar points={points} sectors={sectors} selectedId={selected?.id} onSelect={setChosen} labelIds={labels} dimIds={dimIds} sweep={sweep} ariaLabel={t('radar.own.aria')} className="max-w-[620px] mx-auto" />
        </div>

        <div className="min-w-0 p-3 pt-0 sm:p-6 sm:pt-0 lg:pt-6 lg:pl-0 flex flex-col gap-3">
          <div className="ar-glass p-5">
            <h2 className="text-lg sm:text-xl font-semibold text-[var(--ink-strong)] leading-snug [text-wrap:balance]">{title || t('radar.own.title')}</h2>
            <p className="text-[13px] text-[var(--muted)] mt-1.5 leading-relaxed">
              {subtitle || t('radar.own.subtitle')} {t('radar.hint')}.
            </p>
            <RadarLegend counts={counts} className="mt-4" />
          </div>
          <div className="ar-glass p-5 flex-1">
            {selected ? (
              <RadarReadout uni={selected.uni} probability={selected.probability} tier={selected.tier} factors={selected.factors}>
                {actions && <div className="flex flex-wrap gap-2 mt-4">{actions(selected)}</div>}
              </RadarReadout>
            ) : (
              <p className="text-sm text-[var(--muted)]">{t('radar.empty')}</p>
            )}
          </div>
          <p className="px-1 text-[11px] leading-relaxed text-[var(--muted)]">{t('radar.disclaimer')}</p>
        </div>
      </div>
    </section>
  );
};
