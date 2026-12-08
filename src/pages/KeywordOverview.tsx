import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { api, LOCATIONS, type Overview, type Idea, type Serp, type Country } from '../lib/api';
import { volume, compact, money, percent, BAND_LABEL, band, BAND_COLOR, INTENT_LABEL, INTENT_STYLE, COMPETITION_LABEL } from '../lib/format';
import { SearchBar, ErrorNote, Diff, Trend, Skeleton } from '../components/Bits';
import { Toolbar } from '../components/Toolbar';
import { GoogleMark, AiStack } from '../components/Engines';
import { useCountUp, useReveal } from '../lib/motion';
import { cluster } from '../lib/cluster';
import { isCorrection } from '../lib/near';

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
      {title && <h3 className="mb-2 text-[13px] text-muted">{title}</h3>}
      {children}
    </section>
  );
}

/** Une ligne de répartition : libellé, barre, valeur. Même gabarit partout. */
function Row({
  lead, label, value, pct, color = 'var(--color-link)', delay = 0, grown, wide,
}: {
  lead: React.ReactNode; label: string; value: number | null; pct: number;
  color?: string; delay?: number; grown: boolean; wide?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5 text-[13.5px]">
      <span className={`${wide ? 'w-[58px]' : 'w-[18px]'} shrink-0 leading-none`}>{lead}</span>
      {label && <span className={`${wide ? 'w-[52px]' : 'w-[92px]'} shrink-0 truncate text-muted`}>{label}</span>}
      <div className="h-[7px] flex-1 rounded-sm bg-sunk">
        <div
          className="h-full rounded-sm"
          style={{
            width: grown ? `${pct}%` : '0%',
            background: color,
            transition: 'width 700ms cubic-bezier(.22,.8,.3,1)',
            transitionDelay: `${delay}ms`,
          }}
        />
      </div>
      <span className="readout w-12 shrink-0 text-right">{volume(value)}</span>
    </div>
  );
}

/** Passer a l'Explorateur sans perdre ce qu'on regardait : le mot-cle
    voyage, et la mesure en cours est mise de cote pour le retour. */
function goExplore(keyword: string, questions = false) {
  try {
    sessionStorage.setItem('vigie-explore', JSON.stringify({ keyword, questions }));
  } catch {}
  window.location.hash = '/explorateur';
}

export default function KeywordOverview() {
  const [kw, setKw] = useState('');
  const [loc, setLoc] = useState(2250);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [ideas, setIdeas] = useState<{
    variants: Idea[]; questions: Idea[]; variants_total: number; questions_total: number; available: number | null;
  } | null>(null);
  const [qs, setQs] = useState<{ rows: Idea[]; total: number; total_volume: number } | null>(null);
  const [serp, setSerp] = useState<Serp | null>(null);
  const [page, setPage] = useState(0);
  const [geo, setGeo] = useState<{ countries: Country[]; total: number } | null>(null);
  const [check, setCheck] = useState<{ volume: number | null } | null>(null);
  const [cBusy, setCBusy] = useState(false);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [month, setMonth] = useState(-1);

  /* Au retour de l'Explorateur, on retrouve la mesure telle qu'on l'a laissee. */
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('vigie-overview');
      if (!saved) return;
      const o = JSON.parse(saved);
      setKw(o.kw ?? ''); setLoc(o.loc ?? 2250); setData(o.data ?? null);
      setIdeas(o.ideas ?? null); setSerp(o.serp ?? null); setGeo(o.geo ?? null); setQs(o.qs ?? null);
    } catch {}
  }, []);
  useEffect(() => {
    if (!data) return;
    try {
      sessionStorage.setItem('vigie-overview', JSON.stringify({ kw, loc, data, ideas, serp, geo, qs }));
    } catch {}
  }, [kw, loc, data, ideas, serp, geo, qs]);

  const lang = LOCATIONS.find((l) => l.code === loc)?.lang ?? 'fr';
  const market = LOCATIONS.find((l) => l.code === loc)?.label ?? '';

  const shownVol = useCountUp(data?.volume ?? null, 760);
  const shownTotal = useCountUp(geo?.total ?? null, 760);
  const grown = useReveal(data?.keyword);
  const geoGrown = useReveal(geo?.total);

  /* Chaque mesure arrive quand elle arrive. La page garde sa forme des
     le premier affichage et montre ce qui manque, au lieu de paraitre
     finie alors que la SERP est encore en route. */
  const [meant, setMeant] = useState<string | null>(null);
  const [waiting, setWaiting] = useState({ ideas: false, serp: false, geo: false, qs: false, deep: false });
  const settle = (k: 'ideas' | 'serp' | 'geo' | 'qs' | 'deep') =>
    setWaiting((w) => ({ ...w, [k]: false }));

  async function run(forced?: number | unknown) {
    /* Appele depuis un bouton, l'argument est l'evenement de clic. */
    return measure(kw.trim(), typeof forced === 'number' ? forced : loc);
  }

  /* Choisir une suggestion mesure tout de suite : attendre que l'etat du
     champ ait rattrape le clic ferait mesurer le mot d'avant. */
  function pick(keyword: string) {
    setKw(keyword);
    measure(keyword, loc);
  }

  async function measure(q: string, where: number) {
    if (!q) return;
    const tongue = LOCATIONS.find((l) => l.code === where)?.lang ?? 'fr';
    setBusy(true); setErr(null);
    setData(null); setIdeas(null); setSerp(null); setGeo(null); setCheck(null); setMonth(-1); setPage(0); setQs(null);
    setMeant(null);
    /* La SERP est la plus lente des cinq : elle n'a aucune raison
       d'attendre que la vue d'ensemble soit revenue pour partir. */
    const l = { location_code: where, language_code: tongue };
    setWaiting({ ideas: true, serp: true, geo: true, qs: true, deep: true });
    api.ideas(q, l).then(setIdeas).catch(() => {}).finally(() => settle('ideas'));
    /* Deux lectures de la SERP. Les dix premiers resultats tiennent sur
       une page de Google et reviennent vite ; les cent continuent
       derriere et prennent la releve sans effacer ce qui est deja lu. */
    /* La premiere page dit ce que la SERP contient : l'estime de Google,
       ses blocs, ses questions. Les pages suivantes n'ajoutent que des
       positions, et Google y annonce un compte degonfle — 85 la ou la
       premiere page en annonce 755 millions — qu'il ne faut pas prendre
       pour l'autre. On garde donc l'entete de la premiere et la liste la
       plus longue, quel que soit l'ordre d'arrivee. */
    const longest = (a: Serp, b: Serp) => (a.items.length >= b.items.length ? a.items : b.items);
    api.serp(q, l, device, 10)
      .then((top) => setSerp((cur) => (cur ? { ...top, items: longest(cur, top) } : top)))
      .catch(() => {}).finally(() => settle('serp'));
    api.serp(q, l, device, 100)
      .then((deep) => setSerp((cur) => (cur ? { ...cur, items: longest(cur, deep) } : deep)))
      .catch(() => {}).finally(() => { settle('serp'); settle('deep'); });
    api.countries(q).then(setGeo).catch(() => {}).finally(() => settle('geo'));
    api.questions(q, l).then(setQs).catch(() => {}).finally(() => settle('qs'));
    try {
      const o = await api.overview(q, l);
      setData(o);
      /* Mesure blanche : la faute de frappe est l'explication la plus
         frequente, et Google sait ce qu'on voulait ecrire. */
      if (!o.volume) {
        api.suggest(q, l)
          .then((r) => setMeant(r.rows.find((x) => isCorrection(q, x)) ?? null))
          .catch(() => {});
      }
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

  const topGeo = geo ? Math.max(...geo.countries.map((c) => c.volume ?? 0), 1) : 1;

  return (
    <div className="pb-16">
      <Toolbar
        keyword={data?.keyword ?? ''}
        loc={loc} onLoc={setLoc}
        device={device} onDevice={setDevice}
        month={month} onMonth={setMonth}
        months={[...(data?.series ?? [])].reverse()}
        onRefresh={run} busy={busy}
      />
      <SearchBar value={kw} onChange={setKw} loc={loc} onLoc={setLoc} onSubmit={run} busy={busy} hideLoc
                 lang={lang} onPick={pick} />
      {err && <ErrorNote message={err} />}
      {busy && <Skeleton />}

      {data && (
        <div className="px-7">
          {meant && (
            <p className="mb-3 rounded-md border border-l-2 bg-surface px-4 py-2.5 text-[14px]"
               style={{ borderLeftColor: 'var(--color-amber)' }}>
              Aucun volume pour « {data.keyword} ». Vouliez-vous dire{' '}
              <button onClick={() => pick(meant)} className="font-semibold text-link hover:underline">
                {meant}
              </button>
              {' '}?
            </p>
          )}
          <div className="grid gap-4 lg:grid-cols-4">
            {/* Volume et difficulté */}
            <Card>
              <h3 className="text-[13px] text-muted">Volume</h3>
              <div className="readout mt-1 text-[34px] font-semibold leading-none tracking-tight">
                {month >= 0
                  ? volume([...data.series].reverse()[month]?.volume ?? null)
                  : volume(data.volume == null ? null : shownVol)}
              </div>
              {data.volume_note ? (
                <p className="mt-2 text-[12px] leading-snug text-muted">{data.volume_note}</p>
              ) : month >= 0 ? (
                <p className="mt-1.5 text-[12.5px] text-muted">
                  {[...data.series].reverse()[month]?.label}
                </p>
              ) : null}
              {/* La seconde mesure, celle qu'emploient les outils du marché. */}
              <div className="mt-2 flex items-baseline gap-2 border-t pt-2 text-[11.5px]">
                <span className="text-muted">Panel de navigation</span>
                <span className="readout font-medium">{volume(data.clickstream_volume)}</span>
              </div>
              <hr className="my-4" />
              <h3 className="text-[13px] text-muted">Difficulté du mot-clé</h3>
              <div className="mt-2 flex items-center gap-3">
                <Donut value={data.difficulty} />
                <div className="min-w-0">
                  <div className="text-[14px] font-medium">{BAND_LABEL[band(data.difficulty)]}</div>
                  <p className="mt-1 text-[12px] leading-snug text-muted">
                    {data.difficulty_note ?? 'Calculée sur les backlinks des dix premiers résultats.'}
                  </p>
                </div>
              </div>
            </Card>

            {/* Volume total par pays */}
            <Card title="Volume total">
              {geo ? (
                <>
                  <div className="readout mb-3 text-[29px] font-semibold leading-none tracking-tight">
                    {volume(shownTotal)}
                  </div>
                  <div className="space-y-1.5">
                    {geo.countries.map((c, i) => (
                      <button
                        key={c.code}
                        onClick={() => { setLoc(c.code); setTimeout(() => run(c.code), 0); }}
                        title={`Mesurer ${data.keyword} en ${c.label}`}
                        className={`-mx-1.5 block w-[calc(100%+0.75rem)] rounded px-1.5 py-0.5 text-left hover:bg-sunk ${
                          c.code === loc ? 'bg-sunk' : ''
                        }`}
                      >
                        <Row
                          lead={<span className="text-[13px]">{c.flag}</span>}
                          label={c.label}
                          value={c.volume}
                          pct={((c.volume ?? 0) / topGeo) * 100}
                          delay={i * 55}
                          grown={geoGrown}
                        />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2 py-6 text-[13.5px] text-muted">
                  <Loader2 size={14} className="animate-spin" /> Six pays en cours de mesure…
                </div>
              )}
              <hr className="my-4" />
              <h3 className="mb-2 text-[13px] text-muted">Assistants IA</h3>
              <Row
                lead={<AiStack size={12} />}
                label=""
                wide
                value={data.ai_volume}
                pct={data.volume ? Math.min(((data.ai_volume ?? 0) / data.volume) * 100, 100) : 0}
                color="var(--color-brass)"
                delay={160}
                grown={grown}
              />
              <p className="mt-2 text-[12px] leading-snug text-muted">
                {data.ai_note ??
                  `Agrégé sur les quatre assistants, non ventilé par moteur.`}
              </p>
            </Card>

            {/* Intention et tendance */}
            <div className="flex flex-col gap-4">
              <Card title="Intention">
                {data.intent ? (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13.5px] font-medium"
                    style={{
                      background: INTENT_STYLE[data.intent]?.bg ?? 'var(--color-sunk)',
                      color: INTENT_STYLE[data.intent]?.fg ?? 'var(--color-ink)',
                    }}
                  >
                    <span className="grid h-4 w-4 place-items-center rounded-sm bg-white/60 text-[10px] font-bold">
                      {INTENT_STYLE[data.intent]?.short ?? '?'}
                    </span>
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
                      <p className="mt-2 text-[12px] text-muted">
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
              <h3 className="text-[13px] text-muted">CPC</h3>
              <div className="readout mt-1 text-[29px] font-semibold leading-none">{money(data.cpc)}</div>
              <hr className="my-4" />
              <h3 className="text-[13px] text-muted">Densité de la concurrence</h3>
              <div className="mt-1 text-[17px] font-medium">
                {data.competition
                  ? COMPETITION_LABEL[data.competition] ?? data.competition.toLowerCase()
                  : <span className="text-muted">—</span>}
              </div>
              {data.competition_index != null && (
                <p className="mt-1 text-[12px] text-muted">indice {data.competition_index} sur 100</p>
              )}
              <hr className="my-4" />
              {check ? (
                <div className="text-[12.5px]">
                  <span className="text-muted">Google Ads en direct : </span>
                  <span className="readout">{volume(check.volume)}</span>
                </div>
              ) : (
                <button
                  onClick={verify}
                  disabled={cBusy}
                  className="flex items-center gap-1.5 text-[12.5px] text-link underline-offset-2 hover:underline disabled:opacity-40"
                  title="Interroge Google Ads en direct. Facturé 0,09 $."
                >
                  {cBusy ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
                  Recouper avec Google Ads
                </button>
              )}
            </Card>
          </div>

          {(ideas || waiting.ideas) && (
            <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              <IdeaList title="Variantes de mots-clés" rows={ideas?.variants.slice(0, 10) ?? []}
                        count={ideas ? ideas.available ?? ideas.variants.length : null}
                        total={ideas?.variants_total ?? null}
                        loading={!ideas}
                        onAll={ideas ? () => goExplore(data.keyword) : undefined} />
              <IdeaList
                title="Questions"
                rows={[
                  ...(serp?.paa ?? []).map((p) => ({
                    keyword: p.question, volume: null, difficulty: null, cpc: null, intent: null,
                  })),
                  ...(qs?.rows ?? []),
                ].slice(0, 10)}
                count={qs || serp ? (qs?.total ?? 0) + (serp?.paa.length ?? 0) : null}
                total={qs?.total_volume ?? null}
                loading={!qs && waiting.qs}
                onAll={qs ? () => goExplore(data.keyword, true) : undefined}
              />
              <Strategy rows={ideas?.variants ?? []} seed={data.keyword} loading={!ideas}
                        onAll={() => goExplore(data.keyword)} />
            </div>
          )}

          {!serp && waiting.serp && (
            <section className="card mt-4">
              <div className="flex items-center gap-2 px-4 py-3.5 text-[15px] font-semibold">
                Analyse de la SERP
                <Loader2 size={14} className="animate-spin text-muted" />
                <span className="text-[13px] font-normal text-muted">première page de Google en cours de lecture…</span>
              </div>
              <ol className="border-t">
                {Array.from({ length: 6 }, (_, i) => (
                  <li key={i} className="flex gap-3 border-b px-4 py-3 last:border-b-0">
                    <span className="h-3 w-7 shrink-0 rounded bg-sunk" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="h-3 rounded bg-sunk" style={{ width: `${70 - i * 6}%` }} />
                      <div className="h-2.5 w-32 rounded bg-sunk" />
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {serp && serp.items.length > 0 && (
            <section className="card mt-4">
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 px-4 py-3.5">
                <h3 className="text-[15px] font-semibold">Analyse de la SERP</h3>
                <div>
                  <div className="text-[12px] text-muted">Résultats</div>
                  <div className="readout text-[15px] font-semibold">
                    {serp.results_count == null ? '—' : volume(serp.results_count)}
                  </div>
                </div>
                {serp.features.length > 0 && (
                  <div>
                    <div className="text-[12px] text-muted">Fonctionnalités SERP</div>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      {serp.features.map((f) => (
                        <span key={f.id} className="rounded-md bg-sunk px-2 py-0.5 text-[12px]">{f.label}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Cent résultats, par dizaines, comme on les lit sur Google. */}
              <div className="flex flex-wrap gap-1 border-t px-4 py-2.5">
                {waiting.deep && (
                  <span className="flex items-center gap-1.5 px-1 text-[12.5px] text-muted">
                    <Loader2 size={12} className="animate-spin" /> lecture des cent résultats…
                  </span>
                )}
                {Array.from({ length: Math.ceil(serp.items.length / 10) }, (_, i) => (
                  <button
                    key={i}
                    onClick={() => setPage(i)}
                    aria-current={i === page ? 'page' : undefined}
                    className={`rounded-md border px-2.5 py-1 text-[12.5px] ${
                      i === page ? 'border-link bg-sunk font-medium text-ink' : 'text-muted hover:border-brass'
                    }`}
                  >
                    {i * 10 + 1}–{Math.min((i + 1) * 10, serp.items.length)}
                  </button>
                ))}
              </div>

              <ol className="border-t">
                {serp.items.slice(page * 10, page * 10 + 10).map((s) => (
                  <li key={s.rank} className="flex gap-3 border-b px-4 py-2.5 last:border-b-0">
                    <span className="readout w-7 shrink-0 pt-0.5 text-[13px] text-muted">{s.rank}</span>
                    <div className="min-w-0">
                      <a href={s.url} target="_blank" rel="noreferrer noopener"
                         className="inline-flex items-start gap-1 text-[14.5px] text-link hover:underline">
                        <span className="truncate">{s.title || s.url}</span>
                        <ExternalLink size={12} className="mt-1 shrink-0 opacity-50" />
                      </a>
                      <div className="truncate text-[12.5px] text-muted">{s.domain}</div>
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

/** Les variantes regroupees en sujets : chaque ligne est une page a ecrire. */
function Strategy({
  rows, seed, onAll, loading,
}: { rows: Idea[]; seed: string; onAll: () => void; loading?: boolean }) {
  const groups = cluster(rows, seed, 8);
  const top = Math.max(...groups.map((g) => g.volume), 1);
  return (
    <section className="card">
      <div className="px-4 pb-3 pt-4">
        <h3 className="text-[15px] font-semibold">Stratégie des mots-clés</h3>
        <p className="mt-1 text-[12.5px] leading-snug text-muted">
          Les variantes rassemblées par sujet. Une ligne, une page à écrire.
        </p>
      </div>
      {groups.length === 0 && loading ? (
        <ul className="border-t">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="border-b px-4 py-2.5 last:border-b-0">
              <div className="h-3 rounded bg-sunk" style={{ width: `${75 - i * 7}%` }} />
              <div className="mt-2 h-1.5 rounded-full bg-sunk" />
            </li>
          ))}
        </ul>
      ) : groups.length === 0 ? (
        <p className="border-t px-4 py-4 text-[13.5px] text-muted">
          Trop peu de variantes mesurées pour dégager des sujets.
        </p>
      ) : (
        <ul className="border-t">
          {groups.map((g) => (
            <li key={g.theme} className="border-b px-4 py-2.5 last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[13.5px]" title={g.head}>{g.head}</span>
                <span className="readout shrink-0 text-[13px] font-medium">{compact(g.volume)}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-[5px] flex-1 rounded-sm bg-sunk">
                  <div className="h-full rounded-sm"
                       style={{
                         width: `${(g.volume / top) * 100}%`,
                         background: g.difficulty == null ? 'var(--color-rule)' : BAND_COLOR[band(g.difficulty)],
                       }} />
                </div>
                <span className="text-[11.5px] text-muted">
                  {g.count} mots-clés{g.difficulty != null && ` · KD ${g.difficulty}`}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button onClick={onAll} className="w-full border-t py-2.5 text-[13.5px] text-link hover:underline">
        Afficher tous les groupes
      </button>
    </section>
  );
}

function IdeaList({
  title, rows, count, total, onAll, loading,
}: {
  title: string; rows: Idea[]; count: number | null; total: number | null;
  onAll?: () => void; loading?: boolean;
}) {
  return (
    <section className="card">
      <div className="px-4 pb-3 pt-4">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        <div className="mt-1.5 flex items-baseline gap-2.5">
          <span className="readout text-[28px] font-semibold leading-none tracking-tight text-link">
            {count == null ? <span className="inline-block h-6 w-12 translate-y-1 rounded bg-sunk" /> : compact(count)}
          </span>
          <span className="text-[14px] text-muted">
            Volume total :{' '}
            {total == null
              ? <span className="inline-block h-4 w-10 translate-y-0.5 rounded bg-sunk" />
              : <span className="readout font-semibold text-ink">{compact(total)}</span>}
          </span>
        </div>
      </div>
      {rows.length === 0 && loading ? (
        <ul className="border-t">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-b-0">
              <div className="h-3 flex-1 rounded bg-sunk" style={{ width: `${80 - i * 8}%` }} />
              <div className="h-3 w-8 rounded bg-sunk" />
            </li>
          ))}
        </ul>
      ) : rows.length === 0 ? (
        <p className="border-t px-4 py-4 text-[13.5px] text-muted">Aucune pour ce mot-clé.</p>
      ) : (
        <table className="w-full border-t text-[14px]">
          <thead>
            <tr className="border-b text-left text-[12px] text-muted">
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
                <td className="py-2 pr-4 text-right"><Diff value={r.difficulty} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {onAll && (count ?? 0) > rows.length && (
        <button onClick={onAll}
                className="w-full border-t py-2.5 text-[13.5px] text-link hover:underline">
          Afficher les {volume(count)} mots-clés dans l'Explorateur
        </button>
      )}
    </section>
  );
}
