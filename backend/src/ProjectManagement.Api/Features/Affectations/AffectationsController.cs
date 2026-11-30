using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Commun;
using ProjectManagement.Api.Features.Planning;

namespace ProjectManagement.Api.Features.Affectations;

[Route("api/affectations")]
public sealed class AffectationsController(AppDbContext db) : ControleurPlanif
{
    [HttpGet]
    public async Task<ActionResult<List<AffectationDto>>> Lister(
        [FromQuery] DateOnly? debut, [FromQuery] DateOnly? fin, [FromQuery] Guid? personneId, [FromQuery] Guid? projetId, CancellationToken ct)
    {
        var requete = db.Affectations.AsNoTracking().AsQueryable();
        if (personneId is not null) requete = requete.Where(a => a.PersonneId == personneId);
        if (projetId is not null) requete = requete.Where(a => a.ProjetId == projetId);
        if (debut is not null) requete = requete.Where(a => a.DateFin >= debut);
        if (fin is not null) requete = requete.Where(a => a.DateDebut <= fin);
        var liste = await requete.OrderBy(a => a.DateDebut).ThenBy(a => a.Id).ToListAsync(ct);
        return liste.Select(AffectationDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<AffectationDto>> Lire(Guid id, CancellationToken ct)
    {
        var a = await db.Affectations.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return a is null ? Introuvable() : AffectationDto.Depuis(a);
    }

    [HttpPost]
    public async Task<ActionResult<AffectationDto>> Creer(AffectationDto dto, CancellationToken ct)
    {
        if (!Peut(ActionDroit.CreerAffectation)) return Interdit();
        var projet = await db.Projets.AsNoTracking().FirstOrDefaultAsync(p => p.Id == dto.ProjetId, ct);
        if (projet is null) return Invalide("projetId", "Le projet est introuvable.");
        if (!Peut(ActionDroit.ModifierProjet, projet.ChefDeProjetId)) return Interdit();
        var invalide = await ValiderAsync(dto, projet, ct);
        if (invalide is not null) return invalide;

        var id = dto.Id == Guid.Empty || await db.Affectations.AnyAsync(x => x.Id == dto.Id, ct) ? Guid.NewGuid() : dto.Id;
        var a = new Affectation { Id = id };
        dto.Appliquer(a);
        db.Affectations.Add(a);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(Lire), new { id = a.Id }, AffectationDto.Depuis(a));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<AffectationDto>> Modifier(Guid id, AffectationDto dto, CancellationToken ct)
    {
        var a = await db.Affectations.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (a is null) return Introuvable();
        if (!await PeutModifierProjetAsync(a.ProjetId, ct)) return Interdit();
        if (dto.Id != id) return Invalide("id", PlanningRegles.MessageIdDifferent);
        var projet = await db.Projets.AsNoTracking().FirstOrDefaultAsync(p => p.Id == dto.ProjetId, ct);
        if (projet is null) return Invalide("projetId", "Le projet est introuvable.");
        if (projet.Id != a.ProjetId && !Peut(ActionDroit.ModifierProjet, projet.ChefDeProjetId)) return Interdit();
        var invalide = await ValiderAsync(dto, projet, ct);
        if (invalide is not null) return invalide;

        dto.Appliquer(a);
        await db.SaveChangesAsync(ct);
        return AffectationDto.Depuis(a);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var a = await db.Affectations.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (a is null) return Introuvable();
        if (!await PeutModifierProjetAsync(a.ProjetId, ct)) return Interdit();
        db.Affectations.Remove(a);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task<bool> PeutModifierProjetAsync(Guid projetId, CancellationToken ct)
    {
        var chef = await db.Projets.AsNoTracking().Where(p => p.Id == projetId).Select(p => p.ChefDeProjetId).FirstOrDefaultAsync(ct);
        return Peut(ActionDroit.ModifierProjet, chef);
    }

    private async Task<ActionResult?> ValiderAsync(AffectationDto dto, Projet projet, CancellationToken ct)
    {
        var erreurs = AffectationsRegles.Valider(dto);
        if (projet.Statut == StatutProjet.Archive) erreurs["projetId"] = AffectationsRegles.MessageProjetArchive;
        if (!await db.Personnes.AnyAsync(p => p.Id == dto.PersonneId, ct)) erreurs["personneId"] = "La personne est introuvable.";
        if (dto.PhaseId is not null && !await db.Phases.AnyAsync(p => p.Id == dto.PhaseId && p.ProjetId == dto.ProjetId, ct))
            erreurs["phaseId"] = "La phase est introuvable pour ce projet.";
        if (dto.TacheId is not null && !await db.Taches.AnyAsync(t => t.Id == dto.TacheId && t.ProjetId == dto.ProjetId, ct))
            erreurs["tacheId"] = "La tâche est introuvable pour ce projet.";
        return erreurs.Count > 0 ? Invalide(erreurs) : null;
    }
}
