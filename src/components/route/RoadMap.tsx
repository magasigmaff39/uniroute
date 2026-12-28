// «Дорога поступления»: the stages of «Мой путь» as a night road. The road draws itself in, the marker drives from the
// start to the stage the applicant is on, the lane markings flow along the stretch already behind them, and the
// road ends at the main university. Stages are buttons that open their card below.
import { uniShort } from '../../utils/uniName';
import React, { useId, useLayoutEffect, useMemo, useRef } from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import type { RouteView, StageId } from '../../utils/route';
import { useI18n } from '../../i18n/I18nContext';
import { useInView } from '../../hooks/useReveal';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { UniversityCrest } from '../ui/UniversityCrest';
import { buildRoad, fractionAt, roadLayout } from './roadGeometry';
import './road.css';

interface RoadMapProps {
  view: RouteView;
  /** STEP_CATEGORY of the route: picks the «why» text of a stage */
  category: string;
  targetYear?: string;
  onOpenStage: (id: StageId) => void;
  /** No main university yet: the goal at the end of the road opens the choice */
  onChooseGoal: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export const RoadMap: React.FC<RoadMapProps> = ({ view, category, targetYear, onOpenStage, onChooseGoal }) => {
  const { t } = useI18n();
  const wide = useMediaQuery('(min-width: 768px)', true);
  const rootRef = useRef<HTMLElement>(null);
  const live = useInView(rootRef);
  const revealRef = useRef<SVGPathElement>(null);
  const litRef = useRef<SVGPathElement>(null);
  const markerRef = useRef<SVGGElement>(null);
  const markRefs = useRef<(SVGGElement | null)[]>([]);
  const introDone = useRef(false);
  const position = useRef(0);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const revealId = `rm-reveal-${uid}`;
  const litId = `rm-lit-${uid}`;

  const stages = view.stages;
  const count = stages.length + 2; // start, the stages, the goal
  const road = useMemo(() => buildRoad(roadLayout(count, wide)), [count, wide]);
  const current = stages.find((s) => s.status === 'current');
  const currentIndex = current ? stages.indexOf(current) + 1 : count - 1;
  const doneCount = stages.filter((s) => s.status === 'done').length;
  const goal = view.primary.primary?.uni;
  const finalFraction = fractionAt(road, currentIndex);
  const finalPoint = road.at(finalFraction);

  // Draw the scene at a moment of the animation: how much road is drawn, and where the marker is (a stop index).
  const paint = (draw: number, index: number) => {
    const fraction = fractionAt(road, index);
    if (revealRef.current) revealRef.current.style.strokeDashoffset = String(road.total * (1 - draw));
    if (litRef.current) litRef.current.style.strokeDasharray = `${road.total * fraction} ${road.total}`;
    if (markerRef.current) {
      const p = road.at(fraction);
      markerRef.current.setAttribute('transform', `translate(${p.x} ${p.y})`);
      markerRef.current.style.opacity = String(clamp01(draw * 6));
    }
    markRefs.current.forEach((el, i) => {
      if (!el) return;
      const shown = draw >= 1 ? 1 : clamp01((draw - road.fractions[i]) * 10 + 0.15);
      el.style.opacity = String(shown);
      el.style.transform = `scale(${0.55 + 0.45 * shown})`;
    });
    rootRef.current?.style.setProperty('--draw', String(draw));
  };

  // The intro (road + drive to the current stage) once; later only the drive from where the marker stands.
  useLayoutEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const first = !introDone.current;
    const from = first ? 0 : position.current;
    const to = currentIndex;
    if (reduce || (!first && from === to)) {
      introDone.current = true;
      position.current = to;
      paint(1, to);
      rootRef.current?.setAttribute('data-ready', 'true');
      return;
    }
    paint(first ? 0 : 1, from);
    const total = first ? 2000 : 1100;
    let raf = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const t = now - started;
      const draw = first ? easeOut(clamp01(t / 1150)) : 1;
      const k = first ? clamp01((t - 420) / 1580) : clamp01(t / 1100);
      position.current = from + (to - from) * easeInOut(k);
      paint(draw, position.current);
      if (t < total) {
        raf = window.requestAnimationFrame(tick);
        return;
      }
      introDone.current = true;
      position.current = to;
      paint(1, to);
      rootRef.current?.setAttribute('data-ready', 'true');
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
    // paint reads the current road through closure; the effect re-runs whenever the road or the stage changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [road, currentIndex]);

  const status = (s: (typeof stages)[number]) => {
    const word = s.status === 'done' ? t('home.status.done') : s.status === 'current' ? t('route.traj.youAreHere') : t('home.status.todo');
    return s.progress ? `${word} · ${s.progress[0]}/${s.progress[1]}` : word;
  };
  const goalName = goal ? uniShort(goal) : t(`route.step.${view.step}`);
  // Wide: the road scales with the panel, so stops are placed in percent; tall: it is drawn 1:1, so in px.
  const u = (n: number) => (wide ? `${(n / road.w) * 100}%` : `${n}px`);
  const v = (n: number) => (wide ? `${(n / road.h) * 100}%` : `${n}px`);
  const k = wide ? 1 : 0.82; // marks shrink with the narrower road on phones

  return (
    <section ref={rootRef} className="dark rm" aria-labelledby={`${uid}-title`} data-live={live} data-layout={wide ? 'wide' : 'tall'}>
      <div className="ar-sky" aria-hidden />

      <div className="rm-head">
        <div className="min-w-0">
          <p className="ar-kicker">{current ? t('route.road.kicker', { n: stages.indexOf(current) + 1, total: stages.length }) : t('route.here.kicker')}</p>
          <h2 id={`${uid}-title`} className="rm-title">
            {current ? t(`route.stage.${current.id}.next`) : t('route.here.done')}
          </h2>
          <p className="rm-text">{current ? t(`route.stage.${current.id}.why.${category}`) : t('route.here.doneText')}</p>
        </div>
        <div className="rm-head-side">
          <p className="rm-progress">
            <span className="rm-progress-n">{doneCount}</span>
            <span className="rm-progress-of">/{stages.length}</span>
            <span className="rm-progress-label">{t('route.road.passed')}</span>
          </p>
          {current && (
            <button type="button" onClick={() => onOpenStage(current.id)} className="ar-btn ar-btn-glow ar-btn-lg group">
              {t('route.here.go')} <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
            </button>
          )}
        </div>
      </div>

      <div className="rm-map" style={{ '--vw': road.w } as React.CSSProperties}>
        <svg viewBox={`0 0 ${road.w} ${road.h}`} className="rm-svg" aria-hidden focusable="false">
          <defs>
            <mask id={revealId} maskUnits="userSpaceOnUse" x={-60} y={-60} width={road.w + 120} height={road.h + 120}>
              <path ref={revealRef} d={road.d} fill="none" stroke="#fff" strokeWidth={road.width + 18} strokeLinecap="round" strokeDasharray={`${road.total} ${road.total}`} style={{ strokeDashoffset: 0 }} />
            </mask>
            <mask id={litId} maskUnits="userSpaceOnUse" x={-60} y={-60} width={road.w + 120} height={road.h + 120}>
              <path ref={litRef} d={road.d} fill="none" stroke="#fff" strokeWidth={road.width + 8} style={{ strokeDasharray: `${road.total * finalFraction} ${road.total}` }} />
            </mask>
          </defs>

          <g mask={`url(#${revealId})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={road.d} className="rm-shadow" strokeWidth={road.width + 8} transform="translate(0 6)" />
            <path d={road.d} className="rm-shoulder" strokeWidth={road.width} />
            <path d={road.d} className="rm-asphalt" strokeWidth={road.width - 3.5} />
            <path d={road.d} className="rm-lane" strokeWidth={wide ? 2 : 1.6} />
            {/* The stretch already behind the applicant: edges lit, lane markings flowing. */}
            <g mask={`url(#${litId})`}>
              <path d={road.d} className="rm-lit-edge" strokeWidth={road.width} />
              <path d={road.d} className="rm-lit-asphalt" strokeWidth={road.width - 3.5} />
              <path d={road.d} className="rm-lit-lane" strokeWidth={wide ? 2.4 : 2} />
            </g>
          </g>

          {road.points.map((p, i) => {
            const stage = i > 0 && i < count - 1 ? stages[i - 1] : null;
            return (
              <g key={i} transform={`translate(${p.x} ${p.y}) scale(${k})`}>
                <g
                  ref={(el) => {
                    markRefs.current[i] = el;
                  }}
                  className="rm-mark"
                >
                  {i === 0 ? (
                    <>
                      <circle r={8} className="rm-mark-start" />
                      <circle r={2.6} className="rm-mark-start-dot" />
                    </>
                  ) : i === count - 1 ? (
                    <circle r={9} className="rm-mark-end" />
                  ) : stage?.status === 'done' ? (
                    <>
                      <circle r={12.5} className="rm-mark-done" />
                      <path d="M-5 0.6 L-1.4 4.2 L5.2 -3.4" className="rm-mark-check" />
                    </>
                  ) : stage?.status === 'current' ? (
                    <circle r={13.5} className="rm-mark-current" />
                  ) : (
                    <rect x={-5.5} y={-5.5} width={11} height={11} transform="rotate(45)" className="rm-mark-todo" />
                  )}
                </g>
              </g>
            );
          })}

          <g ref={markerRef} className="rm-marker" transform={`translate(${finalPoint.x} ${finalPoint.y})`}>
            <g transform={`scale(${k})`}>
              <circle r={11} className="rm-marker-pulse" />
              <circle r={10.5} className="rm-marker-ring" />
              <circle r={6} className="rm-marker-dot" />
            </g>
          </g>
        </svg>

        <ol className="rm-stops">
          <li className="rm-stop" data-side={road.sides[0]} data-kind="start" style={{ left: u(road.points[0].x), top: v(road.points[0].y), '--f': road.fractions[0], '--px': road.points[0].x } as React.CSSProperties}>
            <span className="rm-label">
              <span className="rm-label-name">{t('route.road.start')}</span>
            </span>
          </li>

          {stages.map((s, i) => {
            const p = road.points[i + 1];
            return (
              <li key={s.id} className="rm-stop" data-side={road.sides[i + 1]} data-status={s.status} style={{ left: u(p.x), top: v(p.y), '--f': road.fractions[i + 1], '--px': p.x } as React.CSSProperties}>
                <button
                  type="button"
                  onClick={() => onOpenStage(s.id)}
                  className="rm-label rm-label-btn"
                  aria-current={s.status === 'current' ? 'step' : undefined}
                  aria-label={t('route.road.open', { n: i + 1, stage: t(`route.stage.${s.id}`), status: status(s) })}
                >
                  <span className="rm-label-n">{pad(i + 1)}</span>
                  <span className="rm-label-name">{t(`route.stage.${s.id}`)}</span>
                  <span className="rm-label-state">{status(s)}</span>
                </button>
              </li>
            );
          })}

          <li className="rm-stop" data-side={road.sides[count - 1]} data-kind="goal" style={{ left: u(road.points[count - 1].x), top: v(road.points[count - 1].y), '--f': 1, '--px': road.points[count - 1].x } as React.CSSProperties}>
            <span className="rm-goal-badge" aria-hidden>
              {goal ? <UniversityCrest uni={goal} size={wide ? 30 : 24} rounded="rounded-full" framed={false} /> : <GraduationCap />}
            </span>
            {goal ? (
              <span className="rm-label">
                <span className="rm-label-n">{t('route.road.goal')}</span>
                <span className="rm-label-name">{goalName}</span>
                {targetYear && <span className="rm-label-state">{targetYear}</span>}
              </span>
            ) : (
              <button type="button" onClick={onChooseGoal} className="rm-label rm-label-btn">
                <span className="rm-label-n">{t('route.road.goal')}</span>
                <span className="rm-label-name">{goalName}</span>
                <span className="rm-label-state rm-label-link">{t('route.road.chooseGoal')}</span>
              </button>
            )}
          </li>
        </ol>
      </div>
    </section>
  );
};
