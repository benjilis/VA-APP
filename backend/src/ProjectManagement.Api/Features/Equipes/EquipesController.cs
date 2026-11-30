using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Equipes;

[Route("api/equipes")]
public sealed class EquipesController(AppDbContext db) : ControleurReferentiel(db)
{
    [HttpGet]
    public async Task<ActionResult<List<EquipeDto>>> Lister(CancellationToken ct) =>
        (await Db.Equipes.AsNoTracking().OrderBy(e => e.Nom).ToListAsync(ct)).Select(EquipeDto.Depuis).ToList();

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<EquipeDto>> Obtenir(Guid id, CancellationToken ct)
    {
        var e = await Db.Equipes.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return e is null ? Introuvable() : EquipeDto.Depuis(e);
    }

    [HttpPost]
    public async Task<ActionResult<EquipeDto>> Creer(EquipeEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var erreurs = EquipesRegles.Valider(entree);
        if (erreurs.Count > 0) return Invalide(erreurs);

        var equipe = new Equipe { Id = entree.Id ?? Guid.NewGuid(), Nom = entree.Nom!.Trim() };
        Db.Equipes.Add(equipe);
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return Created($"/api/equipes/{equipe.Id}", EquipeDto.Depuis(equipe));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<EquipeDto>> Modifier(Guid id, EquipeEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        if (IdIncoherent(entree.Id, id) is { } incoherent) return incoherent;
        var equipe = await Db.Equipes.FirstOrDefaultAsync(e => e.Id == id, ct);
        if (equipe is null) return Introuvable();
        var erreurs = EquipesRegles.Valider(entree);
        if (erreurs.Count > 0) return Invalide(erreurs);

        equipe.Nom = entree.Nom!.Trim();
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return EquipeDto.Depuis(equipe);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var equipe = await Db.Equipes.FirstOrDefaultAsync(e => e.Id == id, ct);
        if (equipe is null) return Introuvable();
        Db.Equipes.Remove(equipe);
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return NoContent();
    }
}
