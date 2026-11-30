namespace ProjectManagement.Api.Auth;

/// <summary>
/// Tant que le claim <c>doit_changer_mot_de_passe</c> est vrai, tout endpoint hors <c>/api/auth/</c> et
/// <c>/api/health</c> répond 403 « Changement de mot de passe obligatoire. » (§2.3).
/// </summary>
public sealed class ChangementObligatoireMiddleware(RequestDelegate suivant)
{
    public const string Message = "Changement de mot de passe obligatoire.";

    public async Task InvokeAsync(HttpContext contexte)
    {
        if (contexte.User.Identity?.IsAuthenticated == true
            && string.Equals(contexte.User.FindFirst(ClaimsPlanif.DoitChangerMotDePasse)?.Value, "true", StringComparison.OrdinalIgnoreCase)
            && !EstExempte(contexte.Request.Path))
        {
            await Results.Problem(detail: Message, statusCode: StatusCodes.Status403Forbidden, title: "Accès refusé").ExecuteAsync(contexte);
            return;
        }

        await suivant(contexte);
    }

    private static bool EstExempte(PathString chemin) =>
        chemin.StartsWithSegments("/api/auth") || chemin.StartsWithSegments("/api/health");
}
