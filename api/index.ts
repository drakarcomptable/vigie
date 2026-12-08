import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/* Charge .env sans dependance : dotenv n'est pas garanti present au demarrage. */
function loadEnv() {
  for (const name of ['.env.local', '.env']) {
    const p = join(__dirname, name);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const v = m[2].replace(/^["']|["']$/g, '');
      if (!process.env[m[1]]) process.env[m[1]] = v;
    }
  }
}
loadEnv();

const PORT = Number(process.env.PORT) || 3001;
const DFS = 'https://api.dataforseo.com/v3';

/* En conteneur agent, le proxy injecte l'authentification : on envoie un
   gabarit que le proxy remplace. En production, les identifiants sont requis. */
const LOGIN = process.env.DATAFORSEO_LOGIN || '';
const PASSWORD = process.env.DATAFORSEO_PASSWORD || '';
const HAS_CREDS = Boolean(LOGIN && PASSWORD);
const AUTH = HAS_CREDS
  ? 'Basic ' + Buffer.from(`${LOGIN}:${PASSWORD}`).toString('base64')
  : 'Basic ' + Buffer.from('proxy-injected:proxy-injected').toString('base64');

class DfsError extends Error {
  constructor(message: string, readonly status = 502, readonly code?: number) {
    super(message);
  }
}

/** Un appel DataForSEO. Renvoie la premiere tache, ou leve avec le message de l'API. */
async function dfs(path: string, body: unknown[]): Promise<any> {
  let res: Response;
  try {
    res = await fetch(`${DFS}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: AUTH },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new DfsError(`DataForSEO injoignable : ${(e as Error).message}`, 504);
  }
  if (res.status === 401 || res.status === 403) {
    throw new DfsError(
      'DataForSEO refuse les identifiants. Verifiez DATAFORSEO_LOGIN et DATAFORSEO_PASSWORD.',
      502,
    );
  }
  const json: any = await res.json().catch(() => null);
  if (!json) throw new DfsError('Reponse DataForSEO illisible.', 502);
  const task = json.tasks?.[0];
  if (!task) throw new DfsError(json.status_message || 'Aucune tache renvoyee.', 502);
  if (task.status_code !== 20000) {
    throw new DfsError(task.status_message || 'Tache DataForSEO en echec.', 502, task.status_code);
  }
  return { task, cost: json.cost ?? 0 };
}

async function dfsGet(path: string): Promise<any> {
  const res = await fetch(`${DFS}/${path}`, { headers: { Authorization: AUTH } });
  const json: any = await res.json().catch(() => null);
  const task = json?.tasks?.[0];
  if (!task || task.status_code !== 20000) {
    throw new DfsError(task?.status_message || 'Tache DataForSEO en echec.', 502);
  }
  return task;
}

/* Google Ads refuse la virgule et quelques symboles dans le texte d'un mot-cle.
   On interroge la forme nettoyee, on reaffiche le libelle d'origine. */
function sanitize(kw: string): string {
  return kw.replace(/,/g, '.').replace(/\+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

type Monthly = { year: number; month: number; search_volume: number };

function trend(monthly: Monthly[] | undefined, window = 24) {
  if (!monthly?.length) return { series: [], peak: null as null | { label: string; volume: number }, change: null as null | number };
  const all = [...monthly].sort((a, b) => a.year - b.year || a.month - b.month);
  const s = all.slice(-window);
  const series = s.map((m) => ({ label: `${MONTHS[m.month - 1]} ${String(m.year).slice(2)}`, volume: m.search_volume ?? 0 }));
  const top = s.reduce((a, b) => ((b.search_volume ?? 0) > (a.search_volume ?? 0) ? b : a));
  const last3 = s.slice(-3).reduce((n, m) => n + (m.search_volume ?? 0), 0);
  const prev3 = s.slice(-6, -3).reduce((n, m) => n + (m.search_volume ?? 0), 0);
  return {
    series,
    peak: { label: `${MONTHS[top.month - 1]} ${top.year}`, volume: top.search_volume ?? 0 },
    change: prev3 > 0 ? Math.round(((last3 - prev3) / prev3) * 1000) / 10 : null,
  };
}

const app = express();
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, credentials: HAS_CREDS ? 'env' : 'proxy', service: 'vigie' });
});

/** Vue d'ensemble : DataForSEO Labs seul. Tout y est pour 0,012 $ au lieu de 0,102 $. */
app.post('/api/keyword/overview', async (req, res) => {
  const keyword = String(req.body?.keyword ?? '').trim();
  const location_code = Number(req.body?.location_code) || 2250;
  const language_code = String(req.body?.language_code ?? 'fr');
  if (!keyword) return res.status(400).json({ error: 'Entrez un mot-cle.' });
  const probe = sanitize(keyword);

  try {
    /* Deux mesures en parallele : Google et les assistants IA. */
    const [labs, ai] = await Promise.all([
      dfs('dataforseo_labs/google/keyword_overview/live', [
        { keywords: [probe], location_code, language_code, include_clickstream_data: true },
      ]),
      dfs('ai_optimization/ai_keyword_data/keywords_search_volume/live', [
        { keywords: [probe], location_code, language_code },
      ]).catch(() => null),
    ]);
    const { task, cost } = labs;
    const aiItem = ai?.task.result?.[0]?.items?.[0] ?? null;
    const item = task.result?.[0]?.items?.[0] ?? null;
    const ki = item?.keyword_info ?? {};
    /* Deux mesures du meme mot-cle : le planificateur Google Ads, et un
       panel de navigation. Elles different, parfois du simple au double.
       On montre les deux plutot que d'en elire une. */
    const ck = item?.clickstream_keyword_info ?? {};
    const props = item?.keyword_properties ?? {};
    const intent = item?.search_intent_info ?? {};
    const t = trend(ki.monthly_searches);

    res.json({
      keyword,
      probed: probe !== keyword.toLowerCase() ? probe : null,
      location_code,
      language_code,
      source: 'labs',
      volume: ki.search_volume ?? null,
      /* Absent n'est pas nul : on dit pourquoi plutot que d'afficher zero. */
      volume_note: item
        ? null
        : "DataForSEO ne connait pas ce mot-cle : il n'atteint pas le seuil de mesure, ou ce n'est pas une requete de recherche.",
      cpc: ki.cpc ?? null,
      competition: ki.competition_level ?? null,
      competition_index: ki.competition ?? null,
      difficulty: props.keyword_difficulty ?? null,
      difficulty_note:
        props.keyword_difficulty == null
          ? "Sous le seuil de calcul de DataForSEO. Non estimee : une valeur inventee serait pire qu'une case vide."
          : null,
      intent: intent.main_intent ?? null,
      /* La tendance vient de l'API, plus fiable que celle qu'on calculait. */
      trend: ki.search_volume_trend ?? null,
      months: (ki.monthly_searches ?? []).length,
      /* Volume dans les assistants IA. DataForSEO l'agrege : il ne se
         ventile pas par moteur, et on ne pretend pas le contraire. */
      clickstream_volume: ck.search_volume ?? null,
      clickstream_gender: ck.gender_distribution ?? null,
      clickstream_age: ck.age_distribution ?? null,
      ai_volume: aiItem?.ai_search_volume ?? null,
      ai_note: aiItem
        ? null
        : "Pas de volume IA mesure pour ce mot-cle.",
      ...t,
      cost: Number((cost + (ai?.cost ?? 0)).toFixed(5)),
    });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message, code: err.code });
  }
});

/** Contre-mesure en direct chez Google Ads. Facturee 0,09 $, donc sur demande. */
app.post('/api/keyword/verify', async (req, res) => {
  const keyword = sanitize(String(req.body?.keyword ?? ''));
  const location_code = Number(req.body?.location_code) || 2250;
  const language_code = String(req.body?.language_code ?? 'fr');
  if (!keyword) return res.status(400).json({ error: 'Entrez un mot-cle.' });
  try {
    const { task, cost } = await dfs('keywords_data/google_ads/search_volume/live', [
      { keywords: [keyword], location_code, language_code },
    ]);
    const a = task.result?.[0] ?? null;
    res.json({
      volume: a?.search_volume ?? null,
      cpc: a?.cpc ?? null,
      competition: a?.competition ?? null,
      source: 'google_ads',
      cost,
    });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message });
  }
});

/** Variantes et questions autour d'un mot-cle. */
app.post('/api/keyword/ideas', async (req, res) => {
  const keyword = sanitize(String(req.body?.keyword ?? ''));
  const location_code = Number(req.body?.location_code) || 2250;
  const language_code = String(req.body?.language_code ?? 'fr');
  if (!keyword) return res.status(400).json({ error: 'Entrez un mot-cle.' });
  try {
    const { task, cost } = await dfs('dataforseo_labs/google/keyword_suggestions/live', [
      { keyword, location_code, language_code, limit: 1000, include_serp_info: false,
        order_by: ['keyword_info.search_volume,desc'] },
    ]);
    const items = (task.result?.[0]?.items ?? []).map((it: any) => ({
      keyword: it.keyword,
      volume: it.keyword_info?.search_volume ?? null,
      difficulty: it.keyword_properties?.keyword_difficulty ?? null,
      cpc: it.keyword_info?.cpc ?? null,
      intent: it.search_intent_info?.main_intent ?? null,
    }));
    /* Une question n'est pas qu'une interrogation : « liste moi des agences »
       en est une aussi, et c'est ainsi qu'on parle aux assistants. */
    const isQuestion = (k: string) =>
      /^(comment|pourquoi|quel|quelle|quels|quelles|qui |quand|o[uù] |est-ce|combien|que |qu'|c'est quoi|quest ce|liste|donne|trouve|cherche|je cherche|je recherche|recommande|conseille|what|how|why|where|when|which|who|is |are |can |should |does |do )/i.test(k);
    const available = task.result?.[0]?.total_count ?? null;
    const sum = (rows: any[]) => rows.reduce((n, r) => n + (r.volume ?? 0), 0);
    const variants = items.filter((i: any) => !isQuestion(i.keyword));
    const questions = items.filter((i: any) => isQuestion(i.keyword));
    res.json({
      variants,
      questions,
      variants_total: sum(variants),
      questions_total: sum(questions),
      available,
      cost,
    });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message });
  }
});

/** L'exploration d'un mot-cle, facon « Keyword Magic » : trois modes de
    correspondance, et tout ce qu'il faut pour filtrer ensuite sans repayer. */
app.post('/api/keywords/magic', async (req, res) => {
  const keyword = sanitize(String(req.body?.keyword ?? ''));
  const location_code = Number(req.body?.location_code) || 2250;
  const language_code = String(req.body?.language_code ?? 'fr');
  const mode = String(req.body?.mode ?? 'phrase');
  if (!keyword) return res.status(400).json({ error: 'Entrez un mot-cle.' });

  const read = (kd: any) => {
    const ki = kd?.keyword_info ?? {};
    const si = kd?.serp_info ?? {};
    return {
      keyword: kd?.keyword ?? '',
      volume: ki.search_volume ?? null,
      difficulty: kd?.keyword_properties?.keyword_difficulty ?? null,
      cpc: ki.cpc ?? null,
      competition: ki.competition ?? null,
      intent: kd?.search_intent_info?.main_intent ?? null,
      features: (si.serp_item_types ?? []).length || null,
      updated: ki.last_updated_time ?? null,
    };
  };

  try {
    if (mode === 'related') {
      const { task, cost } = await dfs('dataforseo_labs/google/related_keywords/live', [
        { keyword, location_code, language_code, depth: 4, limit: 1000, include_serp_info: true },
      ]);
      const r = task.result?.[0] ?? {};
      return res.json({
        rows: (r.items ?? []).map((i: any) => read(i.keyword_data)),
        total: r.total_count ?? null,
        mode,
        cost,
      });
    }
    const { task, cost } = await dfs('dataforseo_labs/google/keyword_suggestions/live', [
      {
        keyword,
        location_code,
        language_code,
        exact_match: mode === 'exact',
        limit: 1000,
        include_serp_info: true,
        order_by: ['keyword_info.search_volume,desc'],
      },
    ]);
    const r = task.result?.[0] ?? {};
    res.json({ rows: (r.items ?? []).map(read), total: r.total_count ?? null, mode, cost });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message });
  }
});

/** Les questions reellement posees autour d'un mot-cle. DataForSEO plafonne
    a huit conditions par filtre : on interroge donc en trois salves. */
const QUESTION_WORDS = [
  ['comment', 'pourquoi', 'quel', 'combien'],
  ['quelle', 'quels', 'quelles', 'est-ce'],
  ['qui', 'quand', 'liste', 'choisir'],
];

app.post('/api/keyword/questions', async (req, res) => {
  const keyword = sanitize(String(req.body?.keyword ?? ''));
  const location_code = Number(req.body?.location_code) || 2250;
  const language_code = String(req.body?.language_code ?? 'fr');
  if (!keyword) return res.status(400).json({ error: 'Entrez un mot-cle.' });

  try {
    /* En serie plutot qu'en parallele : la page lance deja une douzaine
       d'appels d'un coup, et une salve refusee passait inapercue. */
    const salvos: any[] = [];
    const failed: string[] = [];
    for (const words of QUESTION_WORDS) {
      const filters: any[] = [];
      words.forEach((w, i) => {
        if (i) filters.push('or');
        filters.push(['keyword', 'like', `${w}%`]);
      });
      try {
        salvos.push(
          await dfs('dataforseo_labs/google/keyword_suggestions/live', [
            { keyword, location_code, language_code, limit: 1000, filters,
              order_by: ['keyword_info.search_volume,desc'] },
          ]),
        );
      } catch (e) {
        failed.push(words[0]);
        salvos.push(null);
      }
    }

    const seen = new Map<string, any>();
    let cost = 0;
    for (const s of salvos) {
      if (!s) continue;
      cost += s.cost ?? 0;
      for (const it of s.task.result?.[0]?.items ?? []) {
        if (seen.has(it.keyword)) continue;
        seen.set(it.keyword, {
          keyword: it.keyword,
          volume: it.keyword_info?.search_volume ?? null,
          difficulty: it.keyword_properties?.keyword_difficulty ?? null,
          intent: it.search_intent_info?.main_intent ?? null,
        });
      }
    }
    const rows = [...seen.values()].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
    res.json({
      rows,
      total: rows.length,
      total_volume: rows.reduce((n, r) => n + (r.volume ?? 0), 0),
      /* Une salve refusee se dit, elle ne se cache pas derriere un total bas. */
      incomplete: failed.length ? failed : null,
      cost: Number(cost.toFixed(5)),
    });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message });
  }
});

/** Les cent premiers resultats organiques, le compte annonce par Google,
    les fonctionnalites presentes et, s'il y en a, le bloc « Autres questions ». */
app.post('/api/keyword/serp', async (req, res) => {
  const keyword = String(req.body?.keyword ?? '').trim();
  const location_code = Number(req.body?.location_code) || 2250;
  const language_code = String(req.body?.language_code ?? 'fr');
  const device = req.body?.device === 'mobile' ? 'mobile' : 'desktop';
  /* Dix resultats se lisent en une page de Google, cent en dix : la
     profondeur commande le temps d'attente autant que le prix. */
  const depth = Number(req.body?.depth) === 10 ? 10 : 100;
  if (!keyword) return res.status(400).json({ error: 'Entrez un mot-cle.' });
  try {
    const { task, cost } = await dfs('serp/google/organic/live/advanced', [
      { keyword, location_code, language_code, device, depth },
    ]);
    const r = task.result?.[0] ?? {};
    const all = r.items ?? [];

    const host = (u: string, fallback: string, crumb: string) => {
      const from = (v: string) => {
        try {
          return new URL(v.startsWith('http') ? v : `https://${v}`).hostname.replace(/^www\./, '');
        } catch {
          return '';
        }
      };
      const c = from(String(crumb ?? '').split('\u203a')[0].trim());
      if (c && c !== 'google.com') return c;
      const d = from(u);
      return d && d !== 'google.com' ? d : fallback;
    };

    const items = all
      .filter((i: any) => i.type === 'organic')
      .map((i: any, n: number) => ({
        rank: n + 1,
        title: i.title ?? '',
        domain: host(String(i.url ?? ''), String(i.website_name ?? ''), String(i.breadcrumb ?? '')),
        url: (() => {
          const c = String(i.breadcrumb ?? '').split('\u203a')[0].trim();
          return c.startsWith('http') ? c : (i.url ?? '');
        })(),
        description: i.description ?? '',
      }));

    /* Les questions que Google affiche lui-meme : gratuites, on les paie
       deja avec la SERP. C'est la source la plus sure qui existe. */
    const paa: { question: string }[] = [];
    for (const blk of all) {
      if (blk.type !== 'people_also_ask') continue;
      for (const q of blk.items ?? []) if (q.title) paa.push({ question: q.title });
    }

    const FEATURES: Record<string, string> = {
      ai_overview: 'Aperçu par IA',
      featured_snippet: 'Extrait optimisé',
      images: 'Images',
      video: 'Vidéos',
      local_pack: 'Pack local',
      people_also_ask: 'Autres questions',
      related_searches: 'Recherches associées',
      shopping: 'Shopping',
      top_stories: 'À la une',
      knowledge_graph: 'Panneau de connaissances',
    };
    const features = [...new Set(all.map((i: any) => i.type))]
      .filter((t) => t !== 'organic' && FEATURES[t as string])
      .map((t) => ({ id: t, label: FEATURES[t as string] }));

    res.json({ keyword, results_count: r.se_results_count ?? null, items, features, paa, cost });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message });
  }
});

/** Analyse par lots : jusqu'a 700 mots-cles, volume et difficulte. */
app.post('/api/keyword/batch', async (req, res) => {
  const raw: string[] = Array.isArray(req.body?.keywords) ? req.body.keywords : [];
  const location_code = Number(req.body?.location_code) || 2250;
  const language_code = String(req.body?.language_code ?? 'fr');
  const map = new Map<string, string>();
  for (const k of raw) {
    const kw = String(k).trim();
    if (!kw || kw.length > 80 || kw.split(/\s+/).length > 10) continue;
    map.set(sanitize(kw), kw);
  }
  const probes = [...map.keys()].slice(0, 700);
  if (!probes.length) return res.status(400).json({ error: 'Aucun mot-cle exploitable dans la liste.' });
  try {
    const [ads, diff] = await Promise.all([
      dfs('keywords_data/google_ads/search_volume/live', [{ keywords: probes, location_code, language_code }]),
      dfs('dataforseo_labs/google/bulk_keyword_difficulty/live', [
        { keywords: probes, location_code, language_code },
      ]).catch(() => null),
    ]);
    const kd = new Map<string, number | null>();
    for (const it of diff?.task.result?.[0]?.items ?? []) kd.set(it.keyword, it.keyword_difficulty ?? null);
    const rows = (ads.task.result ?? []).map((it: any) => ({
      keyword: map.get(it.keyword) ?? it.keyword,
      volume: it.search_volume ?? null,
      difficulty: kd.get(it.keyword) ?? null,
      cpc: it.cpc ?? null,
      competition: it.competition ?? null,
    }));
    rows.sort((a: any, b: any) => (b.volume ?? -1) - (a.volume ?? -1));
    res.json({
      rows,
      requested: probes.length,
      measured: rows.filter((r: any) => r.volume).length,
      cost: Number(((ads.cost ?? 0) + (diff?.cost ?? 0)).toFixed(5)),
    });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message });
  }
});

/** Le meme mot-cle pays par pays, comme le fait un outil du marche.
    Passe par Labs : 0,012 $ l'appel au lieu de 0,09 $ chez Google Ads. */
const COUNTRIES = [
  { code: 2250, label: 'France', flag: '\u{1F1EB}\u{1F1F7}', lang: 'fr' },
  { code: 2056, label: 'Belgique', flag: '\u{1F1E7}\u{1F1EA}', lang: 'fr' },
  { code: 2756, label: 'Suisse', flag: '\u{1F1E8}\u{1F1ED}', lang: 'fr' },
  { code: 2124, label: 'Canada', flag: '\u{1F1E8}\u{1F1E6}', lang: 'fr' },
  { code: 2840, label: '\u00c9tats-Unis', flag: '\u{1F1FA}\u{1F1F8}', lang: 'en' },
  { code: 2826, label: 'Royaume-Uni', flag: '\u{1F1EC}\u{1F1E7}', lang: 'en' },
];

app.post('/api/keyword/countries', async (req, res) => {
  const keyword = sanitize(String(req.body?.keyword ?? ''));
  if (!keyword) return res.status(400).json({ error: 'Entrez un mot-cle.' });
  try {
    const out = await Promise.all(
      COUNTRIES.map(async (c) => {
        try {
          const { task, cost } = await dfs('dataforseo_labs/google/keyword_overview/live', [
            { keywords: [keyword], location_code: c.code, language_code: c.lang },
          ]);
          const it = task.result?.[0]?.items?.[0] ?? null;
          return { ...c, volume: it?.keyword_info?.search_volume ?? null, cost };
        } catch {
          return { ...c, volume: null, cost: 0, unavailable: true };
        }
      }),
    );
    out.sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
    res.json({
      countries: out,
      total: out.reduce((n, c) => n + (c.volume ?? 0), 0),
      cost: Number(out.reduce((n, c) => n + c.cost, 0).toFixed(5)),
    });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message });
  }
});

/** Solde et consommation du compte DataForSEO. */
app.get('/api/account', async (_req, res) => {
  try {
    const task = await dfsGet('appendix/user_data');
    const r = task.result?.[0] ?? {};
    res.json({ login: r.login ?? null, balance: r.money?.balance ?? null, timezone: r.timezone ?? null });
  } catch (e) {
    const err = e as DfsError;
    res.status(err.status ?? 502).json({ error: err.message });
  }
});

/** Ce que Google propose pendant qu'on tape. Il corrige les fautes de
    lui-meme : « logiciel comptble » lui souffle « logiciel comptable ».
    Chaque prefixe est paye une fois puis garde en memoire, sinon taper
    un mot-cle couterait plus cher que de le mesurer. */
const SUGGEST_CACHE = new Map<string, { at: number; rows: string[] }>();
const SUGGEST_TTL = 6 * 60 * 60 * 1000;

app.post('/api/keyword/suggest', async (req, res) => {
  const keyword = sanitize(String(req.body?.keyword ?? ''));
  const location_code = Number(req.body?.location_code) || 2250;
  const language_code = String(req.body?.language_code ?? 'fr');
  if (keyword.length < 3) return res.json({ rows: [], cost: 0 });

  const key = `${location_code}:${language_code}:${keyword}`;
  const hit = SUGGEST_CACHE.get(key);
  if (hit && Date.now() - hit.at < SUGGEST_TTL) {
    return res.json({ rows: hit.rows, cached: true, cost: 0 });
  }
  try {
    const { task, cost } = await dfs('serp/google/autocomplete/live/advanced', [
      { keyword, location_code, language_code },
    ]);
    const rows: string[] = [];
    for (const i of task.result?.[0]?.items ?? []) {
      const v = String(i.suggestion ?? '').trim().toLowerCase();
      if (v && v !== keyword && !rows.includes(v)) rows.push(v);
    }
    const kept = rows.slice(0, 8);
    SUGGEST_CACHE.set(key, { at: Date.now(), rows: kept });
    /* La memoire d'une fonction serverless est courte mais pas infinie. */
    if (SUGGEST_CACHE.size > 500) {
      for (const k of [...SUGGEST_CACHE.keys()].slice(0, 200)) SUGGEST_CACHE.delete(k);
    }
    res.json({ rows: kept, cost });
  } catch (e) {
    /* Une suggestion absente n'est pas une panne : on laisse taper. */
    res.json({ rows: [], cost: 0, error: (e as DfsError).message });
  }
});

export default app;
