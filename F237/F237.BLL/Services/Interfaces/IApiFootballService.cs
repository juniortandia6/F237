using F237.Domain.Entities;

namespace F237.BLL.Services.Interfaces
{
    public interface IApiFootballService
    {
        Task<bool> TestConnectionAsync();
        Task SyncEquipesAsync(int leagueId, int saison);
        Task SyncMatchsJourneeAsync(int leagueId, int saison, int saisonId = 1);
        Task SyncScoresLiveAsync(int leagueId);
        Task SyncClassementAsync(int leagueId, int saison, int saisonId = 1);
        Task SyncJoueursAsync(int leagueId, int saison);
        Task SyncEvenementsAsync(int leagueId, int saison, int saisonId);

        /// <summary>
        /// Importe une saison complète (saison, équipes, matchs, classement, buts)
        /// pour une ligue. "saison" = paramètre "season" d'API-Football (ex. 2022).
        /// Peut être relancé sans risque : ce qui existe déjà n'est pas dupliqué,
        /// et les buts reprennent là où l'import s'était arrêté.
        /// </summary>
        Task<ResultatImportSaison> ImporterSaisonAsync(int leagueId, int saison);

        /// <summary>
        /// Cotes 1 / X / 2 des matchs à venir (GET /odds, pari "Match Winner").
        /// Moyenne de tous les bookmakers. Renvoie le nombre de matchs mis à jour.
        /// Seule l'Elite One (411) a des cotes dans l'API.
        /// </summary>
        Task<int> SyncCotesAsync(int leagueId, int saison);

        /// <summary>Requêtes restantes aujourd'hui (GET /status, ne consomme pas de quota).</summary>
        Task<QuotaApiFootball?> GetQuotaAsync();

        /// <summary>Corrige l'heure d'un match à la main (null si le match est introuvable).</summary>
        Task<Match?> CorrigerHeureMatchAsync(int apiFootballId, DateTimeOffset heure);

        /// <summary>Annule la correction : retour à l'heure de l'API (null si introuvable).</summary>
        Task<Match?> AnnulerCorrectionHeureAsync(int apiFootballId);

        // Logo d'un club remplacé à la main (protégé de l'import)
        Task<Equipe?> DefinirLogoEquipeAsync(int equipeId, string logoUrl);
        Task<Equipe?> AnnulerLogoEquipeAsync(int equipeId);
    }

    public class ResultatImportSaison
    {
        public int LeagueId { get; set; }
        public int Saison { get; set; }
        public int SaisonId { get; set; }
        public string NomSaison { get; set; } = string.Empty;
        public int EquipesAjoutees { get; set; }
        public int Matchs { get; set; }
        public int EquipesClassement { get; set; }
        public int ButsImportes { get; set; }

        /// <summary>
        /// Matchs terminés en base (score saisi à la main dans l'admin) que l'API donne encore
        /// "pas commencé" : on les a gardés tels quels. S'il y en a, l'appelant recalcule le classement
        /// (celui de l'API ne les compte pas).
        /// </summary>
        public int ScoresManuelsGardes { get; set; }

        /// <summary>
        /// True pour l'Elite Two : l'import n'a pas pris le classement de l'API, l'appelant doit
        /// le recalculer depuis nos matchs (IClassementService.RecalculerClassementAsync).
        /// </summary>
        public bool ClassementCalcule { get; set; }

        /// <summary>Faut-il recalculer le classement depuis nos matchs après cet import ?</summary>
        // Jamais pour la Super Coupe (1166) : pas de classement
        public bool DoitRecalculerClassement => SaisonId != 0 && LeagueId != 1166 && (ClassementCalcule || ScoresManuelsGardes > 0);

        /// <summary>False si l'API ne fournit pas les buteurs de cette ligue (ex. Elite Two) : étape des buts sautée.</summary>
        public bool ButsFournis { get; set; } = true;
        public int MatchsSansButsRestants { get; set; }
        public int RequetesUtilisees { get; set; }
        public int? RequetesRestantes { get; set; }
        public bool Termine { get; set; }
        public string? Erreur { get; set; }
    }

    public class QuotaApiFootball
    {
        public string Plan { get; set; } = string.Empty;
        public int RequetesDuJour { get; set; }
        public int LimiteParJour { get; set; }
        public int Restantes => LimiteParJour - RequetesDuJour;
    }
}