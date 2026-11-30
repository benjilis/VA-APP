using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Modeles;

[Route("api/modeles")]
public sealed class ModelesController(AppDbContext db) : ControleurProjetsBase(db)
{
    [HttpGet]
    public async Task<ActionResult<List<ModeleProjetDto>>> Lister(CancellationToken ct)
    {
        var modeles = await Db.ModelesProjet.AsNoTracking().OrderBy(m => m.Nom).ToListAsync(ct);
        return modeles.Select(ModeleProjetDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ModeleProjetDto>> Lire(Guid id, CancellationToken ct)
    {
        var modele = await Db.ModelesProjet.AsNoTracking().FirstOrDefaultAsync(m => m.Id == id, ct);
        return modele is null ? Introuvable() : ModeleProjetDto.Depuis(modele);
    }

    [HttpPost]
    public async Task<ActionResult<ModeleProjetDto>> Creer([FromBody] ModeleProjetDto dto, CancellationToken ct)
    {
        if (!Peut(ActionDroit.GererModeles)) return Interdit();
        if (await ValiderAsync(dto, null, ct) is { } refus) return refus;

        var id = dto.Id == Guid.Empty ? Guid.NewGuid() : dto.Id;
        if (await Db.ModelesProjet.AnyAsync(m => m.Id == id, ct)) id = Guid.NewGuid();
        var modele = new ModeleProjet { Id = id };
        dto.Appliquer(modele);
        Db.ModelesProjet.Add(modele);
        await Db.SaveChangesAsync(ct);
        return Created($"/api/modeles/{id}", ModeleProjetDto.Depuis(modele));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ModeleProjetDto>> Modifier(Guid id, [FromBody] ModeleProjetDto dto, CancellationToken ct)
    {
        var modele = await Db.ModelesProjet.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (modele is null) return Introuvable();
        if (!Peut(ActionDroit.GererModeles)) return Interdit();
        if (dto.Id != id) return Invalide("id", ProjetsRegles.MessageIdDifferent);
        if (await ValiderAsync(dto, id, ct) is { } refus) return refus;

        dto.Appliquer(modele);
        await Db.SaveChangesAsync(ct);
        return ModeleProjetDto.Depuis(modele);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var modele = await Db.ModelesProjet.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (modele is null) return Introuvable();
        if (!Peut(ActionDroit.GererModeles)) return Interdit();

        Db.ModelesProjet.Remove(modele);
        await Db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task<ActionResult?> ValiderAsync(ModeleProjetDto dto, Guid? idExistant, CancellationToken ct)
    {
        var erreurs = ModelesRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);

        var nom = dto.Nom.Trim().ToLower();
        var pris = await Db.ModelesProjet.AnyAsync(m => m.Id != idExistant && m.Nom.ToLower() == nom, ct);
        return pris ? Conflit(ModelesRegles.MessageNomPris) : null;
    }
}
