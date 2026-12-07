import { findItem } from '../nav';
import { PageHead } from '../components/Bits';

/** Un ecran vide est une invitation a agir : il dit ce qu'il fera et ou aller en attendant. */
export default function Soon({ id, onGo }: { id: string; onGo: (to: string) => void }) {
  const found = findItem(id);
  const label = found?.item.label ?? 'Écran inconnu';
  return (
    <div>
      <PageHead title={label} sub={found?.item.soon ?? undefined} />
      <div className="px-7 py-8">
        <div className="card max-w-[60ch] px-6 py-6">
          <p className="text-[14px] leading-relaxed">
            Cet écran n'est pas encore construit. Il figure au menu parce que la place lui est réservée, pas pour
            faire nombre.
          </p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
            Ce qui fonctionne aujourd'hui : la mesure d'un mot-clé, l'analyse d'une liste entière et l'exploration
            autour d'une requête. Tout s'appuie sur des volumes Google Ads réels.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              onClick={() => onGo('mots-cles')}
              className="rounded-md bg-brass px-4 py-2 text-[13px] font-semibold text-white"
            >
              Mesurer un mot-clé
            </button>
            <button onClick={() => onGo('lots')} className="rounded-md border px-4 py-2 text-[13px] hover:border-brass">
              Analyser une liste
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
