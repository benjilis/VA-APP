using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Jalons;

[Route("api/jalons")]
public sealed class JalonsController(AppDbContext db) : ControleurProjetsBase(db)
{
    [HttpGet]
    public async Task<ActionResult<List<JalonDto>>> Lister([FromQuery] Guid? projetId, CancellationToken ct)
    {
        var requete = Db.Jalons.AsNoTracking();
        if (projetId is { } p) requete = requete.Where(x => x.ProjetId == p);
        var jalons = await requete.OrderBy(x => x.Date).ThenBy(x => x.Nom).ToListAsync(ct);
        return jalons.Select(JalonDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<JalonDto>> Lire(Guid id, CancellationToken ct)
    {
        var jalon = await Db.Jalons.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return jalon is null ? Introuvable() : JalonDto.Depuis(jalon);
    }

    [HttpPost]
    public async Task<ActionResult<JalonDto>> Creer([FromBody] JalonDto dto, CancellationToken ct)
    {
        if (await ControlerModificationAsync(dto.ProjetId, ct) is { } refus) return refus;
        var erreurs = JalonsRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);

        var id = IdOuNouveau(dto.Id);
        if (await Db.Jalons.AnyAsync(x => x.Id == id, ct)) id = Guid.NewGuid();
        var jalon = new Jalon { Id = id };
        dto.Appliquer(jalon);
        Db.Jalons.Add(jalon);
        await Db.SaveChangesAsync(ct);
        return Created($"/api/jalons/{id}", JalonDto.Depuis(jalon));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<JalonDto>> Modifier(Guid id, [FromBody] JalonDto dto, CancellationToken ct)
    {
        var jalon = await Db.Jalons.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (jalon is null) return Introuvable();
        if (await ControlerModificationAsync(jalon.ProjetId, ct) is { } refus) return refus;
        if (dto.ProjetId != jalon.ProjetId && await ControlerModificationAsync(dto.ProjetId, ct) is { } refusCible) return refusCible;
        if (ControlerIdCorps(id, dto.Id) is { } incoherent) return incoherent;
        var erreurs = JalonsRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);

        dto.Appliquer(jalon);
        await Db.SaveChangesAsync(ct);
        return JalonDto.Depuis(jalon);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var jalon = await Db.Jalons.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (jalon is null) return Introuvable();
        if (await ControlerModificationAsync(jalon.ProjetId, ct) is { } refus) return refus;

        Db.Jalons.Remove(jalon);
        await Db.SaveChangesAsync(ct);
        return NoContent();
    }
}
