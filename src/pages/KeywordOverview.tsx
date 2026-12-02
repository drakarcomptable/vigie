import { useState } from 'react';
import { Globe2, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { api, LOCATIONS, type Overview, type Idea, type SerpItem, type Market } from '../lib/api';
import { volume, money, percent, BAND_LABEL, band, INTENT_LABEL, COMPETITION_LABEL } from '../lib/format';
import { PageHead, SearchBar, ErrorNote, Diff, Trend } from '../components/Bits';

function Cell({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string | null }) {
  return (
    <div className="px-5 py-4">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="mt-1.5 text-[17px] font-medium">{children}</div>
      {hint && <p className="mt-1.5 max-w-[34ch] text-[11px] leading-snug text-muted">{hint}</p>}
    </div>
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
    setData(null);
    setIdeas(null);
    setSerp(null);
    setMarkets(null);
    setCheck(null);
    try {
      const o = await api.overview(q, { location_code: loc, language_code: lang });
      setData(o);
      /* Les complements arrivent ensuite : la mesure principale s'affiche sans attendre. */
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

  return (
    <div className="pb-16">
      <PageHead
        title="Vue d'ensemble d'un mot-clé"
        sub="Volume de recherche, difficulté calculée sur les backlinks du top 10, intention et saisonnalité. Recoupez avec Google Ads en direct quand un chiffre surprend."
      />
      <SearchBar value={kw} onChange={setKw} loc={loc} onLoc={setLoc} onSubmit={run} busy={busy} />
      {err && <ErrorNote message={err} />}

      {!data && !busy && !err && (
        <div className="mx-7 border bg-surface px-6 py-10">
          <p className="max-w-[56ch] text-[14px] leading-relaxed text-muted">
            Entrez un mot-clé pour relever son volume. Chaque chiffre affiché vient d'une mesure&nbsp;; rien n'est
            estimé. Quand une donnée manque, Vigie écrit pourquoi plutôt que d'afficher zéro.
          </p>
        </div>
      )}

      {data && (
        <div className="px-7">
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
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

          {/* Le bloc d'instruments : un seul encadrement, divise par filets. */}
          <div className="grid grid-cols-1 border bg-surface md:grid-cols-[1.35fr_1fr_1fr_1fr] [&>*]:border-rule [&>*+*]:border-t md:[&>*+*]:border-l md:[&>*+*]:border-t-0">
            <div className="px-5 py-4">
              <div className="text-[11px] text-muted">Volume mensuel</div>
              <div className="readout mt-1.5 text-[32px] leading-none font-semibold tracking-tight">{volume(data.volume)}</div>
              {data.volume_note ? (
                <p className="mt-2 max-w-[32ch] text-[11px] leading-snug text-muted">{data.volume_note}</p>
              ) : (
                <div className="mt-2 text-[11.5px] text-muted">
                  recherches par mois en {market}
                  {data.change != null && (
                    <span style={{ color: data.change >= 0 ? 'var(--color-kelp)' : 'var(--color-needle)' }}>
                      {' '}· {percent(data.change)} sur 3 mois
                    </span>
                  )}
                </div>
              )}
              {/* Deux sources valent mieux qu'une quand un chiffre surprend. */}
              {check ? (
                <div className="mt-3 border-t pt-2.5 text-[11.5px]">
                  <span className="text-muted">Google Ads en direct : </span>
                  <span className="readout">{volume(check.volume)}</span>
                  {check.volume !== data.volume && (
                    <span className="ml-1 text-muted">— écart avec la mesure ci-dessus, la SERP tranche</span>
                  )}
                </div>
              ) : (
                <button
                  onClick={verify}
                  disabled={cBusy}
                  className="mt-3 flex items-center gap-1.5 text-[11.5px] text-muted underline-offset-2 hover:text-brass hover:underline disabled:opacity-40"
                  title="Interroge Google Ads en direct. Facturé 0,09 $."
                >
                  {cBusy ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
                  Recouper avec Google Ads
                </button>
              )}
            </div>
            <Cell label="Difficulté" hint={data.difficulty_note}>
              {data.difficulty == null ? (
                <span className="text-muted">—</span>
              ) : (
                <span className="flex items-baseline gap-2">
                  <Diff value={data.difficulty} />
                  <span className="text-[12px] font-normal text-muted">{BAND_LABEL[band(data.difficulty)]}</span>
                </span>
              )}
            </Cell>
            <Cell label="Coût par clic" hint={data.competition ? `Concurrence publicitaire ${COMPETITION_LABEL[data.competition] ?? data.competition.toLowerCase()}` : null}>
              <span className="readout">{money(data.cpc)}</span>
            </Cell>
            <Cell label="Intention" hint={data.peak ? `Pic en ${data.peak.label}` : null}>
              {data.intent ? INTENT_LABEL[data.intent] ?? data.intent : <span className="text-muted">—</span>}
            </Cell>
          </div>

          {data.series.length > 0 && (
            <section className="mt-6 border bg-surface px-5 py-4">
              <div className="mb-3 flex items-baseline justify-between">
                <h3 className="text-[13px] font-semibold">Saisonnalité</h3>
                {data.peak && (
                  <span className="text-[12px] text-muted">
                    sommet en <span className="text-ink">{data.peak.label}</span> à{' '}
                    <span className="readout text-ink">{volume(data.peak.volume)}</span>
                  </span>
                )}
              </div>
              <Trend series={data.series} peak={data.peak} />
            </section>
          )}

          <section className="mt-6 border bg-surface">
            <div className="flex items-center justify-between px-5 py-3.5">
              <div>
                <h3 className="text-[13px] font-semibold">Autres marchés</h3>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Sept marchés francophones interrogés un par un. Facturé à l'appel, donc à la demande.
                </p>
              </div>
              {!markets && (
                <button
                  onClick={loadMarkets}
                  disabled={mBusy}
                  className="flex items-center gap-2 border px-3 py-1.5 text-[12.5px] hover:border-brass disabled:opacity-40"
                >
                  {mBusy ? <Loader2 size={14} className="animate-spin" /> : <Globe2 size={14} />}
                  {mBusy ? 'Mesure…' : 'Mesurer les marchés'}
                </button>
              )}
            </div>
            {markets && (
              <div className="border-t">
                {markets.markets.map((m) => (
                  <div key={m.code} className="flex items-center gap-4 border-b px-5 py-2 last:border-b-0">
                    <span className="w-28 text-[13px]">{m.label}</span>
                    <div className="h-[6px] flex-1 bg-sunk">
                      <div
                        className="h-full bg-brass"
                        style={{ width: `${markets.total ? ((m.volume ?? 0) / Math.max(...markets.markets.map((x) => x.volume ?? 0), 1)) * 100 : 0}%` }}
                      />
                    </div>
                    <span className="readout w-20 text-right text-[13px]">
                      {m.unavailable ? <span className="text-muted">n/d</span> : volume(m.volume)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {ideas && (ideas.variants.length > 0 || ideas.questions.length > 0) && (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <IdeaList title="Variantes" rows={ideas.variants.slice(0, 12)} total={ideas.variants.length} />
              <IdeaList title="Questions" rows={ideas.questions.slice(0, 12)} total={ideas.questions.length} />
            </div>
          )}

          {serp && serp.length > 0 && (
            <section className="mt-6 border bg-surface">
              <div className="px-5 py-3.5">
                <h3 className="text-[13px] font-semibold">Ce que Google affiche</h3>
                <p className="mt-0.5 max-w-[64ch] text-[11.5px] leading-snug text-muted">
                  La seule preuve de ce que veut dire une requête. Si ces pages ne parlent pas de votre métier, le
                  volume ne vous appartient pas.
                </p>
              </div>
              <ol className="border-t">
                {serp.map((s) => (
                  <li key={s.rank} className="flex gap-3 border-b px-5 py-2.5 last:border-b-0">
                    <span className="readout w-5 shrink-0 pt-0.5 text-[12px] text-muted">{s.rank}</span>
                    <div className="min-w-0">
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-start gap-1 text-[13.5px] hover:text-brass"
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
    <section className="border bg-surface">
      <div className="flex items-baseline justify-between px-5 py-3.5">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <span className="text-[11.5px] text-muted">{total} trouvées</span>
      </div>
      {rows.length === 0 ? (
        <p className="border-t px-5 py-4 text-[12.5px] text-muted">Aucune pour ce mot-clé.</p>
      ) : (
        <table className="w-full border-t text-[13px]">
          <tbody>
            {rows.map((r) => (
              <tr key={r.keyword} className="border-b last:border-b-0">
                <td className="max-w-0 truncate px-5 py-2">{r.keyword}</td>
                <td className="readout w-20 py-2 pr-3 text-right">{volume(r.volume)}</td>
                <td className="w-16 py-2 pr-5 text-right">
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
