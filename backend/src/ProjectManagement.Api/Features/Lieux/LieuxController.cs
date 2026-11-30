using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Lieux;

[Route("api/lieux")]
public sealed class LieuxController(AppDbContext db) : ControleurReferentiel(db)
{
    [HttpGet]
    public async Task<ActionResult<List<LieuDto>>> Lister(CancellationToken ct) =>
        (await Db.Lieux.AsNoTracking().OrderBy(l => l.Nom).ToListAsync(ct)).Select(LieuDto.Depuis).ToList();

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<LieuDto>> Obtenir(Guid id, CancellationToken ct)
    {
        var l = await Db.Lieux.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return l is null ? Introuvable() : LieuDto.Depuis(l);
    }

    [HttpPost]
    public async Task<ActionResult<LieuDto>> Creer(LieuEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var erreurs = LieuxRegles.Valider(entree);
        if (erreurs.Count > 0) return Invalide(erreurs);
        var nom = entree.Nom!.Trim();
        if (ReferentielsAide.EstDoublon(await Db.Lieux.Select(l => l.Nom).ToListAsync(ct), nom)) return Conflit(LieuxRegles.MessageDoublon);

        var lieu = new Lieu { Id = entree.Id ?? Guid.NewGuid(), Nom = nom };
        Db.Lieux.Add(lieu);
        if (await EnregistrerAsync(LieuxRegles.MessageDoublon, ct) is { } conflit) return conflit;
        return Created($"/api/lieux/{lieu.Id}", LieuDto.Depuis(lieu));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<LieuDto>> Modifier(Guid id, LieuEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        if (IdIncoherent(entree.Id, id) is { } incoherent) return incoherent;
        var lieu = await Db.Lieux.FirstOrDefaultAsync(l => l.Id == id, ct);
        if (lieu is null) return Introuvable();
        var erreurs = LieuxRegles.Valider(entree);
        if (erreurs.Count > 0) return Invalide(erreurs);
        var nom = entree.Nom!.Trim();
        if (ReferentielsAide.EstDoublon(await Db.Lieux.Where(l => l.Id != id).Select(l => l.Nom).ToListAsync(ct), nom)) return Conflit(LieuxRegles.MessageDoublon);

        lieu.Nom = nom;
        if (await EnregistrerAsync(LieuxRegles.MessageDoublon, ct) is { } conflit) return conflit;
        return LieuDto.Depuis(lieu);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var lieu = await Db.Lieux.FirstOrDefaultAsync(l => l.Id == id, ct);
        if (lieu is null) return Introuvable();
        var personnes = await Db.Personnes.CountAsync(p => p.LieuId == id, ct);
        if (personnes > 0) return Conflit(LieuxRegles.MessageUtilise(personnes));

        Db.Lieux.Remove(lieu);
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return NoContent();
    }
}
