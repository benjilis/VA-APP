using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Commun;
using ProjectManagement.Api.Features.Planning;

namespace ProjectManagement.Api.Features.SaisiesTemps;

[Route("api/saisies-temps")]
public sealed class SaisiesTempsController(AppDbContext db) : ControleurPlanif
{
    [HttpGet]
    public async Task<ActionResult<List<SaisieTempsDto>>> Lister(
        [FromQuery] Guid? personneId, [FromQuery] DateOnly? debut, [FromQuery] DateOnly? fin, CancellationToken ct)
    {
        var requete = db.SaisiesTemps.AsNoTracking().AsQueryable();
        if (Peut(ActionDroit.VoirDonneesEquipe))
        {
            if (personneId is not null) requete = requete.Where(s => s.PersonneId == personneId);
        }
        else
        {
            var moi = Utilisateur.PersonneId;
            requete = requete.Where(s => s.PersonneId == moi);
        }

        if (debut is not null) requete = requete.Where(s => s.Date >= debut);
        if (fin is not null) requete = requete.Where(s => s.Date <= fin);
        var liste = await requete.OrderBy(s => s.Date).ThenBy(s => s.Id).ToListAsync(ct);
        return liste.Select(SaisieTempsDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<SaisieTempsDto>> Lire(Guid id, CancellationToken ct)
    {
        var s = await db.SaisiesTemps.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (s is null) return Introuvable();
        if (!Peut(ActionDroit.VoirDonneesEquipe) && Utilisateur.PersonneId != s.PersonneId) return Interdit();
        return SaisieTempsDto.Depuis(s);
    }

    [HttpPost]
    public async Task<ActionResult<SaisieTempsDto>> Creer(SaisieTempsDto dto, CancellationToken ct)
    {
        if (!Droits.PeutSaisirPour(Utilisateur, dto.PersonneId)) return Interdit();
        var invalide = await ValiderAsync(dto, ct);
        if (invalide is not null) return invalide;

        var doublon = await db.SaisiesTemps.FirstOrDefaultAsync(s =>
            s.PersonneId == dto.PersonneId && s.Date == dto.Date
            && (dto.AffectationId != null
                ? s.AffectationId == dto.AffectationId
                : s.AffectationId == null && s.ProjetId == dto.ProjetId), ct);
        var conflit = await TotalAsync(dto, doublon?.Id, ct);
        if (conflit is not null) return conflit;

        if (doublon is not null)
        {
            dto.Appliquer(doublon);
            await db.SaveChangesAsync(ct);
            return SaisieTempsDto.Depuis(doublon);
        }

        var id = dto.Id == Guid.Empty || await db.SaisiesTemps.AnyAsync(x => x.Id == dto.Id, ct) ? Guid.NewGuid() : dto.Id;
        var s = new SaisieTemps { Id = id };
        dto.Appliquer(s);
        db.SaisiesTemps.Add(s);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(Lire), new { id = s.Id }, SaisieTempsDto.Depuis(s));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<SaisieTempsDto>> Modifier(Guid id, SaisieTempsDto dto, CancellationToken ct)
    {
        var s = await db.SaisiesTemps.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (s is null) return Introuvable();
        if (!Droits.PeutSaisirPour(Utilisateur, s.PersonneId) || !Droits.PeutSaisirPour(Utilisateur, dto.PersonneId)) return Interdit();
        if (dto.Id != id) return Invalide("id", PlanningRegles.MessageIdDifferent);
        var invalide = await ValiderAsync(dto, ct);
        if (invalide is not null) return invalide;
        var conflit = await TotalAsync(dto, id, ct);
        if (conflit is not null) return conflit;

        dto.Appliquer(s);
        await db.SaveChangesAsync(ct);
        return SaisieTempsDto.Depuis(s);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var s = await db.SaisiesTemps.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (s is null) return Introuvable();
        if (!Droits.PeutSaisirPour(Utilisateur, s.PersonneId)) return Interdit();
        db.SaisiesTemps.Remove(s);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task<ActionResult?> ValiderAsync(SaisieTempsDto dto, CancellationToken ct)
    {
        var erreurs = new Dictionary<string, string>();
        if (!SaisiesTempsRegles.HeuresValides(dto.Heures)) erreurs["heures"] = SaisiesTempsRegles.MessageHeures;
        if (!await db.Personnes.AnyAsync(p => p.Id == dto.PersonneId, ct)) erreurs["personneId"] = "La personne est introuvable.";
        if (!await db.Projets.AnyAsync(p => p.Id == dto.ProjetId, ct)) erreurs["projetId"] = "Le projet est introuvable.";
        if (!PlanningRegles.DateDansBornes(dto.Date)) erreurs["date"] = PlanningRegles.MessageDateHorsBornes;
        if (dto.AffectationId is not null)
        {
            var affectation = await db.Affectations.AsNoTracking().Where(a => a.Id == dto.AffectationId)
                .Select(a => new { a.PersonneId, a.ProjetId }).FirstOrDefaultAsync(ct);
            if (affectation is null) erreurs["affectationId"] = "L'affectation est introuvable.";
            else if (affectation.PersonneId != dto.PersonneId || affectation.ProjetId != dto.ProjetId)
                erreurs["affectationId"] = SaisiesTempsRegles.MessageAffectationIncoherente;
        }
        return erreurs.Count > 0 ? Invalide(erreurs) : null;
    }

    private async Task<ActionResult?> TotalAsync(SaisieTempsDto dto, Guid? idExclu, CancellationToken ct)
    {
        var autres = await db.SaisiesTemps
            .Where(s => s.PersonneId == dto.PersonneId && s.Date == dto.Date && s.Id != idExclu)
            .SumAsync(s => (decimal?)s.Heures, ct) ?? 0m;
        return SaisiesTempsRegles.DepasseLeTotalJournalier(autres, dto.Heures) ? Conflit(SaisiesTempsRegles.MessageTotalJournee) : null;
    }
}
