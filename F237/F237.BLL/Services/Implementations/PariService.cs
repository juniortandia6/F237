using F237.BLL.Services.Interfaces;
using F237.DAL.Data;
using F237.DAL.Repositories.Interfaces;
using F237.Domain.Entities;
using F237.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace F237.BLL.Services.Implementations
{
    /// <summary>
    /// Paris en points FICTIFS (aucune valeur en argent).
    ///  - Placer un pari : la cote est relue dans la base (jamais celle envoyée par le navigateur),
    ///    puis figée dans le pari ; la mise est retirée du solde tout de suite.
    ///  - Régler les paris : match terminé -> gagné (Mise × Cote crédités) ou perdu ;
    ///    match annulé, ou reporté depuis plus de 3 jours -> remboursé (mise rendue).
    /// </summary>
    public class PariService : IPariService
    {
        public const int MISE_MIN = 10;
        public const int MISE_MAX = 500;

        private readonly IPariRepository _pariRepository;
        private readonly F237DbContext _context;

        public PariService(IPariRepository pariRepository, F237DbContext context)
        {
            _pariRepository = pariRepository;
            _context = context;
        }

        public async Task<IEnumerable<Pari>> GetParisParUtilisateurAsync(int utilisateurId)
        {
            return await _pariRepository.GetParisParUtilisateurAsync(utilisateurId);
        }

        /// <summary>
        /// Historique d'un joueur : ses paris avec le match (équipes, logos, date, score),
        /// du plus récent au plus ancien. Sans objets liés : rien à craindre pour le JSON.
        /// </summary>
        public async Task<List<HistoriquePariDto>> GetHistoriqueAsync(int utilisateurId)
        {
            return await _context.Paris.AsNoTracking()
                .Where(p => p.UtilisateurId == utilisateurId)
                .OrderByDescending(p => p.DatePari)
                .Select(p => new HistoriquePariDto
                {
                    Id = p.Id,
                    MatchId = p.MatchId,
                    Pronostic = p.Pronostic.ToString(),
                    Mise = p.Mise,
                    Cote = p.Cote,
                    CoteEstimee = p.CoteEstimee,
                    GainPotentiel = p.GainPotentiel,
                    Statut = p.Statut.ToString(),
                    DatePari = p.DatePari,
                    DateMatch = p.Match.DateMatch,
                    StatutMatch = (int)p.Match.Statut,
                    ScoreDomicile = p.Match.ScoreDomicile,
                    ScoreExterieur = p.Match.ScoreExterieur,
                    EquipeDomicile = p.Match.EquipeDomicile.Nom,
                    LogoDomicile = p.Match.EquipeDomicile.LogoUrl,
                    EquipeExterieur = p.Match.EquipeExterieur.Nom,
                    LogoExterieur = p.Match.EquipeExterieur.LogoUrl,
                })
                .ToListAsync();
        }

        public async Task<IEnumerable<Pari>> GetParisParMatchAsync(int matchId)
        {
            return await _pariRepository.GetParisParMatchAsync(matchId);
        }

        public async Task<IEnumerable<Pari>> GetParisParGroupeAsync(int pariGroupeId)
        {
            return await _pariRepository.GetParisParGroupeAsync(pariGroupeId);
        }

        public async Task<Pari> PlacerPariAsync(int utilisateurId, int matchId, string pronostic, int mise)
        {
            if (mise < MISE_MIN || mise > MISE_MAX)
                throw new PariException($"La mise doit être comprise entre {MISE_MIN} et {MISE_MAX} points.");
            var choix = LirePronostic(pronostic)
                ?? throw new PariException("Pronostic inconnu : utilise 1, X ou 2.");

            await using var transaction = await _context.Database.BeginTransactionAsync();

            var match = await _context.Matchs.FirstOrDefaultAsync(m => m.Id == matchId)
                ?? throw new PariException("Match introuvable.");
            if (match.Statut != StatutMatchEnum.Planifié || match.DateMatch <= DateTime.UtcNow)
                throw new PariException("Les paris sont fermés pour ce match.");

            // Cote lue dans la base : le navigateur ne peut pas en inventer une
            var cote = choix switch
            {
                ResultatPariEnum.Domicile => match.CoteDomicile,
                ResultatPariEnum.Nul => match.CoteNul,
                _ => match.CoteExterieur,
            };
            if (cote == null)
                throw new PariException("Pas encore de cotes pour ce match.");

            // Un seul pari par joueur et par match
            if (await _context.Paris.AnyAsync(p => p.UtilisateurId == utilisateurId && p.MatchId == matchId))
                throw new PariException("Tu as déjà parié sur ce match.");

            // Débit du solde en une seule requête SQL : impossible de miser deux fois le même point
            // (deux clics rapides, deux onglets...)
            var debite = await _context.Utilisateurs
                .Where(u => u.Id == utilisateurId && u.SoldePoints >= mise)
                .ExecuteUpdateAsync(s => s.SetProperty(u => u.SoldePoints, u => u.SoldePoints - mise));
            if (debite == 0)
                throw new PariException($"Solde insuffisant pour miser {mise} points.");

            var pari = new Pari
            {
                UtilisateurId = utilisateurId,
                MatchId = matchId,
                Pronostic = choix,
                Mise = mise,
                Cote = cote,
                CoteEstimee = match.CotesEstimees,
                GainPotentiel = (int)Math.Floor(mise * cote.Value),
                Statut = StatutPariEnum.EnAttente,
                DatePari = DateTime.UtcNow,
            };
            _context.Paris.Add(pari);
            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
            return pari;
        }

        /// <summary>Règle les paris d'un match (terminé, annulé ou reporté depuis plus de 3 jours).</summary>
        public async Task TraiterParisApresMatchAsync(int matchId)
        {
            await ReglerAsync(_context.Paris.Where(p => p.MatchId == matchId));
        }

        /// <summary>Règle les paris en attente de TOUS les matchs (terminés, annulés, reportés). Renvoie le nombre de paris réglés.</summary>
        public async Task<int> TraiterParisTerminesAsync()
        {
            return await ReglerAsync(_context.Paris);
        }

        // Match reporté sans nouvelle date : on rembourse s'il n'est toujours pas joué
        // ce nombre de jours après sa date prévue (comme les bookmakers).
        private const int JOURS_AVANT_REMBOURSEMENT = 3;

        // Règle les paris encore "en attente" dont le match est fini, annulé, ou reporté depuis trop longtemps :
        //  - match terminé : gagné (gain = mise × cote crédité) ou perdu ;
        //  - match annulé, ou reporté depuis plus de 3 jours : remboursé (mise rendue).
        // Ne touche qu'aux paris "en attente" : relancer ne crédite jamais deux fois.
        private async Task<int> ReglerAsync(IQueryable<Pari> source)
        {
            var limiteReport = DateTime.UtcNow.AddDays(-JOURS_AVANT_REMBOURSEMENT);
            var paris = await source
                .Include(p => p.Match)
                .Where(p => p.Statut == StatutPariEnum.EnAttente
                    && ((p.Match.Statut == StatutMatchEnum.Terminé
                            && p.Match.ScoreDomicile != null && p.Match.ScoreExterieur != null)
                        || p.Match.Statut == StatutMatchEnum.Annulé
                        || (p.Match.Statut == StatutMatchEnum.Reporté && p.Match.DateMatch < limiteReport)))
                .ToListAsync();
            if (paris.Count == 0) return 0;

            await using var transaction = await _context.Database.BeginTransactionAsync();
            foreach (var pari in paris)
            {
                var m = pari.Match;
                int credit;

                if (m.Statut != StatutMatchEnum.Terminé)
                {
                    // Match annulé ou reporté trop longtemps : la mise est rendue
                    pari.Statut = StatutPariEnum.Remboursé;
                    credit = pari.Mise;
                }
                else
                {
                    var resultat = m.ScoreDomicile > m.ScoreExterieur ? ResultatPariEnum.Domicile
                        : m.ScoreExterieur > m.ScoreDomicile ? ResultatPariEnum.Extérieur
                        : ResultatPariEnum.Nul;
                    if (pari.Pronostic == resultat)
                    {
                        pari.Statut = StatutPariEnum.Gagné;
                        // Anciens paris sans cote figée : on garde l'ancienne règle (mise × 2)
                        credit = pari.GainPotentiel ?? pari.Mise * 2;
                    }
                    else
                    {
                        pari.Statut = StatutPariEnum.Perdu;
                        credit = 0;
                    }
                }

                if (credit > 0)
                    await _context.Utilisateurs
                        .Where(u => u.Id == pari.UtilisateurId)
                        .ExecuteUpdateAsync(s => s.SetProperty(u => u.SoldePoints, u => u.SoldePoints + credit));
            }
            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
            return paris.Count;
        }

        public async Task<int> GetSoldePointsAsync(int utilisateurId)
        {
            return await _pariRepository.GetSoldePointsUtilisateurAsync(utilisateurId);
        }

        // "1", "dom", "Domicile" -> Domicile ; "X", "nul" -> Nul ; "2", "ext", "Extérieur" -> Extérieur
        private static ResultatPariEnum? LirePronostic(string? texte) => texte?.Trim().ToLowerInvariant() switch
        {
            "1" or "dom" or "domicile" => ResultatPariEnum.Domicile,
            "x" or "n" or "nul" => ResultatPariEnum.Nul,
            "2" or "ext" or "exterieur" or "extérieur" => ResultatPariEnum.Extérieur,
            _ => null,
        };
    }

    /// <summary>Un pari de l'historique d'un joueur, avec son match.</summary>
    public class HistoriquePariDto
    {
        public int Id { get; set; }
        public int MatchId { get; set; }
        public string Pronostic { get; set; } = string.Empty;   // Domicile / Nul / Extérieur
        public int Mise { get; set; }
        public decimal? Cote { get; set; }
        public bool CoteEstimee { get; set; }
        public int? GainPotentiel { get; set; }
        public string Statut { get; set; } = string.Empty;      // EnAttente / Gagné / Perdu
        public DateTime DatePari { get; set; }
        public DateTime DateMatch { get; set; }
        public int StatutMatch { get; set; }
        public int? ScoreDomicile { get; set; }
        public int? ScoreExterieur { get; set; }
        public string EquipeDomicile { get; set; } = string.Empty;
        public string? LogoDomicile { get; set; }
        public string EquipeExterieur { get; set; } = string.Empty;
        public string? LogoExterieur { get; set; }
    }

    /// <summary>Pari refusé (message montré tel quel au joueur).</summary>
    public class PariException : Exception
    {
        public PariException(string message) : base(message) { }
    }
}