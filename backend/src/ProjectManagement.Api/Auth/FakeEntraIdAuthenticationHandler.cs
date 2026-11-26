using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace ProjectManagement.Api.Auth;

/// <summary>
/// Simule un jeton Entra ID : produit les mêmes claims qu'un access token Entra
/// (oid, tid, name, preferred_username, roles). L'utilisateur peut être choisi via
/// l'en-tête <c>X-Fake-User</c> (objectId), sinon l'utilisateur par défaut est utilisé.
/// </summary>
public sealed class FakeEntraIdAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    IOptions<FakeEntraIdOptions> fakeOptions)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "FakeEntraId";
    public const string UserHeader = "X-Fake-User";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var config = fakeOptions.Value;
        var requestedId = Request.Headers[UserHeader].FirstOrDefault();
        var userId = string.IsNullOrWhiteSpace(requestedId) ? config.DefaultUserId : requestedId;

        var user = config.Users.FirstOrDefault(u => u.ObjectId == userId);
        if (user is null)
        {
            return Task.FromResult(AuthenticateResult.Fail($"Utilisateur simulé inconnu : '{userId}'."));
        }

        var claims = new List<Claim>
        {
            new("oid", user.ObjectId),
            new("tid", config.TenantId),
            new("name", user.Name),
            new("preferred_username", user.Email),
            new(ClaimTypes.NameIdentifier, user.ObjectId),
            new(ClaimTypes.Name, user.Name),
            new(ClaimTypes.Email, user.Email),
        };
        claims.AddRange(user.Roles.Select(r => new Claim(ClaimTypes.Role, r)));

        var identity = new ClaimsIdentity(claims, SchemeName, ClaimTypes.Name, ClaimTypes.Role);
        var ticket = new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName);
        return Task.FromResult(AuthenticateResult.Success(ticket));
    }
}
