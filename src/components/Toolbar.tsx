import { Monitor, Smartphone, RotateCw, FileDown, ChevronDown } from 'lucide-react';
import { LOCATIONS } from '../lib/api';

const FLAGS: Record<number, string> = {
  2250: '🇫🇷', 2056: '🇧🇪', 2756: '🇨🇭', 2124: '🇨🇦',
  2638: '🇷🇪', 2480: '🇲🇺', 2450: '🇲🇬', 2826: '🇬🇧', 2840: '🇺🇸',
};

/** Un sélecteur qui ne ressemble pas à un sélecteur : la valeur se lit,
    le chevron dit qu'elle se change. */
function Chip({
  children, onChange, value, options, title,
}: {
  children: React.ReactNode; value: string | number; title?: string;
  onChange: (v: string) => void;
  options: { value: string | number; label: string }[];
}) {
  return (
    <span className="relative inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[14px] text-link hover:bg-sunk" title={title}>
      {children}
      <ChevronDown size={13} className="opacity-60" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
        aria-label={title}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </span>
  );
}

export function Toolbar({
  keyword, loc, onLoc, device, onDevice, month, onMonth, months, onRefresh, busy,
}: {
  keyword: string;
  loc: number; onLoc: (c: number) => void;
  device: 'desktop' | 'mobile'; onDevice: (d: 'desktop' | 'mobile') => void;
  month: number; onMonth: (i: number) => void;
  months: { label: string; volume: number }[];
  onRefresh: () => void; busy: boolean;
}) {
  const today = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const place = LOCATIONS.find((l) => l.code === loc);

  return (
    <div className="border-b px-7 py-3 print:border-0">
      <h1 className="text-[21px] font-semibold tracking-tight">
        <span className="text-muted">Vue d'ensemble des mots-clés :</span>{' '}
        {keyword || <span className="text-muted">—</span>}
      </h1>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1">
        <Chip
          value={loc}
          title="Marché"
          onChange={(v) => onLoc(Number(v))}
          options={LOCATIONS.map((l) => ({ value: l.code, label: l.label }))}
        >
          <span>{FLAGS[loc] ?? '🌍'}</span>
          <span>{place?.label}</span>
        </Chip>

        <Chip
          value={device}
          title="Appareil"
          onChange={(v) => onDevice(v as 'desktop' | 'mobile')}
          options={[
            { value: 'desktop', label: 'Ordinateur' },
            { value: 'mobile', label: 'Mobile' },
          ]}
        >
          {device === 'mobile' ? <Smartphone size={14} /> : <Monitor size={14} />}
          <span>{device === 'mobile' ? 'Mobile' : 'Ordinateur'}</span>
        </Chip>

        <Chip
          value={month}
          title="Période"
          onChange={(v) => onMonth(Number(v))}
          options={[
            { value: -1, label: `${today} — état actuel` },
            ...months.map((m, i) => ({ value: i, label: m.label })),
          ]}
        >
          <span>{month < 0 ? today : months[month]?.label}</span>
        </Chip>

        <span
          className="rounded-md px-2 py-1 text-[14px] text-muted"
          title="DataForSEO exprime ses coûts par clic en dollars. Aucune conversion n'est appliquée."
        >
          USD
        </span>

        <span className="ml-auto flex items-center gap-2 print:hidden">
          <button
            onClick={onRefresh}
            disabled={busy || !keyword}
            className="flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] hover:border-brass disabled:opacity-40"
          >
            <RotateCw size={13} className={busy ? 'animate-spin' : ''} /> Mettre à jour
          </button>
          <button
            onClick={() => window.print()}
            disabled={!keyword}
            className="flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] hover:border-brass disabled:opacity-40"
          >
            <FileDown size={13} /> Exporter en PDF
          </button>
        </span>
      </div>
    </div>
  );
}
