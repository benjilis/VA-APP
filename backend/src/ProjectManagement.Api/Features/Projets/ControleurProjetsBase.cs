using Microsoft.AspNetCore.Mvc;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Features.Commun;

namespace ProjectManagement.Api.Features.Projets;

/// <summary>Base des contrôleurs du groupe P : accès à la base et contrôle du droit <c>ModifierProjet</c> sur un projet.</summary>
public abstract class ControleurProjetsBase(AppDbContext db) : ControleurPlanif
{
    protected AppDbContext Db { get; } = db;

    /// <summary>
    /// Charge le projet et vérifie <see cref="ActionDroit.ModifierProjet"/>. Retourne la réponse d'erreur
    /// (400 projet inconnu, 403 droits) ou null si la modification est permise.
    /// </summary>
    protected async Task<ActionResult?> ControlerModificationAsync(Guid projetId, CancellationToken ct)
    {
        var projet = await Db.Projets.FindAsync([projetId], ct);
        if (projet is null) return Invalide("projetId", "Le projet est introuvable.");
        return Peut(ActionDroit.ModifierProjet, projet.ChefDeProjetId) ? null : Interdit();
    }

    protected ActionResult? ControlerIdCorps(Guid idUrl, Guid idCorps) =>
        idUrl == idCorps ? null : Invalide("id", ProjetsRegles.MessageIdDifferent);

    /// <summary>Id fourni (non nul) conservé, sinon généré.</summary>
    protected static Guid IdOuNouveau(Guid id) => id == Guid.Empty ? Guid.NewGuid() : id;
}
