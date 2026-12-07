import { useState } from 'react';
import { api, LOCATIONS, type Idea } from '../lib/api';
import { volume, money, INTENT_LABEL } from '../lib/format';
import { PageHead, SearchBar, ErrorNote, Diff } from '../components/Bits';

type Sort = 'volume' | 'difficulty';

export default function Explorer() {
  const [kw, setKw] = useState('');
  const [loc, setLoc] = useState(2250);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<Idea[] | null>(null);
  const [onlyMeasured, setOnlyMeasured] = useState(true);
  const [sort, setSort] = useState<Sort>('volume');

  const lang = LOCATIONS.find((l) => l.code === loc)?.lang ?? 'fr';

  async function run() {
    if (!kw.trim()) return;
    setBusy(true);
    setErr(null);
    setRows(null);
    try {
      const r = await api.ideas(kw.trim(), { location_code: loc, language_code: lang });
      setRows([...r.variants, ...r.questions]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const shown = (rows ?? [])
    .filter((r) => (onlyMeasured ? (r.volume ?? 0) > 0 : true))
    .sort((a, b) =>
      sort === 'volume' ? (b.volume ?? -1) - (a.volume ?? -1) : (a.difficulty ?? 999) - (b.difficulty ?? 999),
    );

  return (
    <div className="pb-16">
      <PageHead
        title="Explorateur"
        sub="Partez d'un mot-clé, Vigie remonte ce que les gens tapent réellement autour. Ce qui n'a pas de volume reste masqué par défaut."
      />
      <SearchBar value={kw} onChange={setKw} loc={loc} onLoc={setLoc} onSubmit={run} busy={busy} />
      {err && <ErrorNote message={err} />}

      {rows && (
        <div className="px-7">
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px]">
            <label className="flex items-center gap-2 text-muted">
              <input type="checkbox" checked={onlyMeasured} onChange={(e) => setOnlyMeasured(e.target.checked)} />
              Masquer les mots-clés sans volume
            </label>
            <label className="flex items-center gap-2 text-muted">
              Trier par
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="rounded-md border bg-surface px-2 py-1 text-[12.5px] outline-none focus:border-brass"
              >
                <option value="volume">volume</option>
                <option value="difficulty">facilité</option>
              </select>
            </label>
            <span className="text-muted">
              <span className="readout text-ink">{shown.length}</span> affichés sur {rows.length}
            </span>
          </div>
          <table className="card w-full overflow-hidden text-[13px]">
            <thead>
              <tr className="border-b text-left text-[11px] text-muted">
                <th className="px-4 py-2 font-medium">Mot-clé</th>
                <th className="w-36 px-3 py-2 font-medium">Intention</th>
                <th className="w-24 px-3 py-2 text-right font-medium">Volume</th>
                <th className="w-24 px-3 py-2 text-right font-medium">Difficulté</th>
                <th className="w-24 px-4 py-2 text-right font-medium">CPC</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.keyword} className="border-b last:border-b-0">
                  <td className="max-w-0 truncate px-4 py-2">{r.keyword}</td>
                  <td className="px-3 py-2 text-[12px] text-muted">
                    {r.intent ? INTENT_LABEL[r.intent] ?? r.intent : '—'}
                  </td>
                  <td className="readout px-3 py-2 text-right">{volume(r.volume)}</td>
                  <td className="px-3 py-2 text-right">
                    <Diff value={r.difficulty} />
                  </td>
                  <td className="readout px-4 py-2 text-right">{money(r.cpc)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
