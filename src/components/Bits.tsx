import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useReveal } from '../lib/motion';
import { Search, TriangleAlert, Loader2 } from 'lucide-react';
import { api, LOCATIONS } from '../lib/api';
import { band, BAND_COLOR, BAND_LABEL, volume as fmtVol } from '../lib/format';
import { isCorrection } from '../lib/near';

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

/** Ce que Google propose pour ce qui vient d'etre tape. On attend une
    pause de 450 ms avant de demander : chaque appel se paie, et personne
    ne veut payer une suggestion par lettre frappee. */
function useHints(value: string, loc: number, lang?: string) {
  const [rows, setRows] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const q = value.trim();
    if (!lang || q.length < 3) { setRows([]); setLoading(false); return; }
    const mine = ++seq.current;
    const id = setTimeout(() => {
      setLoading(true);
      api.suggest(q, { location_code: loc, language_code: lang })
        /* Une reponse en retard ne doit pas ecraser une plus recente. */
        .then((r) => { if (mine === seq.current) setRows(r.rows); })
        .catch(() => {})
        .finally(() => { if (mine === seq.current) setLoading(false); });
    }, 450);
    return () => clearTimeout(id);
  }, [value, loc, lang]);
  return { rows, loading };
}

/** Ce qui a ete tape reste discret, ce que Google ajoute ressort. Une
    correction ne commence pas par ce qu'on a tape : elle ressort donc
    en entier, et c'est bien ce qu'on veut voir. */
function Mark({ text, typed }: { text: string; typed: string }) {
  const t = typed.trim().toLowerCase();
  let i = 0;
  while (i < t.length && i < text.length && t[i] === text[i]) i++;
  if (i < 2) return <span className="truncate font-semibold">{text}</span>;
  return (
    <span className="truncate">
      {text.slice(0, i)}
      <span className="font-semibold">{text.slice(i)}</span>
    </span>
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
  lang,
  onPick,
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
  /** Fourni, il allume les suggestions de Google sous le champ. */
  lang?: string;
  onPick?: (keyword: string) => void;
}) {
  const Field = multiline ? 'textarea' : 'input';
  const { rows: hints, loading: hinting } = useHints(multiline ? '' : value, loc, lang);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const live = open && hints.length > 0 && !busy;

  /* Le mot-cle a change sous les doigts : la selection d'hier ne vaut plus. */
  useEffect(() => { setCursor(-1); }, [hints]);

  const choose = (v: string) => {
    setOpen(false); setCursor(-1);
    onChange(v);
    onPick ? onPick(v) : onSubmit();
  };

  return (
    <div className="flex items-stretch gap-2 px-7 py-4">
      <div className="relative flex-1">
      <Field
        rows={multiline ? 7 : undefined}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e: any) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e: any) => {
          if (multiline) return;
          if (e.key === 'ArrowDown' && live) {
            e.preventDefault(); setCursor((c) => (c + 1) % hints.length); return;
          }
          if (e.key === 'ArrowUp' && live) {
            e.preventDefault(); setCursor((c) => (c <= 0 ? hints.length - 1 : c - 1)); return;
          }
          if (e.key === 'Escape') { setOpen(false); return; }
          if (e.key === 'Enter') {
            if (live && cursor >= 0) { e.preventDefault(); choose(hints[cursor]); return; }
            setOpen(false);
            onSubmit();
          }
        }}
        className={`w-full rounded-md border bg-surface px-3 text-[15px] outline-none placeholder:text-muted focus:border-brass ${
          multiline ? 'py-2 leading-relaxed' : 'h-11'
        }`}
      />
      {/* Google met deux bonnes secondes a repondre : un champ muet
          pendant ce temps-la passe pour un champ casse. */}
      {hinting && !multiline && (
        <Loader2 size={14} className="absolute right-3 top-[14px] animate-spin text-muted" />
      )}
      {live && (
        <ul className="absolute left-0 right-0 top-[46px] z-30 overflow-hidden rounded-md border bg-surface shadow-lg">
          {hints.map((h, i) => (
            <li key={h}>
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(h)}
                onMouseEnter={() => setCursor(i)}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[14.5px] ${
                  i === cursor ? 'bg-sunk' : ''
                }`}
              >
                <Search size={13} className="shrink-0 opacity-40" />
                <Mark text={h} typed={value} />
                {/* La correction est celle qui ressemble le plus a ce
                    qu'on a tape : c'est aussi celle qu'on voit le moins,
                    puisque tout y est deja. Autant la nommer. */}
                {isCorrection(value, h) && (
                  <span className="ml-auto shrink-0 text-[11.5px] text-muted">correction</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      </div>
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
