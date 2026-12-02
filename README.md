# Vigie

Plateforme de recherche de mots-clés. Volumes mesurés, difficulté, intention,
saisonnalité et SERP réelle — adossés à l'API DataForSEO.

## Le principe

Une donnée absente n'est pas une donnée nulle. Quand DataForSEO ne mesure pas
un mot-clé, Vigie écrit pourquoi et laisse la case vide. Elle n'affiche jamais
zéro à la place, et n'estime jamais une valeur manquante : une difficulté
inventée coûte plus cher qu'une case vide.

## Ce qui fonctionne

| Écran | Ce qu'il fait | Coût par appel |
|---|---|---|
| Vue d'ensemble | Volume, difficulté, CPC, intention, 96 mois de saisonnalité, SERP, variantes et questions | 0,012 $ + 0,014 $ + 0,002 $ |
| Analyse par lots | Jusqu'à 700 mots-clés d'un coup, export Excel | 0,09 $ + 0,00012 $ par mot-clé |
| Explorateur | Ce qui se cherche autour d'une requête, filtrable et triable | 0,012 $ + 0,00012 $ par résultat |

Deux mesures sont facturées à la demande, par un bouton, parce qu'elles coûtent
plus cher que le reste : le recoupement en direct avec Google Ads (0,09 $) et
les sept marchés francophones (0,63 $).

Les autres écrans du menu sont réservés mais pas construits. Ils le disent.

## Démarrer

```bash
npm install
cp .env.example .env   # puis renseigner les identifiants DataForSEO
npm run dev            # client sur :3000, API sur :3001
```

En production : `npm run build && npm start`.

## Identifiants

`DATAFORSEO_LOGIN` et `DATAFORSEO_PASSWORD` viennent du tableau de bord
DataForSEO, rubrique API Access. Ce ne sont pas les identifiants du compte.
Ils restent côté serveur : le navigateur n'appelle jamais DataForSEO
directement, sans quoi les clés fuiteraient dans le code de la page.

En conteneur d'agent, les variables peuvent être absentes : le proxy injecte
l'authentification et le serveur envoie un gabarit qu'il remplace.

## Pile

React 19, Vite 6, Tailwind 4, Express 4, TypeScript. Aucun service tiers
hormis DataForSEO.
