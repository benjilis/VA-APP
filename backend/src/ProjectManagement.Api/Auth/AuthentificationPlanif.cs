using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace ProjectManagement.Api.Auth;

/// <summary>
/// Socle d'authentification B1 : cookie de session (R1 : 8 h glissantes, HttpOnly, SameSite=Strict, Secure configurable),
/// autorisation « connecté » par défaut, et identité de test (en-têtes X-Test-*) uniquement en environnement Testing.
/// La connexion, les comptes et le hachage des mots de passe sont implémentés par la vague B1 (duo Auth).
/// </summary>
public static class AuthentificationPlanif
{
    public const string SchemaCookie = CookieAuthenticationDefaults.AuthenticationScheme;
    public const string SchemaTest = "Test";
    public const string SchemaAuto = "Auto";
    public const string NomCookie = "planif.session";

    public static IServiceCollection AjouterAuthentificationPlanif(this IServiceCollection services, IConfiguration configuration, IHostEnvironment environnement)
    {
        var testing = environnement.IsEnvironment("Testing");
        var cookieSecurise = configuration.GetValue("Auth:CookieSecurise", true);

        var auth = services.AddAuthentication(SchemaAuto)
            .AddPolicyScheme(SchemaAuto, SchemaAuto, o => o.ForwardDefaultSelector = ctx =>
                testing && ctx.Request.Headers.ContainsKey(TestAuthHandler.EnteteRole) ? SchemaTest : SchemaCookie)
            .AddCookie(SchemaCookie, o =>
            {
                o.Cookie.Name = NomCookie;
                o.Cookie.HttpOnly = true;
                o.Cookie.SameSite = SameSiteMode.Strict;
                o.Cookie.SecurePolicy = cookieSecurise ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
                o.ExpireTimeSpan = TimeSpan.FromHours(8);
                o.SlidingExpiration = true;
                // API : jamais de redirection vers une page de connexion, des codes HTTP.
                o.Events.OnRedirectToLogin = ctx => { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return Task.CompletedTask; };
                o.Events.OnRedirectToAccessDenied = ctx => { ctx.Response.StatusCode = StatusCodes.Status403Forbidden; return Task.CompletedTask; };
            });

        if (testing)
        {
            auth.AddScheme<AuthenticationSchemeOptions, TestAuthHandler>(SchemaTest, null);
        }

        // Les contrôleurs exigent un utilisateur connecté (MapControllers().RequireAuthorization() dans Program.cs),
        // sauf [AllowAnonymous]. Pas de politique de repli : une route inconnue doit rester un 404, pas un 401.
        services.AddAuthorization();

        services.AddHttpContextAccessor();

        // Comptes : hachage, limitation des tentatives (en mémoire), compte par défaut.
        services.TryAddSingleton(TimeProvider.System);
        services.AddSingleton<HachageMotDePasse>();
        services.AddSingleton<LimiteurConnexion>();
        services.AddScoped<ComptesParDefaut>();
        return services;
    }
}
