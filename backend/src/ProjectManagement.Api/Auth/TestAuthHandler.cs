using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace ProjectManagement.Api.Auth;

/// <summary>
/// Identité de test, enregistrée UNIQUEMENT en environnement Testing : en-têtes
/// <c>X-Test-Role</c> (admin | chef_de_projet | membre), <c>X-Test-Personne</c> (guid, facultatif),
/// <c>X-Test-Compte</c> (guid, facultatif), <c>X-Test-Doit-Changer</c> (true, facultatif).
/// Permet aux tests d'intégration de vérifier les droits sans passer par la connexion.
/// </summary>
public sealed class TestAuthHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string EnteteRole = "X-Test-Role";
    public const string EntetePersonne = "X-Test-Personne";
    public const string EnteteCompte = "X-Test-Compte";
    public const string EnteteDoitChanger = "X-Test-Doit-Changer";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var role = Request.Headers[EnteteRole].FirstOrDefault();
        if (string.IsNullOrWhiteSpace(role)) return Task.FromResult(AuthenticateResult.NoResult());

        var compte = Request.Headers[EnteteCompte].FirstOrDefault();
        var claims = new List<Claim>
        {
            new(ClaimsPlanif.CompteId, Guid.TryParse(compte, out var c) ? c.ToString() : Guid.NewGuid().ToString()),
            new(ClaimTypes.Role, role),
            new(ClaimTypes.Name, $"test-{role}"),
        };
        if (Guid.TryParse(Request.Headers[EntetePersonne].FirstOrDefault(), out var personne))
            claims.Add(new Claim(ClaimsPlanif.PersonneId, personne.ToString()));
        if (string.Equals(Request.Headers[EnteteDoitChanger].FirstOrDefault(), "true", StringComparison.OrdinalIgnoreCase))
            claims.Add(new Claim(ClaimsPlanif.DoitChangerMotDePasse, "true"));

        var identite = new ClaimsIdentity(claims, AuthentificationPlanif.SchemaTest, ClaimTypes.Name, ClaimTypes.Role);
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identite), AuthentificationPlanif.SchemaTest)));
    }
}
