import { useState, type ReactNode } from 'react';
import { useReveal } from '../lib/motion';
import { Search, TriangleAlert, Loader2 } from 'lucide-react';
import { LOCATIONS } from '../lib/api';
import { band, BAND_COLOR, BAND_LABEL, volume as fmtVol } from '../lib/format';

export function PageHead({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-6 border-b px-7 py-4">
      <div>
        <h1 className="text-[19px] font-semibold tracking-tight">{title}</h1>
        {sub && <p className="mt-0.5 max-w-[62ch] text-[14px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function SearchBar({
  value,
  onChange,
  loc,
  onLoc,
  onSubmit,
  busy,
  placeholder = 'Un mot-clé…',
  multiline,
  hideLoc,
}: {
  value: string;
  onChange: (v: string) => void;
  loc: number;
  onLoc: (c: number) => void;
  onSubmit: () => void;
  busy?: boolean;
  placeholder?: string;
  multiline?: boolean;
  hideLoc?: boolean;
}) {
  const Field = multiline ? 'textarea' : 'input';
  return (
    <div className="flex items-stretch gap-2 px-7 py-4">
      <Field
        rows={multiline ? 7 : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e: any) => onChange(e.target.value)}
        onKeyDown={(e: any) => {
          if (!multiline && e.key === 'Enter') onSubmit();
        }}
        className={`flex-1 rounded-md border bg-surface px-3 text-[15px] outline-none placeholder:text-muted focus:border-brass ${
          multiline ? 'py-2 leading-relaxed' : 'h-11'
        }`}
      />
      <div className={multiline ? 'flex flex-col gap-2' : 'flex gap-2'}>
        {!hideLoc && <select
          value={loc}
          onChange={(e) => onLoc(Number(e.target.value))}
          className="h-11 rounded-md border bg-surface px-2.5 text-[13px] outline-none focus:border-brass"
          aria-label="Marché"
        >
          {LOCATIONS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>}
        <button
          onClick={onSubmit}
          disabled={busy || !value.trim()}
          className="flex h-11 items-center justify-center gap-2 rounded-md bg-brass px-5 text-[14px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
          {busy ? 'Mesure…' : 'Mesurer'}
        </button>
      </div>
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div className="mx-7 mb-5 flex items-start gap-2.5 rounded-md border border-l-2 bg-surface px-4 py-3" style={{ borderLeftColor: 'var(--color-needle)' }}>
      <TriangleAlert size={16} style={{ color: 'var(--color-needle)' }} className="mt-px shrink-0" />
      <p className="text-[14px] leading-relaxed">{message}</p>
    </div>
  );
}

/** Une difficulte absente ne vaut pas zero : elle se dit. */
export function Diff({ value, note }: { value: number | null; note?: string | null }) {
  const b = band(value);
  if (value == null)
    return (
      <span className="text-[13px] text-muted" title={note ?? 'Non mesurée'}>
        —
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full" style={{ background: BAND_COLOR[b] }} />
      <span className="readout text-[13px]">{value}</span>
    </span>
  );
}

export function Trend({ series, peak }: { series: { label: string; volume: number }[]; peak: { label: string } | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const grown = useReveal(series);
  if (!series.length) return null;
  const max = Math.max(...series.map((s) => s.volume), 1);
  const shown = hover != null ? series[hover] : null;
  return (
    <div>
      <div className="flex items-end gap-[3px]" style={{ height: 68 }}>
        {series.map((s, i) => {
          const isPeak = peak?.label.startsWith(s.label.split(' ')[0]) && s.volume === max;
          return (
            <button
              key={i}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="group relative flex-1"
              style={{ height: '100%' }}
              aria-label={`${s.label} : ${fmtVol(s.volume)}`}
            >
              <span
                className="absolute bottom-0 w-full rounded-t-[1px]"
                style={{
                  height: grown ? `${Math.max((s.volume / max) * 100, 2)}%` : '0%',
                  background: isPeak || hover === i ? 'var(--color-brass)' : 'var(--color-rule)',
                  transition: 'height 520ms cubic-bezier(.22,.8,.3,1), background 160ms',
                  transitionDelay: `${Math.min(i * 22, 400)}ms`,
                }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-baseline justify-between text-[11px] text-muted">
        <span>{series[0].label}</span>
        <span className="readout text-ink">{shown ? `${shown.label} · ${fmtVol(shown.volume)}` : ''}</span>
        <span>{series[series.length - 1].label}</span>
      </div>
    </div>
  );
}

export { BAND_LABEL, band };

/** Ossature affichee pendant la mesure : la page garde sa forme. */
export function Skeleton() {
  return (
    <div className="grid gap-4 px-7 lg:grid-cols-4" aria-busy="true" aria-label="Mesure en cours">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="card p-4">
          <div className="h-3 w-20 rounded bg-sunk" />
          <div className="mt-3 h-7 w-28 rounded bg-sunk" />
          <div className="mt-4 space-y-2">
            <div className="h-2.5 w-full rounded bg-sunk" />
            <div className="h-2.5 w-4/5 rounded bg-sunk" />
            <div className="h-2.5 w-2/3 rounded bg-sunk" />
          </div>
          <style>{`@keyframes vigie-pulse{0%,100%{opacity:1}50%{opacity:.45}}`}</style>
        </div>
      ))}
      <style>{`
        [aria-busy="true"] .bg-sunk { animation: vigie-pulse 1.4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { [aria-busy="true"] .bg-sunk { animation: none; } }
      `}</style>
    </div>
  );
}
