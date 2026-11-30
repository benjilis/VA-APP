using Microsoft.AspNetCore.Mvc;
using ProjectManagement.Api.Auth;

namespace ProjectManagement.Api.Features.Commun;

/// <summary>
/// Base des contrôleurs de l'API (contrat B1 §2.2) : utilisateur courant et réponses d'erreur normalisées en ProblemDetails.
/// Les règles d'accès passent par <see cref="Droits"/> ; aucune règle n'est écrite dans un contrôleur.
/// </summary>
[ApiController]
[Produces("application/json")]
public abstract class ControleurPlanif : ControllerBase
{
    /// <summary>Utilisateur connecté (jamais null derrière RequireAuthorization).</summary>
    protected UtilisateurCourant Utilisateur => UtilisateurCourant.Depuis(User)
        ?? throw new InvalidOperationException("Utilisateur non authentifié.");

    protected bool Peut(ActionDroit action, Guid? chefDeProjetId = null) => Droits.Peut(UtilisateurCourant.Depuis(User), action, chefDeProjetId);

    /// <summary>403 ProblemDetails (message par défaut : <see cref="Droits.MessageInterdit"/>).</summary>
    protected ObjectResult Interdit(string? message = null) =>
        Problem(detail: message ?? Droits.MessageInterdit, statusCode: StatusCodes.Status403Forbidden, title: "Accès refusé");

    /// <summary>409 ProblemDetails avec le message métier exact.</summary>
    protected ObjectResult Conflit(string message) =>
        Problem(detail: message, statusCode: StatusCodes.Status409Conflict, title: "Conflit");

    /// <summary>404 ProblemDetails.</summary>
    protected ObjectResult Introuvable(string? message = null) =>
        Problem(detail: message ?? "Ressource introuvable.", statusCode: StatusCodes.Status404NotFound, title: "Introuvable");

    /// <summary>400 ProblemDetails de validation pour un champ (nom de champ en camelCase, comme le JSON).</summary>
    protected ActionResult Invalide(string champ, string message)
    {
        ModelState.AddModelError(champ, message);
        return ValidationProblem(ModelState);
    }

    /// <summary>400 ProblemDetails de validation pour plusieurs champs.</summary>
    protected ActionResult Invalide(IDictionary<string, string> erreurs)
    {
        foreach (var (champ, message) in erreurs) ModelState.AddModelError(champ, message);
        return ValidationProblem(ModelState);
    }
}
