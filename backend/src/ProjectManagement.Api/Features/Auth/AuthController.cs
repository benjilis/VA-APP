using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Comptes;
using ProjectManagement.Api.Features.Commun;

namespace ProjectManagement.Api.Features.Auth;

/// <summary>Connexion, déconnexion, session courante et changement de mot de passe (contrat B1 §2.3).</summary>
[Route("api/auth")]
public sealed class AuthController(AppDbContext db, HachageMotDePasse hachage, LimiteurConnexion limiteur) : ControleurPlanif
{
    private const string MessageEchec = "Identifiant ou mot de passe incorrect.";
    private const string MessageTropDeTentatives = "Trop de tentatives. Réessayez dans quelques minutes.";
    private const string MessageActuelFaux = "Mot de passe actuel incorrect.";

    [HttpPost("connexion")]
    [AllowAnonymous]
    public async Task<ActionResult<SessionDto>> Connexion([FromBody] ConnexionRequete requete, CancellationToken annulation)
    {
        var identifiant = (requete.Identifiant ?? "").Trim();
        var motDePasse = requete.MotDePasse ?? "";

        if (limiteur.EstBloque(identifiant))
        {
            return Problem(detail: MessageTropDeTentatives, statusCode: StatusCodes.Status429TooManyRequests, title: "Trop de tentatives");
        }

        var minuscules = identifiant.ToLowerInvariant();
        var compte = await db.Comptes.FirstOrDefaultAsync(c => c.Identifiant.ToLower() == minuscules, annulation);
        var valide = false;
        if (compte is null)
        {
            hachage.VerifierFactice(motDePasse);
        }
        else
        {
            valide = hachage.Verifier(compte, motDePasse) && compte.Actif;
        }

        if (!valide || compte is null)
        {
            limiteur.EnregistrerEchec(identifiant);
            return Problem(detail: MessageEchec, statusCode: StatusCodes.Status401Unauthorized, title: "Non autorisé");
        }

        limiteur.Reinitialiser(identifiant);
        await EmettreCookieAsync(compte, doitChanger: compte.DoitChangerMotDePasse);
        return Ok(VersSession(compte));
    }

    [HttpPost("deconnexion")]
    public async Task<IActionResult> Deconnexion()
    {
        await HttpContext.SignOutAsync(AuthentificationPlanif.SchemaCookie);
        return NoContent();
    }

    [HttpGet("moi")]
    public async Task<ActionResult<SessionDto>> Moi(CancellationToken annulation)
    {
        var compte = await ChargerCompteCourantAsync(annulation);
        if (compte is null || !compte.Actif)
        {
            await HttpContext.SignOutAsync(AuthentificationPlanif.SchemaCookie);
            return Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Non autorisé");
        }

        return Ok(VersSession(compte));
    }

    [HttpPost("mot-de-passe")]
    public async Task<IActionResult> ChangerMotDePasse([FromBody] ChangementMotDePasseRequete requete, CancellationToken annulation)
    {
        var compte = await ChargerCompteCourantAsync(annulation);
        if (compte is null || !compte.Actif)
        {
            return Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Non autorisé");
        }

        if (!hachage.Verifier(compte, requete.Actuel ?? ""))
        {
            return Invalide("actuel", MessageActuelFaux);
        }

        if (!ComptesRegles.MotDePasseAssezLong(requete.Nouveau))
        {
            return Invalide("nouveau", ComptesRegles.MessageMotDePasseCourt);
        }

        compte.HashMotDePasse = hachage.Hacher(requete.Nouveau!);
        compte.DoitChangerMotDePasse = false;
        await db.SaveChangesAsync(annulation);
        await EmettreCookieAsync(compte, doitChanger: false);
        return NoContent();
    }

    private async Task<Compte?> ChargerCompteCourantAsync(CancellationToken annulation)
    {
        var courant = UtilisateurCourant.Depuis(User);
        return courant is null ? null : await db.Comptes.FirstOrDefaultAsync(c => c.Id == courant.CompteId, annulation);
    }

    private Task EmettreCookieAsync(Compte compte, bool doitChanger)
    {
        var claims = new List<Claim>
        {
            new(ClaimsPlanif.CompteId, compte.Id.ToString()),
            new(ClaimTypes.Name, compte.Identifiant),
            new(ClaimTypes.Role, Roles.VersTexte(Roles.DepuisTexte(compte.Role))),
            new(ClaimsPlanif.DoitChangerMotDePasse, doitChanger ? "true" : "false"),
        };
        if (compte.PersonneId is { } personneId) claims.Add(new Claim(ClaimsPlanif.PersonneId, personneId.ToString()));

        var identite = new ClaimsIdentity(claims, AuthentificationPlanif.SchemaCookie, ClaimTypes.Name, ClaimTypes.Role);
        return HttpContext.SignInAsync(AuthentificationPlanif.SchemaCookie, new ClaimsPrincipal(identite));
    }

    private static SessionDto VersSession(Compte c) => new(c.Id, c.Identifiant, c.Role, c.PersonneId, c.DoitChangerMotDePasse);
}
