using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Taches;

[Route("api/taches")]
public sealed class TachesController(AppDbContext db) : ControleurProjetsBase(db)
{
    [HttpGet]
    public async Task<ActionResult<List<TacheDto>>> Lister([FromQuery] Guid? projetId, CancellationToken ct)
    {
        var requete = Db.Taches.AsNoTracking();
        if (projetId is { } p) requete = requete.Where(x => x.ProjetId == p);
        var taches = await requete.OrderBy(x => x.DateDebut).ThenBy(x => x.Nom).ToListAsync(ct);
        return taches.Select(TacheDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<TacheDto>> Lire(Guid id, CancellationToken ct)
    {
        var tache = await Db.Taches.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return tache is null ? Introuvable() : TacheDto.Depuis(tache);
    }

    [HttpPost]
    public async Task<ActionResult<TacheDto>> Creer([FromBody] TacheDto dto, CancellationToken ct)
    {
        if (await ControlerModificationAsync(dto.ProjetId, ct) is { } refus) return refus;

        var id = IdOuNouveau(dto.Id);
        if (await Db.Taches.AnyAsync(x => x.Id == id, ct)) id = Guid.NewGuid();
        if (await ValiderAsync(dto, id, ct) is { } invalide) return invalide;

        var tache = new Tache { Id = id };
        dto.Appliquer(tache);
        SynchroniserDependances(tache, dto.PredecesseurIds);
        Db.Taches.Add(tache);
        await Db.SaveChangesAsync(ct);
        return Created($"/api/taches/{id}", TacheDto.Depuis(tache));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<TacheDto>> Modifier(Guid id, [FromBody] TacheDto dto, CancellationToken ct)
    {
        var tache = await Db.Taches.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (tache is null) return Introuvable();
        if (await ControlerModificationAsync(tache.ProjetId, ct) is { } refus) return refus;
        if (dto.ProjetId != tache.ProjetId && await ControlerModificationAsync(dto.ProjetId, ct) is { } refusCible) return refusCible;
        if (ControlerIdCorps(id, dto.Id) is { } incoherent) return incoherent;
        if (await ValiderAsync(dto, id, ct) is { } invalide) return invalide;

        dto.Appliquer(tache);
        SynchroniserDependances(tache, dto.PredecesseurIds);
        await Db.SaveChangesAsync(ct);
        return TacheDto.Depuis(tache);
    }

    /// <summary>Supprime la tâche et la retire des prédécesseurs de ses successeurs.</summary>
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var tache = await Db.Taches.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (tache is null) return Introuvable();
        if (await ControlerModificationAsync(tache.ProjetId, ct) is { } refus) return refus;
        if (await Db.Affectations.AnyAsync(a => a.TacheId == id, ct)) return Conflit(ProjetsRegles.MessageUtilise);

        Db.Set<TacheDependance>().RemoveRange(await Db.Set<TacheDependance>().Where(d => d.PredecesseurId == id).ToListAsync(ct));
        Db.Set<TacheDependance>().RemoveRange(tache.Dependances);
        Db.Taches.Remove(tache);
        await Db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Remplace les dépendances de la tâche par celles du corps, sans toucher aux lignes inchangées.</summary>
    private void SynchroniserDependances(Tache tache, IEnumerable<Guid> voulus)
    {
        var cibles = voulus.Distinct().ToHashSet();
        var aRetirer = tache.Dependances.Where(d => !cibles.Contains(d.PredecesseurId)).ToList();
        Db.Set<TacheDependance>().RemoveRange(aRetirer);
        foreach (var d in aRetirer) tache.Dependances.Remove(d);
        foreach (var pred in cibles.Where(p => tache.Dependances.All(d => d.PredecesseurId != p)))
            tache.Dependances.Add(new TacheDependance { TacheId = tache.Id, PredecesseurId = pred });
    }

    /// <summary>400 (champs, phase, personne, prédécesseurs) puis 409 (boucle). Null si tout est valide.</summary>
    private async Task<ActionResult?> ValiderAsync(TacheDto dto, Guid tacheId, CancellationToken ct)
    {
        var erreurs = TachesRegles.Valider(dto);
        if (dto.PhaseId is { } phaseId && !await Db.Phases.AnyAsync(p => p.Id == phaseId && p.ProjetId == dto.ProjetId, ct))
            erreurs["phaseId"] = "La phase est introuvable dans ce projet.";
        if (dto.PersonneId is { } personneId && !await Db.Personnes.AnyAsync(p => p.Id == personneId, ct))
            erreurs["personneId"] = "La personne est introuvable.";

        var predecesseurs = dto.PredecesseurIds.Distinct().ToList();
        var autres = predecesseurs.Where(p => p != tacheId).ToList();
        var trouves = await Db.Taches.CountAsync(t => autres.Contains(t.Id) && t.ProjetId == dto.ProjetId, ct);
        if (trouves != autres.Count) erreurs["predecesseurIds"] = "Les prédécesseurs doivent être des tâches du même projet.";
        if (erreurs.Count > 0) return Invalide(erreurs);

        if (predecesseurs.Count == 0) return null;
        var graphe = (await Db.Taches.AsNoTracking().Where(t => t.ProjetId == dto.ProjetId).ToListAsync(ct))
            .ToDictionary(t => t.Id, t => (IReadOnlyCollection<Guid>)t.PredecesseurIds);
        return TachesRegles.CreeBoucle(tacheId, predecesseurs, graphe) ? Conflit(TachesRegles.MessageBoucle) : null;
    }
}
