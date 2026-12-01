using System.Globalization;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;

namespace ProjectManagement.Api.Auth;

/// <summary>
/// Validation du cookie de session à chaque requête : durée absolue de 12 h, puis compte existant, actif et
/// <c>SecurityStamp</c> identique à celui du cookie (changé à chaque modification de rôle, d'activité, de fiche liée ou de mot de passe).
/// Pas de cache : une lecture par clé primaire, pour que l'invalidation soit immédiate.
/// </summary>
public static class ValidationSession
{
    public static readonly TimeSpan DureeGlissante = TimeSpan.FromHours(8);
    public static readonly TimeSpan DureeAbsolue = TimeSpan.FromHours(12);
    public const string CleDebutSession = "debut_session";

    /// <summary>Propriétés du cookie à l'ouverture de session : l'instant de départ survit aux renouvellements glissants.</summary>
    public static AuthenticationProperties NouvellesProprietes(DateTimeOffset maintenant) =>
        new() { Items = { [CleDebutSession] = maintenant.ToString("O", CultureInfo.InvariantCulture) } };

    public static bool SessionTropAncienne(DateTimeOffset? debut, DateTimeOffset maintenant) =>
        debut is null || maintenant - debut.Value > DureeAbsolue;

    public static async Task ValiderAsync(CookieValidatePrincipalContext contexte)
    {
        var services = contexte.HttpContext.RequestServices;
        var maintenant = services.GetRequiredService<TimeProvider>().GetUtcNow();

        DateTimeOffset? debut = contexte.Properties.Items.TryGetValue(CleDebutSession, out var texte)
            && DateTimeOffset.TryParse(texte, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var lu)
            ? lu
            : contexte.Properties.IssuedUtc;

        var utilisateur = contexte.Principal is null ? null : UtilisateurCourant.Depuis(contexte.Principal);
        var stampCookie = Guid.TryParse(contexte.Principal?.FindFirst(ClaimsPlanif.Stamp)?.Value, out var s) ? s : (Guid?)null;
        var valide = utilisateur is not null && stampCookie is not null && !SessionTropAncienne(debut, maintenant);
        if (valide)
        {
            var db = services.GetRequiredService<AppDbContext>();
            var compte = await db.Comptes.AsNoTracking()
                .Where(c => c.Id == utilisateur!.CompteId)
                .Select(c => new { c.Actif, c.SecurityStamp })
                .FirstOrDefaultAsync(contexte.HttpContext.RequestAborted);
            valide = compte is { Actif: true } && compte.SecurityStamp == stampCookie;
        }

        if (valide) return;
        contexte.RejectPrincipal();
        await contexte.HttpContext.SignOutAsync(AuthentificationPlanif.SchemaCookie);
    }
}
