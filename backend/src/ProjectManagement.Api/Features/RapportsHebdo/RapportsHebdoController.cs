using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.RapportsHebdo;

[Route("api/rapports-hebdo")]
public sealed class RapportsHebdoController(AppDbContext db) : ControleurProjetsBase(db)
{
    [HttpGet]
    public async Task<ActionResult<List<RapportHebdoDto>>> Lister([FromQuery] Guid? projetId, [FromQuery] DateOnly? semaine, CancellationToken ct)
    {
        var requete = Db.RapportsHebdo.AsNoTracking();
        if (projetId is { } p) requete = requete.Where(x => x.ProjetId == p);
        if (semaine is { } s) requete = requete.Where(x => x.Semaine == s);
        var rapports = await requete.OrderBy(x => x.Semaine).ToListAsync(ct);
        return rapports.Select(RapportHebdoDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<RapportHebdoDto>> Lire(Guid id, CancellationToken ct)
    {
        var rapport = await Db.RapportsHebdo.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return rapport is null ? Introuvable() : RapportHebdoDto.Depuis(rapport);
    }

    /// <summary>Crée le rapport (201) ou met à jour celui du couple (projet, semaine) s'il existe (200).</summary>
    [HttpPost]
    public async Task<ActionResult<RapportHebdoDto>> Creer([FromBody] RapportHebdoDto dto, CancellationToken ct)
    {
        if (await ControlerModificationAsync(dto.ProjetId, ct) is { } refus) return refus;
        var erreurs = RapportsHebdoRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);

        var existant = await Db.RapportsHebdo.FirstOrDefaultAsync(x => x.ProjetId == dto.ProjetId && x.Semaine == dto.Semaine, ct);
        if (existant is not null)
        {
            dto.Appliquer(existant);
            await Db.SaveChangesAsync(ct);
            return RapportHebdoDto.Depuis(existant);
        }

        var id = IdOuNouveau(dto.Id);
        if (await Db.RapportsHebdo.AnyAsync(x => x.Id == id, ct)) id = Guid.NewGuid();
        var rapport = new RapportHebdo { Id = id };
        dto.Appliquer(rapport);
        Db.RapportsHebdo.Add(rapport);
        await Db.SaveChangesAsync(ct);
        return Created($"/api/rapports-hebdo/{id}", RapportHebdoDto.Depuis(rapport));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<RapportHebdoDto>> Modifier(Guid id, [FromBody] RapportHebdoDto dto, CancellationToken ct)
    {
        var rapport = await Db.RapportsHebdo.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (rapport is null) return Introuvable();
        if (await ControlerModificationAsync(rapport.ProjetId, ct) is { } refus) return refus;
        if (dto.ProjetId != rapport.ProjetId && await ControlerModificationAsync(dto.ProjetId, ct) is { } refusCible) return refusCible;
        if (ControlerIdCorps(id, dto.Id) is { } incoherent) return incoherent;
        var erreurs = RapportsHebdoRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);
        if (await Db.RapportsHebdo.AnyAsync(x => x.Id != id && x.ProjetId == dto.ProjetId && x.Semaine == dto.Semaine, ct))
            return Conflit(RapportsHebdoRegles.MessageDoublon);

        dto.Appliquer(rapport);
        await Db.SaveChangesAsync(ct);
        return RapportHebdoDto.Depuis(rapport);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var rapport = await Db.RapportsHebdo.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (rapport is null) return Introuvable();
        if (await ControlerModificationAsync(rapport.ProjetId, ct) is { } refus) return refus;

        Db.RapportsHebdo.Remove(rapport);
        await Db.SaveChangesAsync(ct);
        return NoContent();
    }
}
