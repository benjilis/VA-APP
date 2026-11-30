using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Personnes;

[Route("api/personnes")]
public sealed class PersonnesController(AppDbContext db) : ControleurReferentiel(db)
{
    private bool VoirMontants => Peut(ActionDroit.VoirMontants);

    [HttpGet]
    public async Task<ActionResult<List<PersonneDto>>> Lister([FromQuery] bool archives = false, CancellationToken ct = default)
    {
        var requete = Db.Personnes.AsNoTracking();
        if (!archives) requete = requete.Where(p => !p.Archive);
        var voir = VoirMontants;
        return (await requete.OrderBy(p => p.Nom).ToListAsync(ct)).Select(p => PersonneDto.Depuis(p, voir)).ToList();
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PersonneDto>> Obtenir(Guid id, CancellationToken ct)
    {
        var p = await Db.Personnes.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return p is null ? Introuvable() : PersonneDto.Depuis(p, VoirMontants);
    }

    [HttpPost]
    public async Task<ActionResult<PersonneDto>> Creer(PersonneEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var competences = Distinctes(entree.CompetenceIds);
        var erreurs = await ValiderAsync(entree, competences, ct);
        if (erreurs.Count > 0) return Invalide(erreurs);
        if (await EmailPrisAsync(entree.Email!, null, ct)) return Conflit(PersonnesRegles.MessageEmailPris);

        var id = entree.Id is { } fourni && fourni != Guid.Empty && !await Db.Personnes.AnyAsync(p => p.Id == fourni, ct) ? fourni : Guid.NewGuid();
        var personne = new Personne { Id = id };
        Appliquer(personne, entree);
        personne.CompetenceIds = competences;
        Db.Personnes.Add(personne);
        if (await EnregistrerAsync(PersonnesRegles.MessageEmailPris, ct) is { } conflit) return conflit;
        return Created($"/api/personnes/{personne.Id}", PersonneDto.Depuis(personne, VoirMontants));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<PersonneDto>> Modifier(Guid id, PersonneEntree entree, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        if (IdIncoherent(entree.Id, id) is { } incoherent) return incoherent;
        var personne = await Db.Personnes.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (personne is null) return Introuvable();
        var competences = Distinctes(entree.CompetenceIds);
        var erreurs = await ValiderAsync(entree, competences, ct);
        if (erreurs.Count > 0) return Invalide(erreurs);
        if (await EmailPrisAsync(entree.Email!, id, ct)) return Conflit(PersonnesRegles.MessageEmailPris);

        Appliquer(personne, entree);
        RemplacerCompetences(personne, competences);
        if (await EnregistrerAsync(PersonnesRegles.MessageEmailPris, ct) is { } conflit) return conflit;
        return PersonneDto.Depuis(personne, VoirMontants);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Supprimer(Guid id, CancellationToken ct)
    {
        if (EcritureRefusee() is { } refus) return refus;
        var personne = await Db.Personnes.FirstOrDefaultAsync(p => p.Id == id, ct);
        if (personne is null) return Introuvable();

        Db.RemoveRange(personne.Liaisons);
        Db.Personnes.Remove(personne);
        if (await EnregistrerAsync(ReferentielsAide.MessageUtilise, ct) is { } conflit) return conflit;
        return NoContent();
    }

    private static List<Guid> Distinctes(IEnumerable<Guid>? ids) => [.. (ids ?? []).Distinct()];

    private static void Appliquer(Personne p, PersonneEntree e)
    {
        p.Nom = e.Nom!.Trim();
        p.Email = e.Email!.Trim();
        p.ProfilId = e.ProfilId!.Value;
        p.EquipeId = e.EquipeId;
        p.LieuId = e.LieuId;
        p.HeuresParJour = e.HeuresParJour!.Value;
        p.TauxHoraire = e.TauxHoraire;
        p.Type = e.Type ?? TypePersonne.Salarie;
        p.Archive = e.Archive ?? false;
    }

    private async Task<Dictionary<string, string>> ValiderAsync(PersonneEntree entree, List<Guid> competences, CancellationToken ct)
    {
        var erreurs = PersonnesRegles.Valider(entree);
        if (!erreurs.ContainsKey("profilId") && !await Db.Profils.AnyAsync(p => p.Id == entree.ProfilId, ct)) erreurs["profilId"] = PersonnesRegles.MessageProfilInconnu;
        if (entree.EquipeId is { } equipeId && !await Db.Equipes.AnyAsync(e => e.Id == equipeId, ct)) erreurs["equipeId"] = "L'équipe est inconnue.";
        if (entree.LieuId is { } lieuId && !await Db.Lieux.AnyAsync(l => l.Id == lieuId, ct)) erreurs["lieuId"] = "Le lieu est inconnu.";
        if (competences.Count > 0 && await Db.Competences.CountAsync(c => competences.Contains(c.Id), ct) != competences.Count) erreurs["competenceIds"] = PersonnesRegles.MessageCompetencesInconnues;
        return erreurs;
    }

    private Task<bool> EmailPrisAsync(string email, Guid? idCourant, CancellationToken ct)
    {
        var cible = email.Trim().ToLower();
        return Db.Personnes.AnyAsync(p => p.Id != idCourant && p.Email.ToLower() == cible, ct);
    }

    /// <summary>Applique la différence (retraits puis ajouts) pour ne pas recréer des liaisons existantes.</summary>
    private void RemplacerCompetences(Personne personne, List<Guid> ids)
    {
        var presentes = personne.Liaisons.Select(l => l.CompetenceId).ToHashSet();
        Db.RemoveRange(personne.Liaisons.Where(l => !ids.Contains(l.CompetenceId)).ToList());
        foreach (var competenceId in ids.Where(i => !presentes.Contains(i)))
        {
            Db.Set<PersonneCompetence>().Add(new PersonneCompetence { PersonneId = personne.Id, CompetenceId = competenceId });
        }
    }
}
