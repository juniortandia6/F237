namespace F237.API.DTOs
{
    public class MatchDto
    {
        public int Id { get; set; }
        public int ApiFootballId { get; set; }
        public DateTime DateMatch { get; set; }
        public int Statut { get; set; }
        public int? ScoreDomicile { get; set; }
        public int? ScoreExterieur { get; set; }
        public int? ScoreMiTempsDomicile { get; set; }
        public int? ScoreMiTempsExterieur { get; set; }
        public int? Journee { get; set; }
        public int SaisonId { get; set; }
        public bool HeureManuelle { get; set; }          // heure corrigée à la main par l'admin
        public bool ScoreVerrouille { get; set; }        // score corrigé à la main : l'API ne le change plus
        public int? MinuteLive { get; set; }
        public decimal? CoteDomicile { get; set; }       // cotes 1 / X / 2 (null = pas encore de cotes)
        public decimal? CoteNul { get; set; }
        public decimal? CoteExterieur { get; set; }
        public bool CotesEstimees { get; set; }          // true = cotes calculées par F237, false = bookmakers
        public DateTime? CotesMajLe { get; set; }
        public EquipeSimpleDto? EquipeDomicile { get; set; }
        public EquipeSimpleDto? EquipeExterieur { get; set; }
        public List<ButDto> Buts { get; set; } = new List<ButDto>();
    }

    public class EquipeSimpleDto
    {
        public int Id { get; set; }
        public string Nom { get; set; } = string.Empty;
        public string? LogoUrl { get; set; }
        public int Division { get; set; }
    }

    public class ButDto
    {
        public int Id { get; set; }                      // sert à l'admin (modifier / supprimer un but)
        public int Minute { get; set; }
        public int? MinuteAdditionnelle { get; set; }    // temps additionnel : 90+7 -> Minute 90, MinuteAdditionnelle 7
        public int? JoueurId { get; set; }               // joueur de l'effectif (null = buteur pas encore relié)
        public string NomJoueur { get; set; } = string.Empty;
        public string NomEquipe { get; set; } = string.Empty;
        public bool EstButCSC { get; set; }
        public bool EstPenalty { get; set; }
    }
}