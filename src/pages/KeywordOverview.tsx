import { useState } from 'react';
import { Globe2, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { api, LOCATIONS, type Overview, type Idea, type SerpItem, type Market } from '../lib/api';
import { volume, money, percent, BAND_LABEL, band, BAND_COLOR, INTENT_LABEL, COMPETITION_LABEL } from '../lib/format';
import { PageHead, SearchBar, ErrorNote, Diff, Trend, Skeleton } from '../components/Bits';
import { useCountUp, useReveal } from '../lib/motion';
import { GoogleMark, AiStack } from '../components/Engines';

/** Jauge circulaire : la difficulte se lit avant d'etre lue. */
function Donut({ value }: { value: number | null }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = value ?? 0;
  const filled = useReveal(value);
  const shown = useCountUp(value, 760);
  const color = value == null ? 'var(--color-rule)' : BAND_COLOR[band(value)];
  return (
    <div className="relative grid h-[68px] w-[68px] shrink-0 place-items-center">
      <svg width="68" height="68" viewBox="0 0 68 68" className="-rotate-90">
        <circle cx="34" cy="34" r={r} fill="none" stroke="var(--color-sunk)" strokeWidth="7" />
        {value != null && (
          <circle
            cx="34" cy="34" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
            strokeDasharray={`${filled ? (pct / 100) * c : 0} ${c}`}
            style={{ transition: 'stroke-dasharray 760ms cubic-bezier(.22,.8,.3,1)' }}
          />
        )}
      </svg>
      <span className="readout absolute text-[17px] font-semibold">
        {value == null ? <span className="text-muted">—</span> : `${shown ?? 0}%`}
      </span>
    </div>
  );
}

function Card({ title, children, className = '' }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-4 ${className}`}>
      {title && <h3 className="mb-2 text-[12px] text-muted">{title}</h3>}
      {children}
    </section>
  );
}

export default function KeywordOverview() {
  const [kw, setKw] = useState('');
  const [loc, setLoc] = useState(2250);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [ideas, setIdeas] = useState<{ variants: Idea[]; questions: Idea[] } | null>(null);
  const [serp, setSerp] = useState<SerpItem[] | null>(null);
  const [markets, setMarkets] = useState<{ markets: Market[]; total: number } | null>(null);
  const [mBusy, setMBusy] = useState(false);
  const [check, setCheck] = useState<{ volume: number | null; cost: number } | null>(null);
  const [cBusy, setCBusy] = useState(false);

  const lang = LOCATIONS.find((l) => l.code === loc)?.lang ?? 'fr';
  const market = LOCATIONS.find((l) => l.code === loc)?.label ?? '';

  async function run() {
    const q = kw.trim();
    if (!q) return;
    setBusy(true);
    setErr(null);
    setData(null); setIdeas(null); setSerp(null); setMarkets(null); setCheck(null);
    try {
      const o = await api.overview(q, { location_code: loc, language_code: lang });
      setData(o);
      api.ideas(q, { location_code: loc, language_code: lang }).then(setIdeas).catch(() => {});
      api.serp(q, { location_code: loc, language_code: lang }).then((s) => setSerp(s.items)).catch(() => {});
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!data) return;
    setCBusy(true);
    try {
      setCheck(await api.verify(data.keyword, { location_code: loc, language_code: lang }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setCBusy(false);
    }
  }

  async function loadMarkets() {
    if (!data) return;
    setMBusy(true);
    try {
      setMarkets(await api.markets(data.keyword));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setMBusy(false);
    }
  }

  const maxMk = markets ? Math.max(...markets.markets.map((m) => m.volume ?? 0), 1) : 1;
  /* Les chiffres montent jusqu'a leur valeur, les barres poussent. */
  const shownVol = useCountUp(data?.volume ?? null, 760);
  const shownAi = useCountUp(data?.ai_volume ?? null, 760);
  const grown = useReveal(data?.keyword);

  return (
    <div className="pb-16">
      <PageHead
        title="Vue d'ensemble d'un mot-clé"
        sub="Volume de recherche, difficulté calculée sur les backlinks du top 10, intention et saisonnalité. Recoupez avec Google Ads en direct quand un chiffre surprend."
      />
      <SearchBar value={kw} onChange={setKw} loc={loc} onLoc={setLoc} onSubmit={run} busy={busy} />
      {err && <ErrorNote message={err} />}

      {busy && <Skeleton />}

      {!data && !busy && !err && (
        <div className="mx-7 card px-6 py-10">
          <p className="max-w-[58ch] text-[14px] leading-relaxed text-muted">
            Entrez un mot-clé pour relever son volume. Chaque chiffre affiché vient d'une mesure&nbsp;;
            rien n'est estimé. Quand une donnée manque, Vigie écrit pourquoi plutôt que d'afficher zéro.
          </p>
        </div>
      )}

      {data && (
        <div className="px-7">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-[22px] font-semibold tracking-tight">{data.keyword}</h2>
            <span className="text-[12px] text-muted">
              {market} · {data.months} mois d'historique · {data.cost.toFixed(4)} $ consommés
            </span>
            {data.probed && (
              <span className="text-[11px] text-muted" title="Google Ads refuse la virgule dans un mot-clé.">
                interrogé sous « {data.probed} »
              </span>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-4">
            {/* Volume et difficulté */}
            <Card>
              <h3 className="text-[12px] text-muted">Volume</h3>
              <div className="readout mt-1 text-[30px] font-semibold leading-none tracking-tight">
                {volume(data.volume == null ? null : shownVol)}
              </div>
              {data.volume_note ? (
                <p className="mt-2 text-[11px] leading-snug text-muted">{data.volume_note}</p>
              ) : (
                <p className="mt-1.5 text-[11.5px] text-muted">
                  en {market}
                  {data.change != null && (
                    <span style={{ color: data.change >= 0 ? 'var(--color-kelp)' : 'var(--color-needle)' }}>
                      {' '}· {percent(data.change)} sur 3 mois
                    </span>
                  )}
                </p>
              )}
              <hr className="my-4" />
              <h3 className="text-[12px] text-muted">Difficulté du mot-clé</h3>
              <div className="mt-2 flex items-center gap-3">
                <Donut value={data.difficulty} />
                <div className="min-w-0">
                  <div className="text-[13px] font-medium">{BAND_LABEL[band(data.difficulty)]}</div>
                  <p className="mt-1 text-[11px] leading-snug text-muted">
                    {data.difficulty_note ?? 'Calculée sur les profils de backlinks des dix premiers résultats.'}
                  </p>
                </div>
              </div>
            </Card>

            {/* Volume par moteur, puis par marché */}
            <Card title="Volume par moteur">
              {(() => {
                const g = data.volume ?? 0;
                const a = data.ai_volume ?? 0;
                const top = Math.max(g, a, 1);
                const share = g > 0 && data.ai_volume != null ? (a / g) * 100 : null;
                return (
                  <div>
                    <div className="flex items-center gap-2.5 text-[12.5px]">
                      <GoogleMark size={15} />
                      <span className="w-[86px] shrink-0 text-muted">Google</span>
                      <div className="h-[7px] flex-1 rounded-sm bg-sunk">
                        <div
                          className="h-full rounded-sm bg-link"
                          style={{ width: grown ? `${(g / top) * 100}%` : '0%', transition: 'width 700ms cubic-bezier(.22,.8,.3,1)' }}
                        />
                      </div>
                      <span className="readout w-12 shrink-0 text-right">{volume(data.volume)}</span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2.5 text-[12.5px]">
                      <AiStack size={13} />
                      <span className="w-[86px] shrink-0 text-muted">Assistants IA</span>
                      <div className="h-[7px] flex-1 rounded-sm bg-sunk">
                        <div
                          className="h-full rounded-sm bg-brass"
                          style={{ width: grown ? `${(a / top) * 100}%` : '0%', transition: 'width 700ms cubic-bezier(.22,.8,.3,1)', transitionDelay: '110ms' }}
                        />
                      </div>
                      <span className="readout w-12 shrink-0 text-right">
                        {volume(data.ai_volume == null ? null : shownAi)}
                      </span>
                    </div>
                    <p className="mt-2.5 text-[11px] leading-snug text-muted">
                      {data.ai_note
                        ? data.ai_note
                        : share != null
                          ? `L'IA pèse ${share.toFixed(1)} % de la demande Google sur ce mot-clé. Volume agrégé sur les quatre assistants, non ventilé par moteur.`
                          : 'Volume agrégé sur les quatre assistants, non ventilé par moteur.'}
                    </p>
                  </div>
                );
              })()}
              <hr className="my-4" />
              <h3 className="mb-2 text-[12px] text-muted">Volume par marché</h3>
              {markets ? (
                <div className="space-y-1.5">
                  {markets.markets.slice(0, 5).map((m) => (
                    <div key={m.code} className="flex items-center gap-2.5 text-[12px]">
                      <span className="w-[86px] shrink-0 truncate text-muted">{m.label}</span>
                      <div className="h-[6px] flex-1 rounded-sm bg-sunk">
                        <div
                          className="h-full rounded-sm bg-link"
                          style={{ width: `${((m.volume ?? 0) / maxMk) * 100}%`, transition: 'width 620ms cubic-bezier(.22,.8,.3,1)' }}
                        />
                      </div>
                      <span className="readout w-12 shrink-0 text-right">
                        {m.unavailable ? <span className="text-muted">n/d</span> : volume(m.volume)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <button
                  onClick={loadMarkets}
                  disabled={mBusy}
                  className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-[12.5px] hover:border-brass disabled:opacity-40"
                >
                  {mBusy ? <Loader2 size={14} className="animate-spin" /> : <Globe2 size={14} />}
                  {mBusy ? 'Mesure…' : 'Mesurer sept marchés'}
                </button>
              )}
            </Card>

            {/* Intention et tendance */}
            <div className="flex flex-col gap-4">
              <Card title="Intention">
                {data.intent ? (
                  <span
                    className="inline-block rounded-full px-2.5 py-1 text-[12.5px] font-medium"
                    style={{ background: 'var(--color-brass-soft)', color: 'var(--color-kelp)' }}
                  >
                    {INTENT_LABEL[data.intent] ?? data.intent}
                  </span>
                ) : (
                  <span className="text-[13px] text-muted">—</span>
                )}
              </Card>
              <Card title="Tendance" className="flex-1">
                {data.series.length > 0 ? (
                  <>
                    <Trend series={data.series} peak={data.peak} />
                    {data.peak && (
                      <p className="mt-2 text-[11px] text-muted">
                        sommet en {data.peak.label} à{' '}
                        <span className="readout text-ink">{volume(data.peak.volume)}</span>
                      </p>
                    )}
                  </>
                ) : (
                  <span className="text-[13px] text-muted">—</span>
                )}
              </Card>
            </div>

            {/* Coûts publicitaires */}
            <Card>
              <h3 className="text-[12px] text-muted">CPC</h3>
              <div className="readout mt-1 text-[26px] font-semibold leading-none">{money(data.cpc)}</div>
              <hr className="my-4" />
              <h3 className="text-[12px] text-muted">Densité de la concurrence</h3>
              <div className="mt-1 text-[16px] font-medium">
                {data.competition
                  ? COMPETITION_LABEL[data.competition] ?? data.competition.toLowerCase()
                  : <span className="text-muted">—</span>}
              </div>
              <hr className="my-4" />
              {check ? (
                <div className="text-[11.5px]">
                  <span className="text-muted">Google Ads en direct : </span>
                  <span className="readout">{volume(check.volume)}</span>
                  {check.volume !== data.volume && (
                    <p className="mt-1 leading-snug text-muted">Écart avec la mesure ci-contre : la SERP tranche.</p>
                  )}
                </div>
              ) : (
                <button
                  onClick={verify}
                  disabled={cBusy}
                  className="flex items-center gap-1.5 text-[11.5px] text-link underline-offset-2 hover:underline disabled:opacity-40"
                  title="Interroge Google Ads en direct. Facturé 0,09 $."
                >
                  {cBusy ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
                  Recouper avec Google Ads
                </button>
              )}
            </Card>
          </div>

          {ideas && (ideas.variants.length > 0 || ideas.questions.length > 0) && (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <IdeaList title="Variantes de mots-clés" rows={ideas.variants.slice(0, 10)} total={ideas.variants.length} />
              <IdeaList title="Questions" rows={ideas.questions.slice(0, 10)} total={ideas.questions.length} />
            </div>
          )}

          {serp && serp.length > 0 && (
            <section className="card mt-4">
              <div className="p-4">
                <h3 className="text-[13px] font-semibold">Analyse de la SERP</h3>
                <p className="mt-1 max-w-[70ch] text-[11.5px] leading-snug text-muted">
                  La seule preuve de ce que veut dire une requête. Si ces pages ne parlent pas de votre métier,
                  le volume ne vous appartient pas.
                </p>
              </div>
              <ol className="border-t">
                {serp.map((s) => (
                  <li key={s.rank} className="flex gap-3 border-b px-4 py-2.5 last:border-b-0">
                    <span className="readout w-5 shrink-0 pt-0.5 text-[12px] text-muted">{s.rank}</span>
                    <div className="min-w-0">
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-start gap-1 text-[13.5px] text-link hover:underline"
                      >
                        <span className="truncate">{s.title || s.url}</span>
                        <ExternalLink size={12} className="mt-1 shrink-0 opacity-50" />
                      </a>
                      <div className="truncate text-[11.5px] text-muted">{s.domain}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function IdeaList({ title, rows, total }: { title: string; rows: Idea[]; total: number }) {
  return (
    <section className="card">
      <div className="flex items-baseline justify-between p-4">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <span className="text-[11.5px] text-muted">{total} trouvées</span>
      </div>
      {rows.length === 0 ? (
        <p className="border-t px-4 py-4 text-[12.5px] text-muted">Aucune pour ce mot-clé.</p>
      ) : (
        <table className="w-full border-t text-[13px]">
          <thead>
            <tr className="border-b text-left text-[11px] text-muted">
              <th className="px-4 py-2 font-medium">Mot-clé</th>
              <th className="w-20 py-2 pr-3 text-right font-medium">Volume</th>
              <th className="w-16 py-2 pr-4 text-right font-medium">KD</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.keyword} className="border-b last:border-b-0">
                <td className="max-w-0 truncate px-4 py-2">{r.keyword}</td>
                <td className="readout py-2 pr-3 text-right">{volume(r.volume)}</td>
                <td className="py-2 pr-4 text-right">
                  <Diff value={r.difficulty} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
