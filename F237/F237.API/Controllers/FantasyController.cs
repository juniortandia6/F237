// F237.API/Controllers/FantasyController.cs
// Classement des joueurs Fantasy (points fictifs), du plus de points au moins de points.
// Vie privée : on n'affiche que le prénom et l'initiale du nom (« Cyr J. »), jamais l'email.

using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using F237.DAL.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace F237.API.Controllers
{
    [ApiController]
    [Route("api/fantasy")]
    [Authorize]
    public class FantasyController : ControllerBase
    {
        private readonly F237DbContext _context;

        public FantasyController(F237DbContext context)
        {
            _context = context;
        }

        // GET /api/fantasy/classement?top=5
        // Réponse : { joueurs: [{ rang, id, nom, initiales, points, estMoi }], moi: { rang, points, dansLeTop }, total }
        // Rang « sportif » : à égalité de points, même rang (1, 2, 2, 4...).
        [HttpGet("classement")]
        public async Task<IActionResult> Classement([FromQuery] int top = 5)
        {
            top = Math.Clamp(top, 1, 50);
            var moiId = UtilisateurConnecte();

            var tete = await _context.Utilisateurs.AsNoTracking()
                .Where(u => u.EstActif)
                .OrderByDescending(u => u.SoldePoints)
                .ThenBy(u => u.DateInscription)          // à égalité : le plus ancien inscrit d'abord
                .Take(top)
                .Select(u => new { u.Id, u.Prenom, u.Nom, u.SoldePoints })
                .ToListAsync();

            var joueurs = new List<object>();
            int rangPrecedent = 0;
            int? pointsPrecedents = null;
            for (int i = 0; i < tete.Count; i++)
            {
                var u = tete[i];
                var rang = pointsPrecedents == u.SoldePoints ? rangPrecedent : i + 1;
                rangPrecedent = rang;
                pointsPrecedents = u.SoldePoints;
                joueurs.Add(new
                {
                    rang,
                    u.Id,
                    nom = NomAffiche(u.Prenom, u.Nom),
                    initiales = Initiales(u.Prenom, u.Nom),
                    points = u.SoldePoints,
                    estMoi = u.Id == moiId,
                });
            }

            object? moi = null;
            if (moiId != null)
            {
                var mesPoints = await _context.Utilisateurs.AsNoTracking()
                    .Where(u => u.Id == moiId)
                    .Select(u => (int?)u.SoldePoints)
                    .FirstOrDefaultAsync();
                if (mesPoints != null)
                {
                    var monRang = await _context.Utilisateurs
                        .CountAsync(u => u.EstActif && u.SoldePoints > mesPoints) + 1;
                    moi = new { rang = monRang, points = mesPoints, dansLeTop = tete.Any(u => u.Id == moiId) };
                }
            }

            var total = await _context.Utilisateurs.CountAsync(u => u.EstActif);
            return Ok(new { joueurs, moi, total });
        }

        // « Cyr J. » ; sans nom de famille : juste le prénom
        private static string NomAffiche(string prenom, string nom)
        {
            var p = string.IsNullOrWhiteSpace(prenom) ? "Joueur" : prenom.Trim().Split(' ')[0];
            return string.IsNullOrWhiteSpace(nom) ? p : $"{p} {char.ToUpperInvariant(nom.Trim()[0])}.";
        }

        private static string Initiales(string prenom, string nom)
        {
            var a = string.IsNullOrWhiteSpace(prenom) ? "J" : prenom.Trim()[..1];
            var b = string.IsNullOrWhiteSpace(nom) ? "" : nom.Trim()[..1];
            return (a + b).ToUpperInvariant();
        }

        private int? UtilisateurConnecte()
        {
            var valeur = User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
            return int.TryParse(valeur, out var id) ? id : null;
        }
    }
}