import { useMemo, useRef, useState, useEffect } from 'react';
import { ArrowLeft, ChevronDown, Loader2, Search, X } from 'lucide-react';
import { LOCATIONS } from '../lib/api';
import { volume, compact, money, INTENT_LABEL, INTENT_STYLE, BAND_COLOR, band } from '../lib/format';
import { ErrorNote } from '../components/Bits';

type Row = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  competition: number | null;
  intent: string | null;
  features: number | null;
};

type Mode = 'related' | 'phrase' | 'exact';

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: 'related', label: 'Requête large', hint: 'Tout le champ sémantique, au-delà des mots exacts' },
  { id: 'phrase', label: 'Expression exacte', hint: 'Les mots-clés qui contiennent la phrase' },
  { id: 'exact', label: 'Mot-clé exact', hint: 'La correspondance stricte' },
];

const LANGS = [
  { code: 'fr', label: 'Français' }, { code: 'en', label: 'Anglais' },
  { code: 'es', label: 'Espagnol' }, { code: 'de', label: 'Allemand' },
  { code: 'it', label: 'Italien' }, { code: 'pt', label: 'Portugais' },
  { code: 'nl', label: 'Néerlandais' }, { code: 'ru', label: 'Russe' },
  { code: 'tr', label: 'Turc' }, { code: 'pl', label: 'Polonais' },
];

const VOLUMES: [string, number, number][] = [
  ['100 001+', 100001, Infinity], ['10 001 – 100 000', 10001, 100000],
  ['1 001 – 10 000', 1001, 10000], ['101 – 1 000', 101, 1000],
  ['11 – 100', 11, 100], ['1 – 10', 1, 10],
];

const KDS: [string, number, number][] = [
  ['Très difficile', 85, 100], ['Difficile', 70, 84], ['Pas facile', 50, 69],
  ['Possible', 30, 49], ['Facile', 15, 29], ['Très facile', 0, 14],
];

const QUESTION =
  /^(comment|pourquoi|quel|quelle|quels|quelles|qui |quand|o[uù] |est-ce|combien|que |qu'|c'est quoi|liste|donne|trouve|cherche|je cherche|je recherche|what|how|why|where|when|which|who|is |are |can |should |does )/i;

/** Un filtre qui s'ouvre au clic et se ferme au clic ailleurs. */
function Filter({
  label, active, children, wide,
}: { label: string; active: boolean; children: React.ReactNode; wide?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);
  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] ${
          active ? 'border-link bg-brass-soft font-medium text-ink' : 'text-muted hover:border-brass'
        }`}
      >
        {label} <ChevronDown size={13} className="opacity-60" />
      </button>
      {open && (
        <div
          className={`absolute left-0 top-full z-20 mt-1 ${wide ? 'w-[300px]' : 'w-[216px]'} card p-2.5 shadow-lg`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function Range({
  from, to, onFrom, onTo,
}: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }) {
  return (
    <div className="mt-2 border-t pt-2.5">
      <div className="mb-1.5 text-[12px] text-muted">Plage personnalisée</div>
      <div className="flex gap-1.5">
        <input value={from} onChange={(e) => onFrom(e.target.value)} placeholder="De"
               className="w-full rounded-md border bg-surface px-2 py-1 text-[13px] outline-none focus:border-brass" />
        <input value={to} onChange={(e) => onTo(e.target.value)} placeholder="À"
               className="w-full rounded-md border bg-surface px-2 py-1 text-[13px] outline-none focus:border-brass" />
      </div>
    </div>
  );
}

export default function Explorer() {
  const [kw, setKw] = useState('');
  const [loc, setLoc] = useState(2250);
  const [lang, setLang] = useState('fr');
  const [mode, setMode] = useState<Mode>('related');
  const [onlyQuestions, setOnlyQuestions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [seed, setSeed] = useState('');
  const [incomplete, setIncomplete] = useState<string[] | null>(null);

  const [vol, setVol] = useState<[number, number] | null>(null);
  const [volFrom, setVolFrom] = useState(''); const [volTo, setVolTo] = useState('');
  const [kd, setKd] = useState<[number, number] | null>(null);
  const [kdFrom, setKdFrom] = useState(''); const [kdTo, setKdTo] = useState('');
  const [intents, setIntents] = useState<string[]>([]);
  const [cpcFrom, setCpcFrom] = useState(''); const [cpcTo, setCpcTo] = useState('');
  const [include, setInclude] = useState(''); const [exclude, setExclude] = useState('');
  const [wordsFrom, setWordsFrom] = useState(''); const [wordsTo, setWordsTo] = useState('');
  const [groupBy, setGroupBy] = useState<'count' | 'volume'>('count');
  const [groupLimit, setGroupLimit] = useState(10);
  const [word, setWord] = useState<string | null>(null);

  /* Arrive depuis la vue d'ensemble : le mot-cle suit, l'exploration part seule. */
  useEffect(() => {
    try {
      const pending = sessionStorage.getItem('vigie-explore');
      if (!pending) return;
      sessionStorage.removeItem('vigie-explore');
      /* Une version precedente deposait le mot-cle nu : un onglet reste
         ouvert depuis hier ne doit pas faire trebucher la lecture. */
      const { keyword, questions } = pending.startsWith('{')
        ? JSON.parse(pending)
        : { keyword: pending, questions: false };
      setKw(keyword);
      setOnlyQuestions(Boolean(questions));
      setTimeout(() => runWith(keyword, 'related', Boolean(questions)), 0);
    } catch {}
  }, []);

  async function run(m: Mode = mode) {
    return runWith(kw.trim(), m, onlyQuestions);
  }

  /* L'onglet Questions ne tamise pas la liste large : il interroge le
     recolteur dedie, qui filtre cote serveur sur les mots interrogatifs. */
  async function runWith(q: string, m: Mode = mode, questions = onlyQuestions) {
    if (!q) return;
    setBusy(true); setErr(null); setRows(null); setWord(null);
    try {
      const path = questions ? '/api/keyword/questions' : '/api/keywords/magic';
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: q, location_code: loc, language_code: lang, mode: m }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `Erreur ${res.status}`);
      setRows(json.rows);
      setIncomplete(json.incomplete ?? null);
      setSeed(q);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const shown = useMemo(() => {
    let r = rows ?? [];
    const vMin = volFrom ? +volFrom : vol?.[0];
    const vMax = volTo ? +volTo : vol?.[1];
    if (vMin != null) r = r.filter((x) => (x.volume ?? 0) >= vMin);
    if (vMax != null && Number.isFinite(vMax)) r = r.filter((x) => (x.volume ?? 0) <= vMax);
    const kMin = kdFrom ? +kdFrom : kd?.[0];
    const kMax = kdTo ? +kdTo : kd?.[1];
    if (kMin != null) r = r.filter((x) => x.difficulty != null && x.difficulty >= kMin);
    if (kMax != null) r = r.filter((x) => x.difficulty != null && x.difficulty <= kMax);
    if (intents.length) r = r.filter((x) => x.intent && intents.includes(x.intent));
    if (cpcFrom) r = r.filter((x) => (x.cpc ?? 0) >= +cpcFrom);
    if (cpcTo) r = r.filter((x) => (x.cpc ?? 0) <= +cpcTo);
    const inc = include.split(/[,\n]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (inc.length) r = r.filter((x) => inc.every((w) => x.keyword.includes(w)));
    const exc = exclude.split(/[,\n]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (exc.length) r = r.filter((x) => !exc.some((w) => x.keyword.includes(w)));
    if (wordsFrom) r = r.filter((x) => x.keyword.split(/\s+/).length >= +wordsFrom);
    if (wordsTo) r = r.filter((x) => x.keyword.split(/\s+/).length <= +wordsTo);
    if (word) r = r.filter((x) => x.keyword.split(/\s+/).includes(word));
    return [...r].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
  }, [rows, vol, volFrom, volTo, kd, kdFrom, kdTo, intents, cpcFrom, cpcTo, include, exclude, wordsFrom, wordsTo, word]);

  const totalVol = shown.reduce((n, r) => n + (r.volume ?? 0), 0);
  const withKd = shown.filter((r) => r.difficulty != null);
  const avgKd = withKd.length ? Math.round(withKd.reduce((n, r) => n + (r.difficulty ?? 0), 0) / withKd.length) : null;

  /* Le panneau de gauche : les mots qui reviennent, par nombre ou par volume. */
  const groups = useMemo(() => {
    const STOP = new Set(['de', 'la', 'le', 'les', 'du', 'des', 'en', 'un', 'une', 'et', 'pour', 'à', 'a', 'au', 'aux', 'sur']);
    const m = new Map<string, { n: number; v: number }>();
    for (const r of shown)
      for (const w of new Set(r.keyword.split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))) {
        const g = m.get(w) ?? { n: 0, v: 0 };
        g.n += 1; g.v += r.volume ?? 0; m.set(w, g);
      }
    return [...m.entries()].sort((a, b) =>
      groupBy === 'count' ? b[1].n - a[1].n : b[1].v - a[1].v,
    );
  }, [shown, groupBy]);

  return (
    <div className="pb-16">
      <div className="border-b px-7 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-[21px] font-semibold tracking-tight">
            <span className="text-muted">Explorateur :</span> {seed || <span className="text-muted">—</span>}
          </h1>
          <button onClick={() => { window.location.hash = '/mots-cles'; }}
                  className="flex items-center gap-1 text-[13.5px] text-link hover:underline">
            <ArrowLeft size={14} /> Retour à la vue d'ensemble
          </button>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]">
          <span className="text-muted">Base de données :</span>
          <select value={loc} onChange={(e) => setLoc(Number(e.target.value))}
                  className="cursor-pointer bg-transparent text-link outline-none">
            {LOCATIONS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          <span className="text-muted">Langue :</span>
          <select value={lang} onChange={(e) => setLang(e.target.value)}
                  className="cursor-pointer bg-transparent text-link outline-none">
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          <span className="text-muted">Devise : USD</span>
        </div>
      </div>

      <div className="flex items-stretch gap-2 px-7 py-4">
        <input
          value={kw}
          onChange={(e) => setKw(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && run()}
          placeholder="Un mot-clé…"
          className="h-11 flex-1 rounded-md border bg-surface px-3 text-[15px] outline-none placeholder:text-muted focus:border-brass"
        />
        <button onClick={() => run()} disabled={busy || !kw.trim()}
                className="flex h-11 items-center gap-2 rounded-md bg-brass px-5 text-[14px] font-semibold text-white hover:opacity-90 disabled:opacity-40">
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
          {busy ? 'Exploration…' : 'Explorer'}
        </button>
      </div>

      {/* Onglets et modes de correspondance */}
      <div className="flex flex-wrap items-center gap-2 px-7 pb-3">
        <div className="flex rounded-md border">
          {[['Tous', false], ['Questions', true]].map(([l, q]) => (
            <button key={String(l)}
                    onClick={() => { setOnlyQuestions(q as boolean); if (seed) runWith(seed, mode, q as boolean); }}
                    className={`px-3.5 py-1.5 text-[13px] first:rounded-l-md last:rounded-r-md ${
                      onlyQuestions === q ? 'bg-sunk font-medium text-ink' : 'text-muted hover:text-ink'}`}>
              {l as string}
            </button>
          ))}
        </div>
        <div className={`flex rounded-md border ${onlyQuestions ? 'pointer-events-none opacity-40' : ''}`}>
          {MODES.map((m) => (
            <button key={m.id} title={m.hint}
                    onClick={() => { setMode(m.id); if (seed) run(m.id); }}
                    className={`px-3.5 py-1.5 text-[13px] first:rounded-l-md last:rounded-r-md ${
                      mode === m.id ? 'bg-sunk font-medium text-ink' : 'text-muted hover:text-ink'}`}>
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap gap-2 px-7 pb-4">
        <Filter label="Volume" active={!!vol || !!volFrom || !!volTo}>
          {VOLUMES.map(([l, a, b]) => (
            <button key={l} onClick={() => { setVol([a, b]); setVolFrom(''); setVolTo(''); }}
                    className={`block w-full rounded px-2 py-1.5 text-left text-[13px] hover:bg-sunk ${
                      vol?.[0] === a ? 'font-medium text-ink' : 'text-muted'}`}>{l}</button>
          ))}
          <Range from={volFrom} to={volTo} onFrom={(v) => { setVolFrom(v); setVol(null); }} onTo={(v) => { setVolTo(v); setVol(null); }} />
        </Filter>

        <Filter label="KD %" active={!!kd || !!kdFrom || !!kdTo}>
          {KDS.map(([l, a, b]) => (
            <button key={l} onClick={() => { setKd([a, b]); setKdFrom(''); setKdTo(''); }}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[13px] hover:bg-sunk">
              <span className={kd?.[0] === a ? 'font-medium text-ink' : 'text-muted'}>{l}</span>
              <span className="readout text-[12px] text-muted">{a}–{b} %</span>
            </button>
          ))}
          <Range from={kdFrom} to={kdTo} onFrom={(v) => { setKdFrom(v); setKd(null); }} onTo={(v) => { setKdTo(v); setKd(null); }} />
        </Filter>

        <Filter label="Intention" active={intents.length > 0}>
          {Object.keys(INTENT_STYLE).map((i) => (
            <label key={i} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-sunk">
              <input type="checkbox" checked={intents.includes(i)}
                     onChange={(e) => setIntents((p) => e.target.checked ? [...p, i] : p.filter((x) => x !== i))} />
              <span className="grid h-4 w-4 place-items-center rounded-sm text-[10px] font-bold"
                    style={{ background: INTENT_STYLE[i].bg, color: INTENT_STYLE[i].fg }}>
                {INTENT_STYLE[i].short}
              </span>
              {INTENT_LABEL[i]}
            </label>
          ))}
        </Filter>

        <Filter label="CPC (USD)" active={!!cpcFrom || !!cpcTo}>
          <Range from={cpcFrom} to={cpcTo} onFrom={setCpcFrom} onTo={setCpcTo} />
        </Filter>

        <Filter label="Inclure les mots-clés" active={!!include} wide>
          <p className="mb-2 text-[12px] leading-snug text-muted">
            Séparez par des virgules ou un par ligne. Tous doivent être présents.
          </p>
          <textarea value={include} onChange={(e) => setInclude(e.target.value)} rows={4}
                    className="w-full rounded-md border bg-surface p-2 text-[13px] outline-none focus:border-brass" />
        </Filter>

        <Filter label="Exclure les mots-clés" active={!!exclude} wide>
          <p className="mb-2 text-[12px] leading-snug text-muted">
            Séparez par des virgules ou un par ligne. Aucun ne doit apparaître.
          </p>
          <textarea value={exclude} onChange={(e) => setExclude(e.target.value)} rows={4}
                    className="w-full rounded-md border bg-surface p-2 text-[13px] outline-none focus:border-brass" />
        </Filter>

        <Filter label="Filtres avancés" active={!!wordsFrom || !!wordsTo} wide>
          <div className="text-[12px] text-muted">Nombre de mots</div>
          <div className="mt-1.5 flex gap-1.5">
            <input value={wordsFrom} onChange={(e) => setWordsFrom(e.target.value)} placeholder="De"
                   className="w-full rounded-md border bg-surface px-2 py-1 text-[13px] outline-none focus:border-brass" />
            <input value={wordsTo} onChange={(e) => setWordsTo(e.target.value)} placeholder="À"
                   className="w-full rounded-md border bg-surface px-2 py-1 text-[13px] outline-none focus:border-brass" />
          </div>
        </Filter>
      </div>

      {err && <ErrorNote message={err} />}

      {rows && (
        <div className="grid gap-4 px-7 lg:grid-cols-[232px_minmax(0,1fr)]">
          {/* Les mots qui reviennent */}
          <aside className="card h-fit">
            <div className="flex border-b">
              {(['count', 'volume'] as const).map((g) => (
                <button key={g} onClick={() => setGroupBy(g)}
                        className={`flex-1 py-2 text-[13px] ${groupBy === g ? 'font-medium text-ink' : 'text-muted hover:text-ink'}`}>
                  {g === 'count' ? 'Par nombre' : 'Par volume'}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between border-b px-3 py-2 text-[13px]">
              <button onClick={() => setWord(null)} className={word ? 'text-link hover:underline' : 'font-medium'}>
                Tous les mots-clés
              </button>
              <span className="readout font-semibold">
                {groupBy === 'count' ? volume(shown.length) : compact(totalVol)}
              </span>
            </div>
            {groups.slice(0, groupLimit).map(([w, g]) => (
              <button key={w} onClick={() => setWord(w === word ? null : w)}
                      className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-[13px] hover:bg-sunk ${
                        w === word ? 'bg-sunk font-medium text-ink' : 'text-muted'}`}>
                <span className="truncate">{w}</span>
                <span className="readout">{groupBy === 'count' ? g.n : compact(g.v)}</span>
              </button>
            ))}
            {groups.length > groupLimit && (
              <button onClick={() => setGroupLimit((n) => n + 20)}
                      className="w-full border-t py-2 text-[13px] text-link hover:underline">
                Afficher plus
              </button>
            )}
          </aside>

          {/* Le tableau */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-7 gap-y-1 border-b px-4 py-3 text-[13.5px]">
              <span className="text-muted">
                Tous les mots-clés : <span className="readout font-semibold text-ink">{volume(shown.length)}</span>
              </span>
              <span className="text-muted">
                Volume total : <span className="readout font-semibold text-ink">{compact(totalVol)}</span>
              </span>
              <span className="text-muted">
                KD moyen : <span className="readout font-semibold text-ink">{avgKd == null ? 'n/a' : `${avgKd} %`}</span>
              </span>
              {incomplete && (
                <span className="text-[12.5px]" style={{ color: 'var(--color-amber)' }}>
                  Liste partielle : la salve « {incomplete.join(', ')} » a été refusée.
                </span>
              )}
              {word && (
                <button onClick={() => setWord(null)} className="ml-auto flex items-center gap-1 text-[13px] text-link hover:underline">
                  <X size={13} /> filtre « {word} »
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[14px]">
                <thead>
                  <tr className="border-b text-left text-[12px] text-muted">
                    <th className="px-4 py-2.5 font-medium">Mot-clé</th>
                    <th className="w-24 py-2.5 font-medium">Intention</th>
                    <th className="w-24 py-2.5 pr-3 text-right font-medium">Volume</th>
                    <th className="w-20 py-2.5 pr-3 text-right font-medium">KD %</th>
                    <th className="w-24 py-2.5 pr-3 text-right font-medium">CPC</th>
                    <th className="w-16 py-2.5 pr-4 text-right font-medium">FS</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, 200).map((r) => (
                    <tr key={r.keyword} className="border-b last:border-b-0">
                      <td className="max-w-0 truncate px-4 py-2">{r.keyword}</td>
                      <td className="py-2">
                        {r.intent && INTENT_STYLE[r.intent] ? (
                          <span className="grid h-5 w-5 place-items-center rounded-sm text-[11px] font-bold"
                                style={{ background: INTENT_STYLE[r.intent].bg, color: INTENT_STYLE[r.intent].fg }}
                                title={INTENT_LABEL[r.intent]}>
                            {INTENT_STYLE[r.intent].short}
                          </span>
                        ) : <span className="text-muted">—</span>}
                      </td>
                      <td className="readout py-2 pr-3 text-right">{volume(r.volume)}</td>
                      <td className="py-2 pr-3 text-right">
                        {r.difficulty == null ? <span className="text-muted">—</span> : (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="readout">{r.difficulty}</span>
                            <span className="h-2 w-2 rounded-full" style={{ background: BAND_COLOR[band(r.difficulty)] }} />
                          </span>
                        )}
                      </td>
                      <td className="readout py-2 pr-3 text-right">{money(r.cpc)}</td>
                      <td className="readout py-2 pr-4 text-right text-muted">{r.features ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {shown.length === 0 && (
              <p className="px-4 py-6 text-[13.5px] text-muted">
                Aucun mot-clé ne passe ces filtres. Élargissez-les, ou changez de mode de correspondance.
              </p>
            )}
            {shown.length > 200 && (
              <p className="border-t px-4 py-2.5 text-[12.5px] text-muted">
                200 premiers affichés sur {volume(shown.length)}. Affinez les filtres pour voir le reste.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
