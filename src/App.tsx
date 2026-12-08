import { useEffect, useState } from 'react';
import { Radar, BarChart3, MapPin, FileText, ClipboardList, Moon, Sun, Wallet } from 'lucide-react';
import { RAILS, findItem, type Rail } from './nav';
import { useRoute } from './lib/router';
import { api } from './lib/api';
import KeywordOverview from './pages/KeywordOverview';
import BatchAnalysis from './pages/BatchAnalysis';
import Explorer from './pages/Explorer';
import Soon from './pages/Soon';

const ICONS: Record<string, typeof Radar> = { Radar, BarChart3, MapPin, FileText, ClipboardList };

function useTheme() {
  const [dark, setDark] = useState(() => localStorage.getItem('vigie-theme') === 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem('vigie-theme', dark ? 'dark' : 'light');
    } catch {}
  }, [dark]);
  return [dark, setDark] as const;
}

function Balance() {
  const [b, setB] = useState<number | null>(null);
  useEffect(() => {
    api.account().then((a) => setB(a?.balance ?? null)).catch(() => {});
  }, []);
  if (b == null) return null;
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-muted" title="Solde DataForSEO restant">
      <Wallet size={13} />
      <span className="readout">{b.toFixed(2)} $</span>
    </div>
  );
}

export default function App() {
  const [route, go] = useRoute();
  const [dark, setDark] = useTheme();
  const found = findItem(route);
  const [railId, setRailId] = useState<string>(found?.rail.id ?? 'seo');
  useEffect(() => {
    if (found) setRailId(found.rail.id);
  }, [route]);
  const rail: Rail = RAILS.find((r) => r.id === railId) ?? RAILS[0];

  return (
    <div className="flex h-screen overflow-hidden bg-paper text-ink">
      {/* Rail : la coque du navire, toujours sombre, quel que soit le theme. */}
      <nav className="flex w-[76px] shrink-0 flex-col items-center gap-0.5 border-r bg-hull py-3" aria-label="Sections">
        <button
          onClick={() => go('mots-cles')}
          className="mb-3 grid h-9 w-9 place-items-center rounded-md text-brass"
          title="Vigie — accueil"
        >
          <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden fill="none">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.4" opacity=".45" />
            <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.6" />
            <path
              d="M12 1.6v3.4M12 19v3.4M1.6 12h3.4M19 12h3.4"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <span className="sr-only">Vigie</span>
        </button>
        {RAILS.map((r) => {
          const Icon = ICONS[r.icon] ?? Radar;
          const on = r.id === railId;
          return (
            <button
              key={r.id}
              onClick={() => {
                setRailId(r.id);
                const first = r.groups[0]?.items[0];
                if (first) go(first.id);
              }}
              aria-current={on ? 'page' : undefined}
              className={`flex w-[64px] flex-col items-center gap-1 rounded-md px-1 py-2 text-[10px] leading-[1.15] transition-colors ${
                on ? 'bg-sunk font-medium text-ink' : 'text-muted hover:bg-sunk hover:text-ink'
              }`}
            >
              <Icon size={17} strokeWidth={1.7} />
              <span className="text-center">{r.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Menu de section */}
      <aside className="flex w-[232px] shrink-0 flex-col border-r bg-surface" aria-label={rail.label}>
        <div className="flex h-[52px] items-center justify-between border-b px-4">
          <span className="text-[14px] font-semibold tracking-tight">{rail.label}</span>
          <button
            onClick={() => setDark(!dark)}
            className="grid h-7 w-7 place-items-center rounded-sm text-muted hover:text-ink"
            title={dark ? 'Passer en clair' : 'Passer en sombre'}
          >
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          {rail.groups.map((g, i) => (
            <div key={i} className="mb-1">
              {g.title && (
                <div className="px-4 pb-1 pt-3 text-[12px] font-medium text-muted">{g.title}</div>
              )}
              {g.items.map((it) => {
                const on = it.id === route;
                return (
                  <button
                    key={it.id}
                    onClick={() => go(it.id)}
                    aria-current={on ? 'page' : undefined}
                    className={`mx-2 flex w-[calc(100%-1rem)] items-center gap-2 rounded-md py-[6px] pl-3 pr-2.5 text-left text-[13.5px] transition-colors ${
                      on ? 'bg-sunk font-medium text-ink' : 'text-muted hover:bg-sunk hover:text-ink'
                    }`}
                  >
                    <span className="flex-1 truncate">{it.label}</span>
                    {!it.ready && (
                      <span
                        className="h-[5px] w-[5px] shrink-0 rounded-full bg-rule"
                        title="Pas encore construit"
                        aria-label="Pas encore construit"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t px-4 py-2.5">
          <span className="text-[11px] text-muted">Données DataForSEO</span>
          <Balance />
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        {route === 'mots-cles' ? (
          <KeywordOverview />
        ) : route === 'lots' ? (
          <BatchAnalysis />
        ) : route === 'explorateur' ? (
          <Explorer />
        ) : (
          <Soon id={route} onGo={go} />
        )}
      </main>
    </div>
  );
}
