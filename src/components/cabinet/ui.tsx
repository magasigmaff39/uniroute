import React, { useRef } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/** Title block every cabinet section starts with: where you are, what this page is for. */
export const SectionHeader: React.FC<{ kicker: string; title: string; subtitle?: string; aside?: React.ReactNode }> = ({ kicker, title, subtitle, aside }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
    <div className="min-w-0">
      <p className="ar-kicker mb-2.5">{kicker}</p>
      <h1 className="text-[1.75rem] sm:text-[2.125rem] leading-[1.12] font-bold tracking-[-0.026em] text-slate-950 dark:text-white [text-wrap:balance]">{title}</h1>
      {subtitle && <p className="text-sm sm:text-[15px] text-slate-500 dark:text-zinc-400 mt-2 max-w-2xl leading-relaxed">{subtitle}</p>}
    </div>
    {aside && <div className="shrink-0">{aside}</div>}
  </div>
);

/** Tabs inside a section: a hairline with an underlined active tab. Arrow keys move between them, as tabs should. */
export function SectionTabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[] }) {
  const listRef = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const i = items.findIndex((item) => item.id === value);
    const next = items[(i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
    onChange(next.id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
  };
  return (
    <div ref={listRef} role="tablist" onKeyDown={onKeyDown} className="ar-tabs">
      {items.map((item) => (
        <button key={item.id} type="button" role="tab" data-tab={item.id} aria-selected={value === item.id} tabIndex={value === item.id ? 0 : -1} onClick={() => onChange(item.id)} className="ar-tab">
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Shown instead of a section that has nothing to compute from yet — one sentence and one button. */
export const EmptyState: React.FC<{ icon: React.ReactNode; title: string; text?: string; cta?: string; onClick?: () => void; children?: React.ReactNode }> = ({ icon, title, text, cta, onClick, children }) => (
  <div className="ar-empty py-12">
    <span className="ar-empty-mark">{icon}</span>
    <h2 className="text-lg font-semibold text-slate-950 dark:text-white mt-4 [text-wrap:balance]">{title}</h2>
    {text && <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1.5 max-w-md leading-relaxed">{text}</p>}
    {cta && onClick && (
      <button type="button" onClick={onClick} className="ar-btn ar-btn-primary mt-6">
        {cta}
      </button>
    )}
    {children}
  </div>
);

/** A request failed: what happened, and the way to try again. Announced to screen readers. */
export const ErrorState: React.FC<{ title: string; text?: string; retry?: string; onRetry?: () => void }> = ({ title, text, retry, onRetry }) => (
  <div role="alert" className="ar-empty py-10 !border-solid !border-[var(--color-rose-200)] dark:!border-rose-500/30">
    <span className="ar-empty-mark !border-[var(--color-rose-200)] !text-rose-600 dark:!border-rose-500/30 dark:!text-rose-300">
      <AlertTriangle className="w-5 h-5" />
    </span>
    <p className="text-[15px] font-semibold text-slate-950 dark:text-white mt-3">{title}</p>
    {text && <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-md leading-relaxed">{text}</p>}
    {retry && onRetry && (
      <button type="button" onClick={onRetry} className="ar-btn ar-btn-secondary mt-4">
        <RotateCcw /> {retry}
      </button>
    )}
  </div>
);

/** Thin progress bar with a label and a percentage. */
export const Meter: React.FC<{ value: number; label?: string; tone?: 'blue' | 'emerald' }> = ({ value, label, tone = 'blue' }) => (
  <div>
    {label && (
      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1.5">
        <span>{label}</span>
        <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">{Math.round(value)}%</span>
      </div>
    )}
    <div className="h-1.5 rounded-[3px] bg-slate-100 dark:bg-zinc-800 overflow-hidden">
      <div className={`h-full rounded-[3px] transition-[width] duration-700 ${tone === 'emerald' ? 'bg-emerald-500' : 'bg-[var(--brand)]'}`} style={{ width: `${Math.max(3, Math.min(100, value))}%` }} />
    </div>
  </div>
);
