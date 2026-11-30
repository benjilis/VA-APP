using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.JoursFeries;

[Route("api/jours-feries")]
public sealed class JoursFeriesController(AppDbContext db) : ControleurReferentiel(db)
{
    [HttpGet]
    public async Task<ActionResult<List<JourFerieDto>>> Lister([FromQuery] Guid? lieuId, CancellationToken ct)
    {
        var requete = Db.JoursFeries.AsNoTracking();
        if (lieuId is not null) requete = requete.Where(j => j.LieuId == lieuId);
        return (await requete.OrderBy(j => j.Date).ThenBy(j => j.Libelle).ToListAsync(ct)).Select(JourFerieDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<JourFerieDto>> Obtenir(Guid id, CancellationToken ct)
    {
        var j = await Db.JoursFeries.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return j is null ? Introuvable() : JourFerieDto.Depuis(j);
    }

    [HttpPost]
    public async Task<ActionResult<JourFerieDto>> Creer(JourFerieEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var erreurs = await ValiderAsync(entree, ct);
        if (erreurs.Count > 0) return Invalide(erreurs);
        if (await DoublonAsync(entree, null, ct)) return Conflit(JoursFeriesRegles.MessageDoublon);

        var jour = new JourFerie
        {
            Id = entree.Id ?? Guid.NewGuid(),
            LieuId = entree.LieuId!.Value,
            Date = entree.Date!.Value,
            Libelle = entree.Libelle!.Trim(),
        };
        Db.JoursFeries.Add(jour);
        if (await EnregistrerAsync(JoursFeriesRegles.MessageDoublon, ct) is { } conflit) return conflit;
        return Created($"/api/jours-feries/{jour.Id}", JourFerieDto.Depuis(jour));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<JourFerieDto>> Modifier(Guid id, JourFerieEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        if (IdIncoherent(entree.Id, id) is { } incoherent) return incoherent;
        var jour = await Db.JoursFeries.FirstOrDefaultAsync(j => j.Id == id, ct);
        if (jour is null) return Introuvable();
        var erreurs = await ValiderAsync(entree, ct);
        if (erreurs.Count > 0) return Invalide(erreurs);
        if (await DoublonAsync(entree, id, ct)) return Conflit(JoursFeriesRegles.MessageDoublon);

        jour.LieuId = entree.LieuId!.Value;
        jour.Date = entree.Date!.Value;
        jour.Libelle = entree.Libelle!.Trim();
        if (await EnregistrerAsync(JoursFeriesRegles.MessageDoublon, ct) is { } conflit) return conflit;
        return JourFerieDto.Depuis(jour);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var jour = await Db.JoursFeries.FirstOrDefaultAsync(j => j.Id == id, ct);
        if (jour is null) return Introuvable();
        Db.JoursFeries.Remove(jour);
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return NoContent();
    }

    private async Task<Dictionary<string, string>> ValiderAsync(JourFerieEntree entree, CancellationToken ct)
    {
        var erreurs = JoursFeriesRegles.Valider(entree);
        if (!erreurs.ContainsKey("lieuId") && !await Db.Lieux.AnyAsync(l => l.Id == entree.LieuId, ct)) erreurs["lieuId"] = "Le lieu est inconnu.";
        return erreurs;
    }

    private Task<bool> DoublonAsync(JourFerieEntree entree, Guid? idCourant, CancellationToken ct) =>
        Db.JoursFeries.AnyAsync(j => j.LieuId == entree.LieuId && j.Date == entree.Date && j.Id != idCourant, ct);
}
