using F237.Domain.Enums;

namespace F237.Domain.Entities
{
    public class Match
    {
        public int Id { get; set; }
        public int ApiFootballId { get; set; }
        public int EquipeDomicileId { get; set; }
        public int EquipeExterieurId { get; set; }
        public int? ScoreDomicile { get; set; }
        public int? ScoreExterieur { get; set; }
        public DateTime DateMatch { get; set; }
        public StatutMatchEnum Statut { get; set; }
        public int SaisonId { get; set; }
        // Dernière heure reçue de l'API (UTC) et heure corrigée à la main par l'admin
        public DateTime? DateApi { get; set; }
        public bool HeureManuelle { get; set; } = false;

        // Score corrigé à la main par l'admin : les imports et le direct ne le touchent plus
        // (ni le statut, ni le score). Utile quand l'API elle-même a un mauvais score.
        public bool ScoreVerrouille { get; set; } = false;

        // Score à la mi-temps (API : score.halftime). Utile quand l'API ne donne pas
        // le détail des buts (ex. Elite Two) : 1re MT = mi-temps, 2e MT = final - mi-temps.
        public int? ScoreMiTempsDomicile { get; set; }
        public int? ScoreMiTempsExterieur { get; set; }

        // Numéro de journée (API : league.round, "Regular Season - 3" -> 3). Null si inconnu.
        public int? Journee { get; set; }

        // Cotes 1 / X / 2. Deux sources possibles :
        //  - bookmakers (API : /odds, pari "Match Winner", moyenne) : CotesEstimees = false.
        //    L'API ne les donne que 1 à 7 jours avant le match ; on garde les dernières reçues.
        //  - calculées par F237 (EstimateurCotes) quand l'API n'en a pas : CotesEstimees = true.
        //    Les vraies cotes remplacent toujours les cotes calculées, jamais l'inverse.
        public decimal? CoteDomicile { get; set; }
        public decimal? CoteNul { get; set; }
        public decimal? CoteExterieur { get; set; }
        public bool CotesEstimees { get; set; } = false;
        public DateTime? CotesMajLe { get; set; }   // UTC

        // Navigation
        public Equipe EquipeDomicile { get; set; } = null!;
        public Equipe EquipeExterieur { get; set; } = null!;
        public Saison Saison { get; set; } = null!;
        public ICollection<Pari> Paris { get; set; } = new List<Pari>();
        public ICollection<ButMatch> Buts { get; set; } = new List<ButMatch>();
        public ICollection<EvenementMatch> Evenements { get; set; } = new List<EvenementMatch>();
    }
}