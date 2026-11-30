using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Baselines;

[Route("api/baselines")]
public sealed class BaselinesController(AppDbContext db) : ControleurProjetsBase(db)
{
    [HttpGet]
    public async Task<ActionResult<List<BaselineDto>>> Lister([FromQuery] Guid? projetId, CancellationToken ct)
    {
        var requete = Db.Baselines.AsNoTracking();
        if (projetId is { } p) requete = requete.Where(x => x.ProjetId == p);
        var baselines = await requete.OrderBy(x => x.DateCreation).ToListAsync(ct);
        return baselines.Select(BaselineDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<BaselineDto>> Lire(Guid id, CancellationToken ct)
    {
        var baseline = await Db.Baselines.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return baseline is null ? Introuvable() : BaselineDto.Depuis(baseline);
    }

    /// <summary>Une seule baseline par projet : crée (201) ou remplace l'existante (200).</summary>
    [HttpPost]
    public async Task<ActionResult<BaselineDto>> Creer([FromBody] BaselineDto dto, CancellationToken ct)
    {
        if (await ControlerModificationAsync(dto.ProjetId, ct) is { } refus) return refus;
        var erreurs = BaselinesRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);

        var existante = await Db.Baselines.FirstOrDefaultAsync(x => x.ProjetId == dto.ProjetId, ct);
        if (existante is not null)
        {
            dto.Appliquer(existante);
            await Db.SaveChangesAsync(ct);
            return BaselineDto.Depuis(existante);
        }

        var id = IdOuNouveau(dto.Id);
        if (await Db.Baselines.AnyAsync(x => x.Id == id, ct)) id = Guid.NewGuid();
        var baseline = new Baseline { Id = id };
        dto.Appliquer(baseline);
        Db.Baselines.Add(baseline);
        await Db.SaveChangesAsync(ct);
        return Created($"/api/baselines/{id}", BaselineDto.Depuis(baseline));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<BaselineDto>> Modifier(Guid id, [FromBody] BaselineDto dto, CancellationToken ct)
    {
        var baseline = await Db.Baselines.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (baseline is null) return Introuvable();
        if (await ControlerModificationAsync(baseline.ProjetId, ct) is { } refus) return refus;
        if (dto.ProjetId != baseline.ProjetId && await ControlerModificationAsync(dto.ProjetId, ct) is { } refusCible) return refusCible;
        if (ControlerIdCorps(id, dto.Id) is { } incoherent) return incoherent;
        var erreurs = BaselinesRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);
        if (dto.ProjetId != baseline.ProjetId && await Db.Baselines.AnyAsync(x => x.ProjetId == dto.ProjetId, ct))
            return Conflit(BaselinesRegles.MessageDoublon);

        dto.Appliquer(baseline);
        await Db.SaveChangesAsync(ct);
        return BaselineDto.Depuis(baseline);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var baseline = await Db.Baselines.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (baseline is null) return Introuvable();
        if (await ControlerModificationAsync(baseline.ProjetId, ct) is { } refus) return refus;

        Db.Baselines.Remove(baseline);
        await Db.SaveChangesAsync(ct);
        return NoContent();
    }
}
