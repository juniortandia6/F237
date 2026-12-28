using System.Security.Claims;
using F237.BLL.Services.Implementations;
using F237.BLL.Services.Interfaces;
using F237.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace F237.API.Controllers
{
    /// <summary>
    /// Paris en points fictifs. Toutes les routes demandent d'être connecté :
    /// le joueur est TOUJOURS celui du jeton (jamais un id envoyé dans la requête),
    /// sinon n'importe qui pourrait parier ou lire les paris d'un autre compte.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class ParisController : ControllerBase
    {
        private readonly IPariService _pariService;

        public ParisController(IPariService pariService)
        {
            _pariService = pariService;
        }

        // Id du joueur connecté, lu dans le jeton JWT
        private int? UtilisateurConnecte()
        {
            var valeur = User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? User.FindFirstValue("sub")
                ?? User.FindFirstValue("id");
            return int.TryParse(valeur, out var id) ? id : null;
        }

        // GET /api/paris/moi — mes paris, avec leur match (équipes, logos, date, score), du plus récent au plus ancien
        [HttpGet("moi")]
        public async Task<IActionResult> MesParis()
        {
            if (UtilisateurConnecte() is not int moi) return Unauthorized();
            return Ok(await _pariService.GetHistoriqueAsync(moi));
        }

        // GET /api/paris/solde — mon solde de points
        [HttpGet("solde")]
        public async Task<IActionResult> MonSolde()
        {
            if (UtilisateurConnecte() is not int moi) return Unauthorized();
            return Ok(new { solde = await _pariService.GetSoldePointsAsync(moi) });
        }

        // POST /api/paris   corps : { "matchId": 123, "pronostic": "dom", "mise": 50 }
        // pronostic : "dom" / "nul" / "ext" (ou 1 / X / 2). La cote est lue côté serveur.
        [HttpPost]
        public async Task<IActionResult> PlacerPari([FromBody] PlacerPariDto dto)
        {
            if (UtilisateurConnecte() is not int moi) return Unauthorized();
            try
            {
                var pari = await _pariService.PlacerPariAsync(moi, dto.MatchId, dto.Pronostic, dto.Mise);
                var solde = await _pariService.GetSoldePointsAsync(moi);
                return Ok(new { pari = VersDto(pari), solde });
            }
            catch (PariException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        // ── Admin ───────────────────────────────────────────────────────────

        [HttpGet("utilisateur/{utilisateurId:int}")]
        [Authorize(Roles = Roles.Admin)]
        public async Task<IActionResult> GetByUtilisateur(int utilisateurId)
        {
            var paris = await _pariService.GetParisParUtilisateurAsync(utilisateurId);
            return Ok(paris.Select(VersDto));
        }

        [HttpGet("match/{matchId:int}")]
        [Authorize(Roles = Roles.Admin)]
        public async Task<IActionResult> GetByMatch(int matchId)
        {
            var paris = await _pariService.GetParisParMatchAsync(matchId);
            return Ok(paris.Select(VersDto));
        }

        [HttpGet("groupe/{groupeId:int}")]
        [Authorize(Roles = Roles.Admin)]
        public async Task<IActionResult> GetByGroupe(int groupeId)
        {
            var paris = await _pariService.GetParisParGroupeAsync(groupeId);
            return Ok(paris.Select(VersDto));
        }

        // POST /api/paris/traiter/123 — règle à la main les paris d'un match terminé
        // (fait aussi automatiquement par SyncAutoService)
        [HttpPost("traiter/{matchId:int}")]
        [Authorize(Roles = Roles.Admin)]
        public async Task<IActionResult> TraiterParis(int matchId)
        {
            await _pariService.TraiterParisApresMatchAsync(matchId);
            return Ok("Paris traités avec succès");
        }

        // Ce qu'on renvoie d'un pari (sans les objets liés, pour éviter les boucles JSON)
        private static object VersDto(Pari p) => new
        {
            p.Id,
            p.MatchId,
            Pronostic = p.Pronostic.ToString(),
            p.Mise,
            p.Cote,
            p.CoteEstimee,
            p.GainPotentiel,
            Statut = p.Statut.ToString(),
            p.DatePari,
        };
    }

    public class PlacerPariDto
    {
        public int MatchId { get; set; }
        public string Pronostic { get; set; } = string.Empty;
        public int Mise { get; set; }
    }
}