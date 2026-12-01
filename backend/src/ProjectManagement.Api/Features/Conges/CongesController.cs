using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Commun;
using ProjectManagement.Api.Features.Planning;

namespace ProjectManagement.Api.Features.Conges;

[Route("api/conges")]
public sealed class CongesController(AppDbContext db) : ControleurPlanif
{
    [HttpGet]
    public async Task<ActionResult<List<CongeDto>>> Lister([FromQuery] Guid? personneId, [FromQuery] string? statut, CancellationToken ct)
    {
        var statutFiltre = CongesRegles.StatutDepuisTexte(statut);
        if (statut is not null && statutFiltre is null) return Invalide("statut", CongesRegles.MessageStatutInconnu);

        var requete = db.Conges.AsNoTracking().AsQueryable();
        if (Peut(ActionDroit.VoirDonneesEquipe))
        {
            if (personneId is not null) requete = requete.Where(c => c.PersonneId == personneId);
        }
        else
        {
            var moi = Utilisateur.PersonneId;
            requete = requete.Where(c => c.PersonneId == moi);
        }

        if (statutFiltre is not null) requete = requete.Where(c => c.Statut == statutFiltre);
        var liste = await requete.OrderBy(c => c.DateDebut).ThenBy(c => c.Id).ToListAsync(ct);
        return liste.Select(CongeDto.Depuis).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<CongeDto>> Lire(Guid id, CancellationToken ct)
    {
        var c = await db.Conges.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        if (c is null) return Introuvable();
        if (!Peut(ActionDroit.VoirDonneesEquipe) && Utilisateur.PersonneId != c.PersonneId) return Interdit();
        return CongeDto.Depuis(c);
    }

    [HttpPost]
    public async Task<ActionResult<CongeDto>> Creer(CongeDto dto, CancellationToken ct)
    {
        if (!Droits.PeutSaisirPour(Utilisateur, dto.PersonneId)) return Interdit();
        var invalide = await ValiderAsync(dto, ct);
        if (invalide is not null) return invalide;
        var conflit = await ChevauchementAsync(dto, null, ct);
        if (conflit is not null) return conflit;

        var id = dto.Id == Guid.Empty || await db.Conges.AnyAsync(x => x.Id == dto.Id, ct) ? Guid.NewGuid() : dto.Id;
        var c = new Conge { Id = id, Statut = StatutConge.EnAttente };
        dto.Appliquer(c);
        db.Conges.Add(c);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(Lire), new { id = c.Id }, CongeDto.Depuis(c));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<CongeDto>> Modifier(Guid id, CongeDto dto, CancellationToken ct)
    {
        var c = await db.Conges.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (c is null) return Introuvable();
        if (!Droits.PeutSaisirPour(Utilisateur, c.PersonneId) || !Droits.PeutSaisirPour(Utilisateur, dto.PersonneId)) return Interdit();
        if (dto.Id != id) return Invalide("id", PlanningRegles.MessageIdDifferent);
        var invalide = await ValiderAsync(dto, ct);
        if (invalide is not null) return invalide;
        var conflit = await ChevauchementAsync(dto, id, ct);
        if (conflit is not null) return conflit;

        if (CongesRegles.DoitRepasserEnAttente(c, dto, Peut(ActionDroit.ApprouverConges)))
        {
            c.Statut = StatutConge.EnAttente;
            c.MotifRefus = null;
        }

        dto.Appliquer(c);
        await db.SaveChangesAsync(ct);
        return CongeDto.Depuis(c);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        var c = await db.Conges.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (c is null) return Introuvable();
        if (!Droits.PeutSaisirPour(Utilisateur, c.PersonneId)) return Interdit();
        db.Conges.Remove(c);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/approuver")]
    public Task<ActionResult<CongeDto>> Approuver(Guid id, CancellationToken ct) =>
        ChangerStatutAsync(id, StatutConge.Approuve, null, ct);

    [HttpPost("{id:guid}/refuser")]
    public Task<ActionResult<CongeDto>> Refuser(Guid id, [FromBody] RefusCongeDto? corps, CancellationToken ct) =>
        ChangerStatutAsync(id, StatutConge.Refuse, corps?.Motif, ct);

    private async Task<ActionResult<CongeDto>> ChangerStatutAsync(Guid id, StatutConge statut, string? motif, CancellationToken ct)
    {
        var c = await db.Conges.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (c is null) return Introuvable();
        if (!Peut(ActionDroit.ApprouverConges)) return Interdit();
        if (motif is { Length: > PlanningRegles.LongueurNote })
            return Invalide("motif", $"Maximum {PlanningRegles.LongueurNote} caractères.");

        c.Statut = statut;
        c.MotifRefus = statut == StatutConge.Refuse && !string.IsNullOrWhiteSpace(motif) ? motif : null;
        await db.SaveChangesAsync(ct);
        return CongeDto.Depuis(c);
    }

    private async Task<ActionResult?> ValiderAsync(CongeDto dto, CancellationToken ct)
    {
        var erreurs = new Dictionary<string, string>();
        if (!PlanningRegles.DateDansBornes(dto.DateDebut)) erreurs["dateDebut"] = PlanningRegles.MessageDateHorsBornes;
        if (!PlanningRegles.DateDansBornes(dto.DateFin)) erreurs["dateFin"] = PlanningRegles.MessageDateHorsBornes;
        if (!PlanningRegles.EnumDefinie(dto.Type)) erreurs["type"] = PlanningRegles.MessageValeurInconnue;
        if (erreurs.Count > 0) return Invalide(erreurs); // avant tout parcours de la période
        if (!PlanningRegles.FinValide(dto.DateDebut, dto.DateFin)) erreurs["dateFin"] = PlanningRegles.MessageFinAvantDebut;
        else if (!PlanningRegles.ContientUnJourOuvre(dto.DateDebut, dto.DateFin, await PlanningRegles.JoursOuvresAsync(db, ct)))
            erreurs["dateDebut"] = CongesRegles.MessageSansJourOuvre;
        if (dto.Note is { Length: > PlanningRegles.LongueurNote }) erreurs["note"] = $"Maximum {PlanningRegles.LongueurNote} caractères.";

        var heuresPersonne = await db.Personnes.AsNoTracking().Where(p => p.Id == dto.PersonneId)
            .Select(p => (decimal?)p.HeuresParJour).FirstOrDefaultAsync(ct);
        if (heuresPersonne is null) erreurs["personneId"] = "La personne est introuvable.";
        else if (CongesRegles.ErreurHeures(dto.HeuresParJour, heuresPersonne.Value) is { } message) erreurs["heuresParJour"] = message;
        return erreurs.Count > 0 ? Invalide(erreurs) : null;
    }

    private async Task<ActionResult?> ChevauchementAsync(CongeDto dto, Guid? idExistant, CancellationToken ct)
    {
        var existe = await db.Conges.AnyAsync(c =>
            c.PersonneId == dto.PersonneId && c.Id != idExistant && c.Statut != StatutConge.Refuse
            && c.DateDebut <= dto.DateFin && dto.DateDebut <= c.DateFin, ct);
        return existe ? Conflit(CongesRegles.MessageChevauchement) : null;
    }
}
