using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Phases;

[Route("api/phases")]
public sealed class PhasesController(AppDbContext db) : ControleurProjetsBase(db)
{
    [HttpGet]
    public async Task<ActionResult<List<PhaseDto>>> Lister([FromQuery] Guid? projetId, CancellationToken ct)
    {
        var requete = Db.Phases.AsNoTracking();
        if (projetId is { } p) requete = requete.Where(x => x.ProjetId == p);
        var phases = await requete.OrderBy(x => x.DateDebut).ThenBy(x => x.Nom).ToListAsync(ct);
        return phases.Select(PhaseDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PhaseDto>> Lire(Guid id, CancellationToken ct)
    {
        var phase = await Db.Phases.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return phase is null ? Introuvable() : PhaseDto.Depuis(phase);
    }

    [HttpPost]
    public async Task<ActionResult<PhaseDto>> Creer([FromBody] PhaseDto dto, CancellationToken ct)
    {
        if (await ControlerModificationAsync(dto.ProjetId, ct) is { } refus) return refus;
        var erreurs = PhasesRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);

        var id = IdOuNouveau(dto.Id);
        if (await Db.Phases.AnyAsync(x => x.Id == id, ct)) id = Guid.NewGuid();
        var phase = new Phase { Id = id };
        dto.Appliquer(phase);
        Db.Phases.Add(phase);
        await Db.SaveChangesAsync(ct);
        return Created($"/api/phases/{id}", PhaseDto.Depuis(phase));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<PhaseDto>> Modifier(Guid id, [FromBody] PhaseDto dto, CancellationToken ct)
    {
        var phase = await Db.Phases.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (phase is null) return Introuvable();
        if (await ControlerModificationAsync(phase.ProjetId, ct) is { } refus) return refus;
        if (dto.ProjetId != phase.ProjetId && await ControlerModificationAsync(dto.ProjetId, ct) is { } refusCible) return refusCible;
        if (ControlerIdCorps(id, dto.Id) is { } incoherent) return incoherent;
        var erreurs = PhasesRegles.Valider(dto);
        if (erreurs.Count > 0) return Invalide(erreurs);

        dto.Appliquer(phase);
        await Db.SaveChangesAsync(ct);
        return PhaseDto.Depuis(phase);
    }

    /// <summary>Supprime la phase après avoir détaché ses affectations et ses tâches (même transaction, F13-C4).</summary>
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var phase = await Db.Phases.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (phase is null) return Introuvable();
        if (await ControlerModificationAsync(phase.ProjetId, ct) is { } refus) return refus;

        foreach (var a in await Db.Affectations.Where(x => x.PhaseId == id).ToListAsync(ct)) a.PhaseId = null;
        foreach (var t in await Db.Taches.Where(x => x.PhaseId == id).ToListAsync(ct)) t.PhaseId = null;
        Db.Phases.Remove(phase);
        await Db.SaveChangesAsync(ct);
        return NoContent();
    }
}
