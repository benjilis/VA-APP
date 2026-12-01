using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Comptes;
using ProjectManagement.Api.Features.Commun;

namespace ProjectManagement.Api.Features.Auth;

/// <summary>Connexion, déconnexion, session courante et changement de mot de passe (contrat B1 §2.3).</summary>
[Route("api/auth")]
public sealed class AuthController(AppDbContext db, HachageMotDePasse hachage, LimiteurConnexion limiteur, TimeProvider horloge,
    ILogger<AuthController> journal) : ControleurPlanif
{
    public const string PolitiqueLimiteConnexion = "connexion";
    public const int LongueurMaximaleIdentifiant = 100;
    public const int LongueurMaximaleMotDePasseConnexion = 256;

    private const string MessageEchec = "Identifiant ou mot de passe incorrect.";
    private const string MessageTropDeTentatives = "Trop de tentatives. Réessayez dans quelques minutes.";
    private const string MessageActuelFaux = "Mot de passe actuel incorrect.";

    [HttpPost("connexion")]
    [AllowAnonymous]
    [RequestSizeLimit(4096)]
    [EnableRateLimiting(PolitiqueLimiteConnexion)]
    public async Task<ActionResult<SessionDto>> Connexion([FromBody] ConnexionRequete requete, CancellationToken annulation)
    {
        var identifiant = (requete.Identifiant ?? "").Trim();
        var motDePasse = requete.MotDePasse ?? "";
        var ip = JournalSecurite.Ip(HttpContext);

        // Refus anticipé : ni hachage coûteux, ni échec compté (évite le remplissage du limiteur).
        if (identifiant.Length > LongueurMaximaleIdentifiant || motDePasse.Length > LongueurMaximaleMotDePasseConnexion)
        {
            journal.LogWarning("Échec de connexion : identifiant ou mot de passe trop long, depuis {Ip}.", ip);
            return Problem(detail: MessageEchec, statusCode: StatusCodes.Status401Unauthorized, title: "Non autorisé");
        }

        var nomJournal = JournalSecurite.Nettoyer(identifiant);

        // La tentative est réservée avant la vérification : des requêtes simultanées ne dépassent pas le plafond.
        if (!limiteur.TenterReserver(identifiant))
        {
            journal.LogWarning("Connexion refusée : identifiant « {Identifiant} » verrouillé (trop de tentatives), depuis {Ip}.", nomJournal, ip);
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
            journal.LogWarning("Échec de connexion pour l'identifiant « {Identifiant} » depuis {Ip}.", nomJournal, ip);
            return Problem(detail: MessageEchec, statusCode: StatusCodes.Status401Unauthorized, title: "Non autorisé");
        }

        limiteur.Reinitialiser(identifiant);
        await EmettreCookieAsync(compte, doitChanger: compte.DoitChangerMotDePasse);
        journal.LogInformation("Connexion réussie pour l'identifiant « {Identifiant} » depuis {Ip}.", JournalSecurite.Nettoyer(compte.Identifiant), ip);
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

        var nomJournal = JournalSecurite.Nettoyer(compte.Identifiant);
        if (!hachage.Verifier(compte, requete.Actuel ?? ""))
        {
            journal.LogWarning("Changement de mot de passe refusé (mot de passe actuel incorrect) pour « {Identifiant} » depuis {Ip}.", nomJournal, JournalSecurite.Ip(HttpContext));
            return Invalide("actuel", MessageActuelFaux);
        }

        if (ComptesRegles.ErreurMotDePasse(requete.Nouveau) is { } erreur)
        {
            return Invalide("nouveau", erreur);
        }

        if (requete.Nouveau == requete.Actuel)
        {
            return Invalide("nouveau", ComptesRegles.MessageMotDePasseIdentique);
        }

        compte.HashMotDePasse = hachage.Hacher(requete.Nouveau!);
        compte.DoitChangerMotDePasse = false;
        compte.RenouvelerStamp(); // coupe les autres sessions ; la sienne est réémise ci-dessous
        await db.SaveChangesAsync(annulation);
        await EmettreCookieAsync(compte, doitChanger: false);
        journal.LogInformation("Mot de passe changé par « {Identifiant} » depuis {Ip}.", nomJournal, JournalSecurite.Ip(HttpContext));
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
            new(ClaimsPlanif.Stamp, compte.SecurityStamp.ToString()),
        };
        if (compte.PersonneId is { } personneId) claims.Add(new Claim(ClaimsPlanif.PersonneId, personneId.ToString()));

        var identite = new ClaimsIdentity(claims, AuthentificationPlanif.SchemaCookie, ClaimTypes.Name, ClaimTypes.Role);
        return HttpContext.SignInAsync(AuthentificationPlanif.SchemaCookie, new ClaimsPrincipal(identite), ValidationSession.NouvellesProprietes(horloge.GetUtcNow()));
    }

    private static SessionDto VersSession(Compte c) => new(c.Id, c.Identifiant, c.Role, c.PersonneId, c.DoitChangerMotDePasse);
}
