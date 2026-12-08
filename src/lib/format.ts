const NF = new Intl.NumberFormat('fr-FR');

/** Un volume mesure s'ecrit. Un volume absent se dit, il ne vaut pas zero. */
export function volume(v: number | null | undefined): string {
  return v == null ? '—' : NF.format(v);
}

/* DataForSEO exprime ses CPC en dollars : aucun champ de devise n'accompagne
   la valeur, et leur documentation le precise. On ne convertit pas. */
/** 22800 -> « 22,8K ». Le chiffre rond se lit plus vite que l'exact. */
export function compact(v: number | null | undefined): string {
  if (v == null) return '—';
  if (v < 1000) return NF.format(v);
  if (v < 1_000_000) {
    const k = v / 1000;
    return `${NF.format(Math.round(k * 10) / 10)}K`;
  }
  return `${NF.format(Math.round((v / 1_000_000) * 10) / 10)}M`;
}

export function money(v: number | null | undefined): string {
  if (v == null) return '—';
  /* Intl en francais ecrit « $US », disgracieux. On compose nous-memes. */
  return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)} $`;
}

export function percent(v: number | null | undefined): string {
  return v == null ? '—' : `${v > 0 ? '+' : ''}${NF.format(v)} %`;
}

export type Band = 'facile' | 'moyen' | 'difficile' | 'inconnu';

export function band(difficulty: number | null | undefined): Band {
  if (difficulty == null) return 'inconnu';
  if (difficulty <= 20) return 'facile';
  if (difficulty <= 40) return 'moyen';
  return 'difficile';
}

export const BAND_COLOR: Record<Band, string> = {
  facile: 'var(--color-kelp)',
  moyen: 'var(--color-amber)',
  difficile: 'var(--color-needle)',
  inconnu: 'var(--color-rule)',
};

export const BAND_LABEL: Record<Band, string> = {
  facile: 'Accessible',
  moyen: 'Disputé',
  difficile: 'Verrouillé',
  inconnu: 'Non mesurée',
};

export const INTENT_LABEL: Record<string, string> = {
  commercial: 'Commerciale',
  transactional: 'Transactionnelle',
  informational: 'Informationnelle',
  navigational: 'Navigationnelle',
};

export const COMPETITION_LABEL: Record<string, string> = {
  LOW: 'faible',
  MEDIUM: 'moyenne',
  HIGH: 'élevée',
};

/* Chaque intention a sa couleur, comme la difficulte a la sienne :
   on reconnait la nature d'une requete avant de lire son libelle. */
export const INTENT_STYLE: Record<string, { bg: string; fg: string; short: string }> = {
  commercial:    { bg: '#FFF3D4', fg: '#8A6400', short: 'C' },
  transactional: { bg: '#DCF5E7', fg: '#13704A', short: 'T' },
  informational: { bg: '#DEEBFC', fg: '#11528F', short: 'I' },
  navigational:  { bg: '#EDE4FB', fg: '#5B3BA8', short: 'N' },
};
