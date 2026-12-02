export type Item = { id: string; label: string; ready?: boolean; soon?: string };
export type Group = { title?: string; items: Item[] };
export type Rail = { id: string; label: string; icon: string; groups: Group[] };

/* L'arborescence complete. Les ecrans non construits le disent et renvoient
   vers celui qui fait deja le travail, plutot que d'afficher une page morte. */
export const RAILS: Rail[] = [
  {
    id: 'seo',
    label: 'Référencement',
    icon: 'Radar',
    groups: [
      { items: [{ id: 'projets', label: 'Projets', soon: 'Suivre un site dans la durée' }] },
      {
        title: 'Recherche de mots-clés',
        items: [
          { id: 'mots-cles', label: "Vue d'ensemble", ready: true },
          { id: 'lots', label: 'Analyse par lots', ready: true },
          { id: 'explorateur', label: 'Explorateur', ready: true },
          { id: 'listes', label: 'Mes listes', soon: 'Garder et comparer des sélections' },
        ],
      },
      {
        title: 'Performance du site',
        items: [
          { id: 'audit', label: 'Audit de site', soon: 'Explorer un site et noter sa santé technique' },
          { id: 'positions', label: 'Suivi de position', soon: 'Relever un classement chaque jour' },
        ],
      },
      {
        title: 'Analyse des concurrents',
        items: [
          { id: 'domaine', label: "Vue d'ensemble du domaine", soon: 'Trafic, mots-clés et autorité d’un site' },
          { id: 'classements', label: 'Classements organiques', soon: 'Les mots-clés sur lesquels un site sort' },
          { id: 'pages', label: 'Pages principales', soon: 'Les pages qui portent le trafic' },
          { id: 'comparaison', label: 'Comparaison de domaines', soon: 'Deux sites face à face' },
          { id: 'opportunites', label: 'Opportunités de mots-clés', soon: 'Ce qu’ils ont et que vous n’avez pas' },
          { id: 'backlinks', label: 'Opportunités de backlinks', soon: 'Les liens à aller chercher' },
        ],
      },
      {
        title: 'Idées de contenu',
        items: [
          { id: 'redaction', label: 'Assistant de rédaction', soon: 'Écrire en visant un mot-clé' },
          { id: 'sujets', label: 'Recherche de sujets', soon: 'Les angles qui se cherchent' },
        ],
      },
    ],
  },
  {
    id: 'marche',
    label: 'Marché',
    icon: 'BarChart3',
    groups: [
      {
        items: [
          { id: 'marche-apercu', label: 'Vue du marché', soon: 'Taille et saisonnalité d’un secteur' },
          { id: 'marche-acteurs', label: 'Acteurs', soon: 'Qui occupe le terrain' },
        ],
      },
    ],
  },
  {
    id: 'local',
    label: 'Local',
    icon: 'MapPin',
    groups: [
      {
        items: [
          { id: 'local-fiche', label: 'Fiche d’établissement', soon: 'Présence sur Google Maps' },
          { id: 'local-avis', label: 'Avis', soon: 'Suivi des avis clients' },
        ],
      },
    ],
  },
  {
    id: 'contenu',
    label: 'Contenu',
    icon: 'FileText',
    groups: [
      {
        items: [
          { id: 'contenu-plan', label: 'Plan éditorial', soon: 'Du mot-clé à l’article' },
          { id: 'contenu-audit', label: 'Audit de contenu', soon: 'Ce qui vieillit et ce qui porte' },
        ],
      },
    ],
  },
  {
    id: 'rapports',
    label: 'Rapports',
    icon: 'ClipboardList',
    groups: [
      {
        items: [
          { id: 'rapports-export', label: 'Exports', soon: 'Classeurs Excel prêts à envoyer' },
          { id: 'rapports-suivi', label: 'Rapports planifiés', soon: 'Un envoi automatique chaque mois' },
        ],
      },
    ],
  },
];

export function findItem(id: string): { rail: Rail; item: Item } | null {
  for (const rail of RAILS)
    for (const g of rail.groups) for (const item of g.items) if (item.id === id) return { rail, item };
  return null;
}
