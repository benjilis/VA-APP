using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Features.Commun;

namespace ProjectManagement.Api.Features.Referentiels;

/// <summary>Base des contrôleurs de référentiels : droit d'écriture, cohérence des identifiants, enregistrement avec traduction des conflits.</summary>
public abstract class ControleurReferentiel(AppDbContext db) : ControleurPlanif
{
    protected AppDbContext Db { get; } = db;

    /// <summary>403 si l'utilisateur ne peut pas écrire dans les référentiels ; sinon null. À appeler avant toute recherche.</summary>
    protected ObjectResult? EcritureRefusee(ActionDroit action = ActionDroit.GererReferentiels) => Peut(action) ? null : Interdit();

    /// <summary>400 si l'identifiant du corps est renseigné et diffère de celui de l'URL.</summary>
    protected ActionResult? IdIncoherent(Guid? idCorps, Guid idUrl) =>
        idCorps is not null && idCorps != idUrl
            ? Invalide("id", "L'identifiant du corps doit correspondre à celui de l'URL.")
            : null;

    /// <summary>Enregistre ; renvoie un 409 (unicité ou élément utilisé) en cas de conflit, sinon null.</summary>
    protected async Task<ObjectResult?> EnregistrerAsync(string messageUnicite, CancellationToken ct)
    {
        try
        {
            await Db.SaveChangesAsync(ct);
            return null;
        }
        catch (DbUpdateException ex) when (ReferentielsAide.EstViolationUnicite(ex))
        {
            return Conflit(messageUnicite);
        }
        catch (DbUpdateException ex) when (ReferentielsAide.EstViolationCleEtrangere(ex))
        {
            return Conflit(ReferentielsAide.MessageUtilise);
        }
    }
}
