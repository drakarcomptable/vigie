async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({ error: 'Réponse illisible du serveur.' }));
  if (!res.ok) throw new Error(json.error || `Erreur ${res.status}`);
  return json as T;
}

export type Overview = {
  keyword: string;
  probed: string | null;
  volume: number | null;
  volume_note: string | null;
  cpc: number | null;
  competition: string | null;
  competition_index: number | null;
  difficulty: number | null;
  difficulty_note: string | null;
  intent: string | null;
  source: 'labs';
  months: number;
  ai_volume: number | null;
  ai_note: string | null;
  clickstream_volume: number | null;
  clickstream_gender: { female: number | null; male: number | null } | null;
  trend: { monthly: number | null; quarterly: number | null; yearly: number | null } | null;
  series: { label: string; volume: number }[];
  peak: { label: string; volume: number } | null;
  change: number | null;
  cost: number;
};

export type Idea = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  intent: string | null;
};

export type SerpItem = { rank: number; title: string; url: string; domain: string; description: string };
export type SerpFeature = { id: string; label: string };
export type Serp = {
  items: SerpItem[];
  results_count: number | null;
  features: SerpFeature[];
  paa: { question: string }[];
  cost: number;
};

export type BatchRow = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  competition: string | null;
};

export type Country = { code: number; label: string; flag: string; volume: number | null; unavailable?: boolean };

type Loc = { location_code: number; language_code: string };

export const api = {
  overview: (keyword: string, l: Loc) => post<Overview>('/api/keyword/overview', { keyword, ...l }),
  ideas: (keyword: string, l: Loc) =>
    post<{ variants: Idea[]; questions: Idea[]; variants_total: number; questions_total: number; available: number | null; cost: number }>(
      '/api/keyword/ideas',
      { keyword, ...l },
    ),
  questions: (keyword: string, l: Loc) =>
    post<{ rows: Idea[]; total: number; total_volume: number; cost: number }>('/api/keyword/questions', {
      keyword, ...l,
    }),
  suggest: (keyword: string, l: Loc) =>
    post<{ rows: string[]; cached?: boolean }>('/api/keyword/suggest', { keyword, ...l }),
  serp: (keyword: string, l: Loc, device: 'desktop' | 'mobile' = 'desktop', depth = 100) =>
    post<Serp>('/api/keyword/serp', { keyword, ...l, device, depth }),
  batch: (keywords: string[], l: Loc) =>
    post<{ rows: BatchRow[]; requested: number; measured: number; cost: number }>('/api/keyword/batch', {
      keywords,
      ...l,
    }),
  verify: (keyword: string, l: Loc) =>
    post<{ volume: number | null; cpc: number | null; competition: string | null; cost: number }>(
      '/api/keyword/verify',
      { keyword, ...l },
    ),
  countries: (keyword: string) =>
    post<{ countries: Country[]; total: number; cost: number }>('/api/keyword/countries', { keyword }),
  account: async () => {
    const res = await fetch('/api/account');
    if (!res.ok) return null;
    return (await res.json()) as { login: string | null; balance: number | null };
  },
};

export const LOCATIONS = [
  { code: 2250, label: 'France', lang: 'fr' },
  { code: 2056, label: 'Belgique', lang: 'fr' },
  { code: 2756, label: 'Suisse', lang: 'fr' },
  { code: 2124, label: 'Canada', lang: 'fr' },
  { code: 2638, label: 'Réunion', lang: 'fr' },
  { code: 2480, label: 'Maurice', lang: 'fr' },
  { code: 2450, label: 'Madagascar', lang: 'fr' },
  { code: 2826, label: 'Royaume-Uni', lang: 'en' },
  { code: 2840, label: 'États-Unis', lang: 'en' },
];
