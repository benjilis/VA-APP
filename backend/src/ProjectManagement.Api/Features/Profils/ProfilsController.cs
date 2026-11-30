using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Profils;

[Route("api/profils")]
public sealed class ProfilsController(AppDbContext db) : ControleurReferentiel(db)
{
    [HttpGet]
    public async Task<ActionResult<List<ProfilDto>>> Lister(CancellationToken ct) =>
        (await Db.Profils.AsNoTracking().OrderBy(p => p.Nom).ToListAsync(ct)).Select(ProfilDto.Depuis).ToList();

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ProfilDto>> Obtenir(Guid id, CancellationToken ct)
    {
        var p = await Db.Profils.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return p is null ? Introuvable() : ProfilDto.Depuis(p);
    }

    [HttpPost]
    public async Task<ActionResult<ProfilDto>> Creer(ProfilEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var erreurs = ProfilsRegles.Valider(entree);
        var competences = ProfilsRegles.CompetencesDistinctes(entree.CompetenceIds);
        if (!await CompetencesExistentAsync(competences, ct)) erreurs["competenceIds"] = ProfilsRegles.MessageCompetencesInconnues;
        if (erreurs.Count > 0) return Invalide(erreurs);
        var nom = entree.Nom!.Trim();
        if (ReferentielsAide.EstDoublon(await Db.Profils.Select(p => p.Nom).ToListAsync(ct), nom)) return Conflit(ProfilsRegles.MessageDoublon);

        var profil = new Profil { Id = entree.Id ?? Guid.NewGuid(), Nom = nom, CompetenceIds = competences };
        Db.Profils.Add(profil);
        if (await EnregistrerAsync(ProfilsRegles.MessageDoublon, ct) is { } conflit) return conflit;
        return Created($"/api/profils/{profil.Id}", ProfilDto.Depuis(profil));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ProfilDto>> Modifier(Guid id, ProfilEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        if (IdIncoherent(entree.Id, id) is { } incoherent) return incoherent;
        var profil = await Db.Profils.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (profil is null) return Introuvable();
        var erreurs = ProfilsRegles.Valider(entree);
        var competences = ProfilsRegles.CompetencesDistinctes(entree.CompetenceIds);
        if (!await CompetencesExistentAsync(competences, ct)) erreurs["competenceIds"] = ProfilsRegles.MessageCompetencesInconnues;
        if (erreurs.Count > 0) return Invalide(erreurs);
        var nom = entree.Nom!.Trim();
        if (ReferentielsAide.EstDoublon(await Db.Profils.Where(p => p.Id != id).Select(p => p.Nom).ToListAsync(ct), nom)) return Conflit(ProfilsRegles.MessageDoublon);

        profil.Nom = nom;
        RemplacerCompetences(profil, competences);
        if (await EnregistrerAsync(ProfilsRegles.MessageDoublon, ct) is { } conflit) return conflit;
        return ProfilDto.Depuis(profil);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var profil = await Db.Profils.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (profil is null) return Introuvable();
        var personnes = await Db.Personnes.CountAsync(p => p.ProfilId == id, ct);
        if (personnes > 0) return Conflit(ProfilsRegles.MessageUtilise(personnes));

        Db.RemoveRange(profil.Liaisons);
        Db.Profils.Remove(profil);
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return NoContent();
    }

    private async Task<bool> CompetencesExistentAsync(List<Guid> ids, CancellationToken ct) =>
        ids.Count == 0 || await Db.Competences.CountAsync(c => ids.Contains(c.Id), ct) == ids.Count;

    /// <summary>Applique la différence (retraits puis ajouts) pour ne pas recréer des liaisons existantes.</summary>
    private void RemplacerCompetences(Profil profil, List<Guid> ids)
    {
        var presentes = profil.Liaisons.Select(l => l.CompetenceId).ToHashSet();
        Db.RemoveRange(profil.Liaisons.Where(l => !ids.Contains(l.CompetenceId)).ToList());
        foreach (var competenceId in ids.Where(i => !presentes.Contains(i)))
        {
            Db.Set<ProfilCompetence>().Add(new ProfilCompetence { ProfilId = profil.Id, CompetenceId = competenceId });
        }
    }
}
