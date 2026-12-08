/* Distance de Levenshtein : combien de lettres separent deux mots.
   Une seule ligne de travail suffit, on n'a jamais besoin de relire
   au-dela de la precedente. */
export function distance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = row;
  }
  return prev[b.length];
}

/**
 * Une correction, pas une autre idee. « agence seoo » devient « agence
 * seo » : une lettre de trop. « agence se » ne devient pas « agence
 * selika » : c'est un autre mot, et le proposer serait deviner.
 */
export function isCorrection(typed: string, candidate: string): boolean {
  const a = typed.trim().toLowerCase();
  const b = candidate.trim().toLowerCase();
  if (!a || !b || a === b) return false;
  /* Un mot ajoute en fin de phrase est une suite, pas une correction :
     « logiciel comptable » ne se corrige pas en « ... gratuit ». Une ou
     deux lettres de plus en revanche en sont une — « bougie parfume »
     veut dire « bougie parfumee ». */
  if (b.startsWith(a) && b.slice(a.length).startsWith(' ')) return false;
  const budget = Math.max(2, Math.round(a.length * 0.2));
  return distance(a, b) <= budget;
}
