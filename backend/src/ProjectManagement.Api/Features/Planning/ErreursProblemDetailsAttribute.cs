using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ProjectManagement.Api.Features.Planning;

/// <summary>
/// Rétablit <c>application/problem+json</c> sur les erreurs ProblemDetails : le <c>[Produces("application/json")]</c>
/// de la base de contrôleur impose sinon <c>application/json</c> (contrat §2.2 : erreurs en ProblemDetails).
/// À retirer si la base de contrôleur est corrigée.
/// </summary>
[AttributeUsage(AttributeTargets.Class)]
public sealed class ErreursProblemDetailsAttribute : Attribute, IResultFilter, IOrderedFilter
{
    public int Order => 1000;

    public void OnResultExecuting(ResultExecutingContext context)
    {
        if (context.Result is ObjectResult { Value: ProblemDetails } resultat)
        {
            resultat.ContentTypes.Clear();
            resultat.ContentTypes.Add("application/problem+json");
        }
    }

    public void OnResultExecuted(ResultExecutedContext context)
    {
    }
}
