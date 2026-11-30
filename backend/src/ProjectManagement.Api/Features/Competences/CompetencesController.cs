using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Competences;

[Route("api/competences")]
public sealed class CompetencesController(AppDbContext db) : ControleurReferentiel(db)
{
    [HttpGet]
    public async Task<ActionResult<List<CompetenceDto>>> Lister(CancellationToken ct) =>
        (await Db.Competences.AsNoTracking().OrderBy(c => c.Nom).ToListAsync(ct)).Select(CompetenceDto.Depuis).ToList();

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<CompetenceDto>> Obtenir(Guid id, CancellationToken ct)
    {
        var c = await Db.Competences.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return c is null ? Introuvable() : CompetenceDto.Depuis(c);
    }

    [HttpPost]
    public async Task<ActionResult<CompetenceDto>> Creer(CompetenceEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var erreurs = CompetencesRegles.Valider(entree);
        if (erreurs.Count > 0) return Invalide(erreurs);
        var nom = entree.Nom!.Trim();
        if (ReferentielsAide.EstDoublon(await Db.Competences.Select(c => c.Nom).ToListAsync(ct), nom)) return Conflit(CompetencesRegles.MessageDoublon);

        var competence = new Competence { Id = entree.Id ?? Guid.NewGuid(), Nom = nom };
        Db.Competences.Add(competence);
        if (await EnregistrerAsync(CompetencesRegles.MessageDoublon, ct) is { } conflit) return conflit;
        return Created($"/api/competences/{competence.Id}", CompetenceDto.Depuis(competence));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<CompetenceDto>> Modifier(Guid id, CompetenceEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        if (IdIncoherent(entree.Id, id) is { } incoherent) return incoherent;
        var competence = await Db.Competences.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (competence is null) return Introuvable();
        var erreurs = CompetencesRegles.Valider(entree);
        if (erreurs.Count > 0) return Invalide(erreurs);
        var nom = entree.Nom!.Trim();
        if (ReferentielsAide.EstDoublon(await Db.Competences.Where(c => c.Id != id).Select(c => c.Nom).ToListAsync(ct), nom)) return Conflit(CompetencesRegles.MessageDoublon);

        competence.Nom = nom;
        if (await EnregistrerAsync(CompetencesRegles.MessageDoublon, ct) is { } conflit) return conflit;
        return CompetenceDto.Depuis(competence);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var competence = await Db.Competences.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (competence is null) return Introuvable();
        Db.Competences.Remove(competence);
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return NoContent();
    }
}
