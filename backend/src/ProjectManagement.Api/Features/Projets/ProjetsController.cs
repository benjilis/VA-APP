using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Projets;

[Route("api/projets")]
public sealed class ProjetsController(AppDbContext db) : ControleurProjetsBase(db)
{
    [HttpGet]
    public async Task<ActionResult<List<ProjetDto>>> Lister([FromQuery] string? statut, CancellationToken ct)
    {
        var requete = Db.Projets.AsNoTracking();
        if (statut is not null)
        {
            if (!ProjetsRegles.TryParseTexte<StatutProjet>(statut, out var s)) return Invalide("statut", "Statut inconnu.");
            requete = requete.Where(p => p.Statut == s);
        }

        var visibles = Peut(ActionDroit.VoirMontants);
        var projets = await requete.OrderBy(p => p.Nom).ToListAsync(ct);
        return projets.Select(p => ProjetDto.Depuis(p, visibles)).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ProjetDto>> Lire(Guid id, CancellationToken ct)
    {
        var projet = await Db.Projets.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id, ct);
        return projet is null ? Introuvable() : ProjetDto.Depuis(projet, Peut(ActionDroit.VoirMontants));
    }

    [HttpPost]
    public async Task<ActionResult<ProjetDto>> Creer([FromBody] ProjetDto dto, CancellationToken ct)
    {
        if (!Peut(ActionDroit.CreerProjet)) return Interdit();

        // Qui ne peut pas modifier le projet demandé en devient le chef (sa fiche), s'il en a une.
        if (!Peut(ActionDroit.ModifierProjet, dto.ChefDeProjetId) && Utilisateur.PersonneId is { } fiche)
            dto.ChefDeProjetId = fiche;

        var refus = await ValiderAsync(dto, null, ct);
        if (refus is not null) return refus;

        var id = IdOuNouveau(dto.Id);
        if (await Db.Projets.AnyAsync(p => p.Id == id, ct)) id = Guid.NewGuid();
        var projet = new Projet { Id = id };
        dto.Appliquer(projet);
        Db.Projets.Add(projet);
        await Db.SaveChangesAsync(ct);
        return Created($"/api/projets/{id}", ProjetDto.Depuis(projet, Peut(ActionDroit.VoirMontants)));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ProjetDto>> Modifier(Guid id, [FromBody] ProjetDto dto, CancellationToken ct)
    {
        var projet = await Db.Projets.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (projet is null) return Introuvable();
        if (!Peut(ActionDroit.ModifierProjet, projet.ChefDeProjetId)) return Interdit();
        if (ControlerIdCorps(id, dto.Id) is { } incoherent) return incoherent;

        var refus = await ValiderAsync(dto, id, ct);
        if (refus is not null) return refus;

        dto.Appliquer(projet);
        await Db.SaveChangesAsync(ct);
        return ProjetDto.Depuis(projet, Peut(ActionDroit.VoirMontants));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var projet = await Db.Projets.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (projet is null) return Introuvable();
        if (!Peut(ActionDroit.ModifierProjet, projet.ChefDeProjetId)) return Interdit();

        var utilise = await Db.Phases.AnyAsync(x => x.ProjetId == id, ct)
            || await Db.Jalons.AnyAsync(x => x.ProjetId == id, ct)
            || await Db.Taches.AnyAsync(x => x.ProjetId == id, ct)
            || await Db.Baselines.AnyAsync(x => x.ProjetId == id, ct)
            || await Db.RapportsHebdo.AnyAsync(x => x.ProjetId == id, ct)
            || await Db.Affectations.AnyAsync(x => x.ProjetId == id, ct)
            || await Db.SaisiesTemps.AnyAsync(x => x.ProjetId == id, ct);
        if (utilise) return Conflit(ProjetsRegles.MessageUtilise);

        Db.Projets.Remove(projet);
        await Db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Validations (400) puis unicité du nom (409) ; <paramref name="idExistant"/> = projet modifié.</summary>
    private async Task<ActionResult?> ValiderAsync(ProjetDto dto, Guid? idExistant, CancellationToken ct)
    {
        var erreurs = ProjetsRegles.Valider(dto);
        if (dto.ChefDeProjetId is { } chef && !await Db.Personnes.AnyAsync(p => p.Id == chef, ct))
            erreurs["chefDeProjetId"] = "Le chef de projet est introuvable.";
        if (erreurs.Count > 0) return Invalide(erreurs);

        if (dto.Statut != StatutProjet.Archive)
        {
            var nom = dto.Nom.Trim().ToLower();
            var pris = await Db.Projets.AnyAsync(
                p => p.Id != idExistant && p.Statut != StatutProjet.Archive && p.Nom.ToLower() == nom, ct);
            if (pris) return Conflit(ProjetsRegles.MessageNomPris);
        }

        return null;
    }
}
