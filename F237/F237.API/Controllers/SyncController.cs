using F237.BLL.Services.Interfaces;
using F237.DAL.Data;
using F237.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using F237.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
namespace F237.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = Roles.Admin)] // toutes les routes /api/sync/* sont réservées aux admins
    public class SyncController : ControllerBase
    {
        private readonly IApiFootballService _apiFootballService;
        private readonly IClassementService _classementService;
        private const int ELITE_ONE_ID = 411;
        private const int ELITE_TWO_ID = 813;
        private const int SUPER_COUPE_ID = 1166;
        private readonly F237DbContext _context;

        public SyncController(IApiFootballService apiFootballService, IClassementService classementService, F237DbContext context)
        {
            _apiFootballService = apiFootballService;
            _classementService = classementService;
            _context = context;
        }

        // Saison en cours d'une division = la plus récente importée dans F237Db.
        // Plus besoin de changer l'année et les Id à la main à chaque nouvelle saison :
        // il suffit d'importer la nouvelle saison (POST /api/sync/saison).
        // Renvoie (Annee = season de l'API, Id = Id de la saison dans F237Db).
        private async Task<(int Annee, int Id)> SaisonEnCoursAsync(DivisionEnum division)
        {
            var s = await _context.Saisons.AsNoTracking()
                .Where(x => x.Division == division)
                .OrderByDescending(x => x.Annee)
                .Select(x => new { x.Annee, x.Id })
                .FirstOrDefaultAsync();
            if (s == null) throw new InvalidOperationException($"Aucune saison {division} dans la base : importe-la d'abord avec POST /api/sync/saison.");
            return (s.Annee, s.Id);
        }

        private Task<(int Annee, int Id)> EliteOneAsync() => SaisonEnCoursAsync(DivisionEnum.EliteOne);
        private Task<(int Annee, int Id)> EliteTwoAsync() => SaisonEnCoursAsync(DivisionEnum.EliteTwo);

        // GET /api/sync/saisons-en-cours — pour vérifier quelles saisons les synchros utilisent
        [HttpGet("saisons-en-cours")]
        public async Task<IActionResult> SaisonsEnCours()
        {
            var one = await EliteOneAsync();
            var two = await EliteTwoAsync();
            return Ok(new
            {
                eliteOne = new { season = one.Annee, saisonId = one.Id },
                eliteTwo = new { season = two.Annee, saisonId = two.Id },
            });
        }

        [HttpGet("test")]
        public async Task<IActionResult> TestConnection()
        {
            var result = await _apiFootballService.TestConnectionAsync();
            return Ok(new { connected = result });
        }

        // GET /api/sync/quota — requêtes restantes aujourd'hui (ne consomme pas de quota)
        [HttpGet("quota")]
        public async Task<IActionResult> Quota()
        {
            var quota = await _apiFootballService.GetQuotaAsync();
            return quota == null ? StatusCode(502, "Impossible de lire le quota") : Ok(quota);
        }

        // POST /api/sync/saison?league=411&season=2022
        // Super Coupe : league=1166 (season 2026 = match du 11 déc. 2026, season 2025 = match de fév. 2026)
        // Importe une saison complète (saison, équipes, matchs, classement, buts).
        // Relançable sans risque : reprend là où il s'est arrêté.
        [HttpPost("saison")]
        public async Task<IActionResult> ImporterSaison([FromQuery] int league, [FromQuery] int season)
        {
            if (league != ELITE_ONE_ID && league != ELITE_TWO_ID && league != SUPER_COUPE_ID)
                return BadRequest($"Ligue inconnue : utilise {ELITE_ONE_ID} (Elite One), {ELITE_TWO_ID} (Elite Two) ou {SUPER_COUPE_ID} (Super Coupe).");

            var resultat = await _apiFootballService.ImporterSaisonAsync(league, season);
            // Classement calculé depuis nos matchs : toujours pour l'Elite Two, et pour l'Elite One
            // quand des scores saisis à la main ont été gardés (le classement de l'API ne les compte pas)
            if (resultat.DoitRecalculerClassement)
                await _classementService.RecalculerClassementAsync(resultat.SaisonId);
            return resultat.Erreur == null ? Ok(resultat) : StatusCode(207, resultat);
        }

        // POST /api/sync/cotes?league=411&season=2027   (Elite One)
        // POST /api/sync/cotes?league=813&season=2027   (Elite Two)
        // Sans season : saison en cours de la ligue.
        // Met à jour les cotes 1 / X / 2 des matchs à venir :
        //  - vraies cotes des bookmakers quand l'API en a (surtout l'Elite One, 1 à 7 jours avant le match) ;
        //  - sinon cotes calculées par F237 à partir des résultats (EstimateurCotes).
        // Fait aussi automatiquement toutes les 6 h.
        [HttpPost("cotes")]
        public async Task<IActionResult> SyncCotes([FromQuery] int league, [FromQuery] int? season)
        {
            if (league != ELITE_ONE_ID && league != ELITE_TWO_ID && league != SUPER_COUPE_ID)
                return BadRequest($"Ligue inconnue : utilise {ELITE_ONE_ID} (Elite One), {ELITE_TWO_ID} (Elite Two) ou {SUPER_COUPE_ID} (Super Coupe).");
            if (season == null && league == SUPER_COUPE_ID)
                return BadRequest("Pour la Super Coupe, précise season.");
            if (season == null)
                season = (league == ELITE_ONE_ID ? await EliteOneAsync() : await EliteTwoAsync()).Annee;
            var nb = await _apiFootballService.SyncCotesAsync(league, season.Value);
            return Ok(new { matchsMisAJour = nb });
        }

        // PUT /api/sync/match/1645866/heure   corps : { "heure": "2026-11-04T15:30:00+01:00" }
        // Corrige l'heure d'un match quand l'API a une heure provisoire fausse.
        // L'heure peut être donnée avec n'importe quel fuseau (+01:00 = heure du Cameroun).
        [HttpPut("match/{apiFootballId:int}/heure")]
        public async Task<IActionResult> CorrigerHeure(int apiFootballId, [FromBody] CorrectionHeureDto dto)
        {
            var match = await _apiFootballService.CorrigerHeureMatchAsync(apiFootballId, dto.Heure);
            return match == null
                ? NotFound($"Aucun match avec l'id API {apiFootballId}.")
                : Ok(new { match.Id, match.ApiFootballId, match.DateMatch, match.HeureManuelle });
        }

        // DELETE /api/sync/match/1645866/heure — revient à l'heure donnée par l'API
        [HttpDelete("match/{apiFootballId:int}/heure")]
        public async Task<IActionResult> AnnulerCorrectionHeure(int apiFootballId)
        {
            var match = await _apiFootballService.AnnulerCorrectionHeureAsync(apiFootballId);
            return match == null
                ? NotFound($"Aucun match avec l'id API {apiFootballId}.")
                : Ok(new { match.Id, match.ApiFootballId, match.DateMatch, match.HeureManuelle });
        }

        // PUT /api/sync/equipe/12/logo   corps : { "logoUrl": "/logos/victoria-united.png" }
        // Remplace le logo d'un club (image du dossier public/logos du frontend, ou une adresse https).
        [HttpPut("equipe/{equipeId:int}/logo")]
        public async Task<IActionResult> DefinirLogo(int equipeId, [FromBody] LogoEquipeDto dto)
        {
            var url = dto.LogoUrl?.Trim() ?? string.Empty;
            var valide = (url.StartsWith("/logos/") && !url.Contains(".."))
                         || (Uri.TryCreate(url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps);
            if (!valide || url.Length > 300)
                return BadRequest(new { message = "logoUrl doit commencer par /logos/ ou être une adresse https (300 caractères max)." });

            var equipe = await _apiFootballService.DefinirLogoEquipeAsync(equipeId, url);
            return equipe == null
                ? NotFound($"Aucune équipe avec l'id {equipeId}.")
                : Ok(new { equipe.Id, equipe.Nom, equipe.LogoUrl, equipe.LogoManuel, equipe.LogoApi });
        }

        // DELETE /api/sync/equipe/12/logo — revient au logo de l'API-Football
        [HttpDelete("equipe/{equipeId:int}/logo")]
        public async Task<IActionResult> AnnulerLogo(int equipeId)
        {
            var equipe = await _apiFootballService.AnnulerLogoEquipeAsync(equipeId);
            return equipe == null
                ? NotFound($"Aucune équipe avec l'id {equipeId}.")
                : Ok(new { equipe.Id, equipe.Nom, equipe.LogoUrl, equipe.LogoManuel });
        }

        [HttpPost("equipes")]
        public async Task<IActionResult> SyncEquipes()
        {
            var (one, two) = (await EliteOneAsync(), await EliteTwoAsync());
            await _apiFootballService.SyncEquipesAsync(ELITE_ONE_ID, one.Annee);
            await _apiFootballService.SyncEquipesAsync(ELITE_TWO_ID, two.Annee);
            return Ok("Équipes synchronisées avec succès");
        }

        [HttpPost("matchs")]
        public async Task<IActionResult> SyncMatchs()
        {
            var (one, two) = (await EliteOneAsync(), await EliteTwoAsync());
            await _apiFootballService.SyncMatchsJourneeAsync(ELITE_ONE_ID, one.Annee, one.Id);
            await _apiFootballService.SyncMatchsJourneeAsync(ELITE_TWO_ID, two.Annee, two.Id);
            return Ok("Matchs synchronisés avec succès");
        }

        [HttpPost("scores-live")]
        public async Task<IActionResult> SyncScoresLive()
        {
            await _apiFootballService.SyncScoresLiveAsync(ELITE_ONE_ID);
            await _apiFootballService.SyncScoresLiveAsync(ELITE_TWO_ID);
            return Ok("Scores live synchronisés avec succès");
        }

        [HttpPost("classement")]
        public async Task<IActionResult> SyncClassement()
        {
            var (one, two) = (await EliteOneAsync(), await EliteTwoAsync());
            await _apiFootballService.SyncClassementAsync(ELITE_ONE_ID, one.Annee, one.Id);
            await _apiFootballService.SyncClassementAsync(ELITE_TWO_ID, two.Annee, two.Id);
            return Ok("Classement synchronisé avec succès");
        }

        [HttpPost("joueurs")]
        public async Task<IActionResult> SyncJoueurs()
        {
            var (one, two) = (await EliteOneAsync(), await EliteTwoAsync());
            await _apiFootballService.SyncJoueursAsync(ELITE_ONE_ID, one.Annee);
            await _apiFootballService.SyncJoueursAsync(ELITE_TWO_ID, two.Annee);
            return Ok("Joueurs synchronisés avec succès");
        }

        [HttpPost("evenements")]
        public async Task<IActionResult> SyncEvenements()
        {
            var (one, two) = (await EliteOneAsync(), await EliteTwoAsync());
            await _apiFootballService.SyncEvenementsAsync(ELITE_ONE_ID, one.Annee, one.Id);
            await _apiFootballService.SyncEvenementsAsync(ELITE_TWO_ID, two.Annee, two.Id);
            return Ok("Événements synchronisés avec succès");
        }

        [HttpPost("tout")]
        public async Task<IActionResult> SyncTout()
        {
            var (one, two) = (await EliteOneAsync(), await EliteTwoAsync());
            await _apiFootballService.SyncEquipesAsync(ELITE_ONE_ID, one.Annee);
            await _apiFootballService.SyncEquipesAsync(ELITE_TWO_ID, two.Annee);
            await _apiFootballService.SyncMatchsJourneeAsync(ELITE_ONE_ID, one.Annee, one.Id);
            await _apiFootballService.SyncMatchsJourneeAsync(ELITE_TWO_ID, two.Annee, two.Id);
            await _apiFootballService.SyncClassementAsync(ELITE_ONE_ID, one.Annee, one.Id);
            await _apiFootballService.SyncClassementAsync(ELITE_TWO_ID, two.Annee, two.Id);
            await _apiFootballService.SyncJoueursAsync(ELITE_ONE_ID, one.Annee);
            await _apiFootballService.SyncJoueursAsync(ELITE_TWO_ID, two.Annee);
            await _apiFootballService.SyncEvenementsAsync(ELITE_ONE_ID, one.Annee, one.Id);
            await _apiFootballService.SyncEvenementsAsync(ELITE_TWO_ID, two.Annee, two.Id);
            return Ok("Synchronisation complète effectuée avec succès");
        }
    }

    // Corps de PUT /api/sync/match/{id}/heure
    public class CorrectionHeureDto
    {
        public DateTimeOffset Heure { get; set; }
    }

    public class LogoEquipeDto
    {
        public string? LogoUrl { get; set; }
    }
}