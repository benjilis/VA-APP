using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Parametres;

[Route("api/parametres")]
public sealed class ParametresController(AppDbContext db) : ControleurReferentiel(db)
{
    /// <summary>Sans ligne en base : valeurs par défaut (rien n'est créé par la lecture).</summary>
    [HttpGet]
    public async Task<ActionResult<ParametresDto>> Obtenir(CancellationToken ct)
    {
        var parametres = await Db.Parametres.AsNoTracking().FirstOrDefaultAsync(p => p.Id == Domain.Parametres.IdUnique, ct);
        return ParametresDto.Depuis(parametres ?? new Domain.Parametres());
    }

    [HttpPut]
    public async Task<ActionResult<ParametresDto>> Modifier(ParametresEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee(ActionDroit.AccederParametres) is { } refus) return refus;
        var erreurs = ParametresRegles.Valider(entree);
        if (erreurs.Count > 0) return Invalide(erreurs);

        var parametres = await Db.Parametres.FirstOrDefaultAsync(p => p.Id == Domain.Parametres.IdUnique, ct);
        if (parametres is null)
        {
            parametres = new Domain.Parametres();
            Db.Parametres.Add(parametres);
        }

        parametres.JoursOuvres = ParametresRegles.JoursNormalises(entree.JoursOuvres!);
        parametres.HeuresParJourDefaut = entree.HeuresParJourDefaut!.Value;
        parametres.TauxUtilisationCible = entree.TauxUtilisationCible!.Value;
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return ParametresDto.Depuis(parametres);
    }
}
