/* Regrouper des centaines de variantes en une poignee de sujets : chaque
   groupe est une page a ecrire, pas un mot-cle isole a saupoudrer. */

const STOP = new Set([
  'de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'et', 'ou', 'en', 'au', 'aux',
  'pour', 'par', 'sur', 'avec', 'sans', 'dans', 'a', 'd', 'l', 'the', 'of', 'for',
]);

function flatten(w: string): string {
  return w
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

/** Les mots porteurs d'un mot-cle, accents et liaisons retires. */
export function tokens(keyword: string): string[] {
  return keyword
    .split(/\s+/)
    .map(flatten)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

export type Cluster = {
  /** Le mot qui rassemble le groupe : « gratuit », « association », « ligne ». */
  theme: string;
  /** Le mot-cle le plus cherche du groupe : il nomme la page a ecrire. */
  head: string;
  count: number;
  volume: number;
  /** Difficulte mediane : donne le ton de l'effort a fournir. */
  difficulty: number | null;
};

type Input = { keyword: string; volume: number | null; difficulty: number | null };

/**
 * Couverture gloutonne : on prend le mot qui rassemble le plus de
 * variantes, on en fait un groupe, on retire ces variantes, et on
 * recommence. Les mots de la requete d'origine ne comptent pas, puisqu'ils
 * sont partout et ne distinguent rien.
 */
export function cluster(rows: Input[], seed: string, max = 12): Cluster[] {
  const base = new Set(tokens(seed));
  const live = rows.filter((r) => (r.volume ?? 0) > 0);
  const remaining = new Map(live.map((r, i) => [i, r]));
  const out: Cluster[] = [];

  while (remaining.size && out.length < max) {
    const byWord = new Map<string, number[]>();
    for (const [i, r] of remaining)
      for (const w of new Set(tokens(r.keyword))) {
        if (base.has(w)) continue;
        (byWord.get(w) ?? byWord.set(w, []).get(w)!).push(i);
      }
    if (!byWord.size) break;

    /* Le meilleur groupe n'est pas le plus nombreux : c'est celui qui
       rassemble le plus de demande. Deux variantes a mille valent mieux
       que dix a dix. */
    let best: [string, number[]] | null = null;
    let bestScore = -1;
    for (const [w, idx] of byWord) {
      if (idx.length < 2) continue;
      const vol = idx.reduce((n, i) => n + (remaining.get(i)!.volume ?? 0), 0);
      if (vol > bestScore) { bestScore = vol; best = [w, idx]; }
    }
    if (!best) break;

    const [theme, idx] = best;
    const members = idx.map((i) => remaining.get(i)!);
    members.sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
    const kds = members.map((m) => m.difficulty).filter((d): d is number => d != null).sort((a, b) => a - b);

    out.push({
      theme,
      head: members[0].keyword,
      count: members.length,
      volume: members.reduce((n, m) => n + (m.volume ?? 0), 0),
      difficulty: kds.length ? kds[Math.floor(kds.length / 2)] : null,
    });
    for (const i of idx) remaining.delete(i);
  }

  return out.sort((a, b) => b.volume - a.volume);
}
