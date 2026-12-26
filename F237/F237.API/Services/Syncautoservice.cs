// F237.API/Services/SyncAutoService.cs

using F237.BLL.Services.Interfaces;
using F237.DAL.Data;
using Microsoft.EntityFrameworkCore;

namespace F237.API.Services
{
    /// <summary>
    /// Synchronisation automatique avec API-Football, sans passer par Postman.
    ///   1. Après chaque match terminé (signalé par LiveScoreService) : réimport de sa
    ///      saison 10 min puis 60 min après la fin -> score final, buteurs, classement
    ///      et flèches d'évolution à jour (l'API met parfois quelques minutes à suivre).
    ///   2. Toutes les 6 heures : réimport des saisons en cours -> heures corrigées,
    ///      matchs reportés, nouveaux matchs programmés ; + cotes des matchs à venir (toutes les ligues)
    ///      et règlement des paris des matchs terminés.
    /// Un import de saison coûte environ 5 requêtes : largement dans le plan Pro.
    /// </summary>
    public class SyncAutoService : BackgroundService
    {
        private readonly IServiceProvider _services;
        private readonly ILogger<SyncAutoService> _logger;

        private static readonly TimeSpan INTERVALLE_GENERAL = TimeSpan.FromHours(6);
        private static readonly TimeSpan PREMIER_IMPORT = TimeSpan.FromMinutes(5); // après le démarrage de l'API

        // Imports demandés : (SaisonId, quand)
        private static readonly List<(int SaisonId, DateTime Quand)> _planifies = new();
        private static readonly object _verrou = new();

        public SyncAutoService(IServiceProvider services, ILogger<SyncAutoService> logger)
        {
            _services = services;
            _logger = logger;
        }

        /// <summary>Demande le réimport d'une saison dans "delai" (appelé quand un match se termine).</summary>
        public static void Planifier(int saisonId, TimeSpan delai)
        {
            var quand = DateTime.UtcNow + delai;
            lock (_verrou)
            {
                // Pas de doublon : un import déjà prévu à 2 minutes près suffit
                if (_planifies.Any(p => p.SaisonId == saisonId && Math.Abs((p.Quand - quand).TotalMinutes) < 2)) return;
                _planifies.Add((saisonId, quand));
            }
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _logger.LogInformation("🔄 SyncAutoService démarré");
            var prochainImportGeneral = DateTime.UtcNow + PREMIER_IMPORT;

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    // 1. Imports demandés après des fins de match
                    List<int> aImporter;
                    lock (_verrou)
                    {
                        var dus = _planifies.Where(p => p.Quand <= DateTime.UtcNow).ToList();
                        _planifies.RemoveAll(p => p.Quand <= DateTime.UtcNow);
                        aImporter = dus.Select(p => p.SaisonId).Distinct().ToList();
                    }
                    foreach (var saisonId in aImporter)
                        await ImporterAsync(saisonId, "fin de match", stoppingToken);

                    // 2. Import régulier des saisons en cours
                    if (DateTime.UtcNow >= prochainImportGeneral)
                    {
                        foreach (var saisonId in await SaisonsEnCoursAsync(stoppingToken))
                            await ImporterAsync(saisonId, "import régulier", stoppingToken);
                        prochainImportGeneral = DateTime.UtcNow + INTERVALLE_GENERAL;
                    }
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    _logger.LogError(ex, "❌ Erreur dans SyncAutoService");
                }

                await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken);
            }
        }

        // Saisons dont les dates englobent aujourd'hui (avec une marge d'une semaine après la fin)
        private async Task<List<int>> SaisonsEnCoursAsync(CancellationToken ct)
        {
            using var scope = _services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<F237DbContext>();
            var maintenant = DateTime.UtcNow;
            return await context.Saisons
                .Where(s => s.DateDebut <= maintenant.AddDays(3) && s.DateFin >= maintenant.AddDays(-7))
                .Select(s => s.Id)
                .ToListAsync(ct);
        }

        private async Task ImporterAsync(int saisonId, string raison, CancellationToken ct)
        {
            using var scope = _services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<F237DbContext>();
            var api = scope.ServiceProvider.GetRequiredService<IApiFootballService>();

            var saison = await context.Saisons.FirstOrDefaultAsync(s => s.Id == saisonId, ct);
            if (saison == null) return;

            // Division 0 = Elite One (411), 1 = Elite Two (813), 2 = Super Coupe (1166) ; Annee = paramètre "season" de l'API
            var leagueId = F237.BLL.Services.Implementations.ApiFootballService.LigueDe(saison.Division);
            var resultat = await api.ImporterSaisonAsync(leagueId, saison.Annee);

            // Classement calculé depuis nos matchs : toujours pour l'Elite Two, et pour l'Elite One
            // quand des scores saisis à la main ont été gardés (le classement de l'API ne les compte pas)
            if (resultat.DoitRecalculerClassement)
            {
                var classements = scope.ServiceProvider.GetRequiredService<IClassementService>();
                await classements.RecalculerClassementAsync(resultat.SaisonId);
                _logger.LogInformation("🧮 Classement recalculé depuis nos matchs ({Raison})",
                    resultat.ClassementCalcule ? "Elite Two" : $"{resultat.ScoresManuelsGardes} score(s) saisi(s) à la main");
            }

            // Cotes 1 / X / 2 de toutes les ligues : vraies cotes des bookmakers quand l'API en a
            // (surtout l'Elite One), sinon cotes calculées par F237 (1 à 3 requêtes)
            try
            {
                var nb = await api.SyncCotesAsync(leagueId, saison.Annee);
                _logger.LogInformation("🎲 Cotes mises à jour ({Nom}) : {Nb} match(s)", saison.Nom, nb);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogWarning(ex, "⚠️ Cotes non mises à jour");
            }

            // Paris des matchs terminés : gagnés / perdus, et gains crédités aux joueurs
            try
            {
                var paris = scope.ServiceProvider.GetRequiredService<IPariService>();
                var nbParis = await paris.TraiterParisTerminesAsync();
                if (nbParis > 0) _logger.LogInformation("🏁 Paris réglés : {Nb}", nbParis);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogWarning(ex, "⚠️ Paris non réglés");
            }

            _logger.LogInformation("🔄 Import auto ({Raison}) : {Nom} — {Matchs} matchs, {Classement} lignes de classement, {Buts} buts, erreur : {Erreur}",
                raison, saison.Nom, resultat.Matchs, resultat.EquipesClassement, resultat.ButsImportes, resultat.Erreur ?? "aucune");
        }
    }
}