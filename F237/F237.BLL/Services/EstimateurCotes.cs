// F237.BLL/Services/EstimateurCotes.cs
// Cotes 1 / X / 2 calculées par F237 quand les bookmakers n'en donnent pas
// (Elite Two, ou match encore trop loin : l'API ne donne les cotes que 1 à 7 jours avant).
//
// Méthode (modèle de Poisson, classique pour le football) :
//  1. Pour chaque équipe : buts marqués et encaissés par match, sur les matchs déjà joués.
//     On « tire » ces moyennes vers la moyenne de la ligue (lissage), sinon une équipe
//     avec 1 seul match joué aurait des cotes absurdes.
//  2. Buts attendus = moyenne ligue × attaque de l'équipe × défense adverse,
//     avec un petit avantage pour l'équipe qui reçoit.
//  3. Loi de Poisson -> probabilités 1 / X / 2 -> cotes avec une marge, bornées.
//
// Aucune dépendance : on lui donne les matchs joués, il rend les cotes.

using System;
using System.Collections.Generic;
using System.Linq;
using F237.Domain.Entities;

namespace F237.BLL.Services
{
    public static class EstimateurCotes
    {
        private const double BUTS_PAR_EQUIPE_DEFAUT = 1.15; // si trop peu de matchs joués
        private const double LISSAGE = 4.0;                 // = « 4 matchs moyens » ajoutés à chaque équipe
        private const double AVANTAGE_DOMICILE = 1.12;
        private const double DESAVANTAGE_EXTERIEUR = 0.90;
        private const double BONUS_NUL = 1.10;              // Poisson sous-estime un peu les nuls
        private const double MARGE = 0.06;                  // les bookmakers en ont une aussi
        private const decimal COTE_MIN = 1.10m;
        private const decimal COTE_MAX = 15.00m;
        private const int BUTS_MAX = 10;

        public record Cotes(decimal Domicile, decimal Nul, decimal Exterieur);

        private record Stats(int Joues, int Marques, int Encaisses);

        /// <summary>
        /// Calcule les cotes d'un match.
        /// matchsJoues : matchs terminés servant de référence (saison en cours ; au début
        /// d'une saison, on peut y ajouter ceux de la saison précédente).
        /// </summary>
        public static Cotes Calculer(Match match, IEnumerable<Match> matchsJoues)
        {
            var joues = matchsJoues
                .Where(m => m.ScoreDomicile.HasValue && m.ScoreExterieur.HasValue && m.Id != match.Id)
                .ToList();

            var stats = StatsParEquipe(joues);

            // Moyenne de la ligue : buts par équipe et par match
            double moyenne = joues.Count >= 10
                ? joues.Sum(m => m.ScoreDomicile!.Value + m.ScoreExterieur!.Value) / (2.0 * joues.Count)
                : BUTS_PAR_EQUIPE_DEFAUT;

            var dom = Force(stats, match.EquipeDomicileId, moyenne);
            var ext = Force(stats, match.EquipeExterieurId, moyenne);

            double lambdaDom = moyenne * dom.attaque * ext.defense * AVANTAGE_DOMICILE;
            double lambdaExt = moyenne * ext.attaque * dom.defense * DESAVANTAGE_EXTERIEUR;

            var (p1, pX, p2) = Probabilites(lambdaDom, lambdaExt);
            return new Cotes(EnCote(p1), EnCote(pX), EnCote(p2));
        }

        private static Dictionary<int, Stats> StatsParEquipe(List<Match> joues)
        {
            var d = new Dictionary<int, Stats>();
            void Ajouter(int equipe, int pour, int contre)
            {
                d.TryGetValue(equipe, out var s);
                s ??= new Stats(0, 0, 0);
                d[equipe] = new Stats(s.Joues + 1, s.Marques + pour, s.Encaisses + contre);
            }
            foreach (var m in joues)
            {
                Ajouter(m.EquipeDomicileId, m.ScoreDomicile!.Value, m.ScoreExterieur!.Value);
                Ajouter(m.EquipeExterieurId, m.ScoreExterieur!.Value, m.ScoreDomicile!.Value);
            }
            return d;
        }

        // attaque > 1 = marque plus que la moyenne ; defense > 1 = encaisse plus que la moyenne
        private static (double attaque, double defense) Force(Dictionary<int, Stats> stats, int equipeId, double moyenne)
        {
            stats.TryGetValue(equipeId, out var s);
            s ??= new Stats(0, 0, 0);
            double attaque = (s.Marques + LISSAGE * moyenne) / (s.Joues + LISSAGE) / moyenne;
            double defense = (s.Encaisses + LISSAGE * moyenne) / (s.Joues + LISSAGE) / moyenne;
            return (attaque, defense);
        }

        private static (double p1, double pX, double p2) Probabilites(double lDom, double lExt)
        {
            double p1 = 0, pX = 0, p2 = 0;
            for (int i = 0; i <= BUTS_MAX; i++)
                for (int j = 0; j <= BUTS_MAX; j++)
                {
                    double p = Poisson(lDom, i) * Poisson(lExt, j);
                    if (i > j) p1 += p; else if (i == j) pX += p; else p2 += p;
                }
            pX *= BONUS_NUL;
            double total = p1 + pX + p2;
            return (p1 / total, pX / total, p2 / total);
        }

        private static double Poisson(double lambda, int k)
        {
            double r = Math.Exp(-lambda);
            for (int i = 1; i <= k; i++) r *= lambda / i;
            return r;
        }

        private static decimal EnCote(double probabilite)
        {
            var cote = (decimal)(1.0 / (probabilite * (1.0 + MARGE)));
            return Math.Round(Math.Clamp(cote, COTE_MIN, COTE_MAX), 2);
        }
    }
}