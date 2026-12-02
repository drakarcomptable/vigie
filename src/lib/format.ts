const NF = new Intl.NumberFormat('fr-FR');

/** Un volume mesure s'ecrit. Un volume absent se dit, il ne vaut pas zero. */
export function volume(v: number | null | undefined): string {
  return v == null ? '—' : NF.format(v);
}

export function money(v: number | null | undefined, currency = 'EUR'): string {
  if (v == null) return '—';
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(v);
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
