using F237.Domain.Enums;

namespace F237.Domain.Entities
{
    public class Pari
    {
        public int Id { get; set; }
        public int UtilisateurId { get; set; }
        public int MatchId { get; set; }
        public ResultatPariEnum Pronostic { get; set; }
        public int Mise { get; set; }

        // Cote du pronostic AU MOMENT du pari (1, X ou 2). Elle ne change plus ensuite,
        // même si les cotes du match bougent (vraies cotes qui arrivent, recalcul F237).
        // Le gain se calcule toujours avec cette cote : gain = Mise × Cote.
        public decimal? Cote { get; set; }
        public bool CoteEstimee { get; set; }   // true = cote calculée par F237, false = bookmakers

        public int? GainPotentiel { get; set; }
        public StatutPariEnum Statut { get; set; } = StatutPariEnum.EnAttente;
        public DateTime DatePari { get; set; } = DateTime.UtcNow;   // UTC, comme les dates des matchs
        public int? PariGroupeId { get; set; }

        // Navigation
        public Utilisateur Utilisateur { get; set; } = null!;
        public Match Match { get; set; } = null!;
        public PariGroupe? PariGroupe { get; set; }
    }
}