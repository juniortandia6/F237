// f237-frontend/src/data/saisons.js
// Saisons et compétitions, partagées par toutes les pages.
//
// Une saison est identifiée par la MÊME année que le paramètre "season" d'API-Football
// (pour le Cameroun, c'est l'année où la saison se TERMINE).
// Le libellé affiché vient des vraies dates (GET /leagues?id=411) :
//   season 2026 = janv. → juil. 2026      -> "2026"
//   season 2027 = oct. 2026 → mai 2027    -> "2026-27"

// logo : copie locale dans public/competitions/ (source : API-Football, leagues/411.png et 813.png)
export const COMPETITIONS = [
  { cle: 'one', label: 'Elite One', logo: '/competitions/elite-one.png' },
  { cle: 'two', label: 'Elite Two', logo: '/competitions/elite-two.png' },
];

// Coupes : pas de classement ni d'équipes propres, seulement des matchs (page Matchs, fiche du match, admin).
// Super Coupe (API-Football 1166) : un match par saison, champion contre vainqueur de la Coupe.
// Pas de logo officiel (visuels FECAFOOT exclus) : une icône de trophée est affichée à la place.
export const COUPES = [
  { cle: 'sc', label: 'Super Coupe', logo: null },
];

// Toutes les compétitions qui ont des matchs
export const TOUTES_COMPETITIONS = [...COMPETITIONS, ...COUPES];

// Nom affiché en entier : « MTN Elite One », « Super Coupe »
export function nomCompetition(cle) {
  const c = TOUTES_COMPETITIONS.find(x => x.cle === cle);
  if (!c) return '';
  return COUPES.includes(c) ? c.label : `MTN ${c.label}`;
}

// season API -> [année de début, année de fin] (source : /leagues?id=411, Elite One)
const DATES_SAISONS = {
  2016: [2016, 2016],
  2017: [2017, 2017],
  2018: [2018, 2018],
  2019: [2019, 2019],
  2020: [2019, 2020],
  2021: [2020, 2021],
  2022: [2022, 2022],
  2023: [2022, 2023],
  2024: [2023, 2024],
  2025: [2024, 2025],
  2026: [2026, 2026],
  2027: [2026, 2027],
};

// Première saison disponible chez API-Football (2016-2019 : classements et
// résultats seulement, pas de buteurs ; buteurs disponibles à partir de 2020)
export const ANNEE_DEBUT = 2016;

// Saison réellement en cours chez API-Football ("current": true)
export const SAISON_EN_COURS = 2027;

// Saisons déjà importées dans F237Db (season API → SaisonId par compétition).
// Ajoute une ligne ici chaque fois que tu importes une nouvelle saison.
// sc = Super Coupe. Attention à l'année : le match du 11 déc. 2026 (season API 1166 = 2026)
// appartient à la saison 2026-27, donc à la clé 2027 ici.
export const SAISONS_DB = {
  2027: { one: 8, two: 9, sc: 12 },  // 2026-27 (saison en cours ; Elite Two : pas encore de buteurs chez l'API) — sc 12 : À VÉRIFIER (Super Coupe du 11 déc. 2026)
  2026: { one: 3, two: 4, sc: 13 },  // 2026 (sc 13 : Super Coupe de fév. 2026)
  2025: { one: 10, two: 11 }, // 2024-25 (Elite Two : classement calculé, l'API n'en fournit pas)
  2024: { one: 1, two: 2 },   // 2023-24 (Elite Two : classement calculé, l'API n'en fournit pas)
  2023: { one: 5, two: 6 },   // 2022-23 (Elite Two : classement calculé, l'API n'en fournit pas)
  2022: { one: 7 },           // 2022    (pas d'Elite Two cette année-là chez API-Football)
};

// Saison affichée par défaut : la plus récente qui a des données
export const ANNEE_ACTUELLE = Math.max(...Object.keys(SAISONS_DB).map(Number));

// Saisons du menu : uniquement celles importées dans F237Db, de la plus récente à la plus ancienne.
// (Pour en ajouter une : l'importer via /api/sync/saison puis l'ajouter dans SAISONS_DB.)
export const SAISONS = Object.keys(SAISONS_DB).map(Number).sort((a, b) => b - a);

// 2026 -> "2026" ; 2027 -> "2026-27"
export function libelleSaison(annee) {
  const dates = DATES_SAISONS[annee];
  if (!dates || dates[0] === dates[1]) return String(annee);
  return `${dates[0]}-${String(dates[1] % 100).padStart(2, '0')}`;
}

// Retrouve l'année et la compétition d'un SaisonId (ex. 3 → { annee: 2026, cle: 'one', label: 'Elite One' })
export function infosSaison(saisonId) {
  for (const [annee, ids] of Object.entries(SAISONS_DB)) {
    for (const [cle, id] of Object.entries(ids)) {
      if (id === saisonId) {
        const label = TOUTES_COMPETITIONS.find(c => c.cle === cle)?.label ?? '';
        return { annee: Number(annee), cle, label, nom: nomCompetition(cle) };
      }
    }
  }
  return null;
}

// Tous les SaisonId connus, de la saison la plus récente à la plus ancienne
export const TOUS_LES_SAISON_IDS = Object.keys(SAISONS_DB)
  .sort((a, b) => b - a)
  .flatMap(a => Object.values(SAISONS_DB[a]))
  .filter(id => id != null);