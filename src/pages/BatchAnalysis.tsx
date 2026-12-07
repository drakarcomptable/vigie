import { useState } from 'react';
import { Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import { api, LOCATIONS, type BatchRow } from '../lib/api';
import { volume, money } from '../lib/format';
import { PageHead, SearchBar, ErrorNote, Diff } from '../components/Bits';

export default function BatchAnalysis() {
  const [text, setText] = useState('');
  const [loc, setLoc] = useState(2250);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ rows: BatchRow[]; requested: number; measured: number; cost: number } | null>(null);

  const lang = LOCATIONS.find((l) => l.code === loc)?.lang ?? 'fr';
  const market = LOCATIONS.find((l) => l.code === loc)?.label ?? '';
  const list = text.split('\n').map((s) => s.trim()).filter(Boolean);

  async function run() {
    if (!list.length) return;
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      setRes(await api.batch(list, { location_code: loc, language_code: lang }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function exportXlsx() {
    if (!res) return;
    const ws = XLSX.utils.json_to_sheet(
      res.rows.map((r) => ({
        'Mot-clé': r.keyword,
        Volume: r.volume ?? '',
        Difficulté: r.difficulty ?? '',
        'CPC (€)': r.cpc ?? '',
        Concurrence: r.competition ?? '',
      })),
    );
    ws['!cols'] = [{ wch: 46 }, { wch: 11 }, { wch: 11 }, { wch: 10 }, { wch: 13 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, market.slice(0, 28));
    XLSX.writeFile(wb, `Vigie_${market}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="pb-16">
      <PageHead
        title="Analyse par lots"
        sub="Collez une liste, un mot-clé par ligne. Vigie renvoie le volume et la difficulté de chacun, puis exporte le tout en classeur."
        right={
          res && (
            <button
              onClick={exportXlsx}
              className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-[12.5px] hover:border-brass"
            >
              <Download size={14} /> Exporter en Excel
            </button>
          )
        }
      />
      <SearchBar
        value={text}
        onChange={setText}
        loc={loc}
        onLoc={setLoc}
        onSubmit={run}
        busy={busy}
        multiline
        placeholder={'bougie parfumée\nchandelle\nbougie artisanale'}
      />
      <div className="-mt-2 px-7 pb-4 text-[11.5px] text-muted">
        {list.length} ligne{list.length > 1 ? 's' : ''} · 700 au maximum par passage
      </div>
      {err && <ErrorNote message={err} />}

      {res && (
        <div className="px-7">
          <div className="mb-3 flex flex-wrap items-baseline gap-x-4 text-[12.5px] text-muted">
            <span>
              <span className="readout text-ink">{res.measured}</span> mot
              {res.measured > 1 ? 's' : ''}-clé{res.measured > 1 ? 's' : ''} avec du volume sur{' '}
              <span className="readout text-ink">{res.requested}</span>
            </span>
            <span>{res.cost.toFixed(4)} $ consommés</span>
          </div>
          {res.measured === 0 && (
            <p className="mb-4 max-w-[64ch] rounded-md border border-l-2 bg-surface px-4 py-3 text-[13px] leading-relaxed" style={{ borderLeftColor: 'var(--color-amber)' }}>
              Aucun de ces mots-clés n'atteint le seuil de mesure de Google Ads. Ils gardent une valeur en longue
              traîne dans un texte, mais ne justifient pas une page à eux seuls.
            </p>
          )}
          <table className="card w-full overflow-hidden text-[13px]">
            <thead>
              <tr className="border-b text-left text-[11px] text-muted">
                <th className="px-4 py-2 font-medium">Mot-clé</th>
                <th className="w-24 px-3 py-2 text-right font-medium">Volume</th>
                <th className="w-24 px-3 py-2 text-right font-medium">Difficulté</th>
                <th className="w-24 px-4 py-2 text-right font-medium">CPC</th>
              </tr>
            </thead>
            <tbody>
              {res.rows.map((r) => (
                <tr key={r.keyword} className="border-b last:border-b-0">
                  <td className="max-w-0 truncate px-4 py-2">{r.keyword}</td>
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
