using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Commun;

namespace ProjectManagement.Api.Features.Comptes;

/// <summary>Gestion des comptes, réservée à l'administrateur (droit <see cref="ActionDroit.GererComptes"/>).</summary>
[Route("api/comptes")]
public sealed class ComptesController(AppDbContext db, HachageMotDePasse hachage, TimeProvider horloge, ILogger<ComptesController> journal) : ControleurPlanif
{
    [HttpGet]
    public async Task<ActionResult<List<CompteDto>>> Lister(CancellationToken annulation)
    {
        if (!Peut(ActionDroit.GererComptes)) return Refuser();

        var comptes = await db.Comptes.AsNoTracking().OrderBy(c => c.Identifiant).ToListAsync(annulation);
        journal.LogInformation("Liste des comptes consultée par le compte {Acteur} depuis {Ip}.", Utilisateur.CompteId, JournalSecurite.Ip(HttpContext));
        return Ok(comptes.Select(VersDto).ToList());
    }

    [HttpPost]
    public async Task<ActionResult<CompteCreeDto>> Creer([FromBody] CompteCreation requete, CancellationToken annulation)
    {
        if (!Peut(ActionDroit.GererComptes)) return Refuser();

        var identifiant = (requete.Identifiant ?? "").Trim();
        var erreurs = new Dictionary<string, string>();
        if (identifiant.Length == 0) erreurs["identifiant"] = "L'identifiant est obligatoire.";
        else if (identifiant.Length > ComptesRegles.LongueurMaximaleIdentifiant) erreurs["identifiant"] = "L'identifiant ne doit pas dépasser 100 caractères.";
        if (ComptesRegles.ErreurMotDePasse(requete.MotDePasse) is { } erreurMotDePasse) erreurs["motDePasse"] = erreurMotDePasse;
        if (!ComptesRegles.RoleValide(requete.Role)) erreurs["role"] = "Le rôle est invalide.";
        if (requete.PersonneId is { } personneId && !await db.Personnes.AnyAsync(p => p.Id == personneId, annulation))
        {
            erreurs["personneId"] = "La personne n'existe pas.";
        }

        if (erreurs.Count > 0) return Invalide(erreurs);

        var minuscules = identifiant.ToLowerInvariant();
        if (await db.Comptes.AnyAsync(c => c.Identifiant.ToLower() == minuscules, annulation))
        {
            return Conflit(ComptesRegles.MessageIdentifiantDoublon);
        }

        var compte = new Compte
        {
            Identifiant = identifiant,
            HashMotDePasse = hachage.Hacher(requete.MotDePasse!),
            Role = requete.Role!,
            PersonneId = requete.PersonneId,
            Actif = true,
            DoitChangerMotDePasse = false, // B1-C1 (test) : un compte créé par l'administrateur n'a pas à changer son mot de passe
            CreeLe = horloge.GetUtcNow(),
        };
        db.Comptes.Add(compte);
        try
        {
            await db.SaveChangesAsync(annulation);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return Conflit(ComptesRegles.MessageIdentifiantDoublon);
        }

        journal.LogInformation("Compte « {Identifiant} » ({Id}) créé avec le rôle {Role} par le compte {Acteur} depuis {Ip}.",
            JournalSecurite.Nettoyer(compte.Identifiant), compte.Id, compte.Role, Utilisateur.CompteId, JournalSecurite.Ip(HttpContext));
        return Created($"/api/comptes/{compte.Id}", new CompteCreeDto(compte.Id, compte.Identifiant, compte.Role, compte.PersonneId, compte.Actif));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<CompteDto>> Modifier(Guid id, [FromBody] CompteModification requete, CancellationToken annulation)
    {
        if (!Peut(ActionDroit.GererComptes)) return Refuser();

        var compte = await db.Comptes.FirstOrDefaultAsync(c => c.Id == id, annulation);
        if (compte is null) return Introuvable("Compte introuvable.");

        var erreurs = new Dictionary<string, string>();
        if (!ComptesRegles.RoleValide(requete.Role)) erreurs["role"] = "Le rôle est invalide.";
        if (requete.PersonneId is { } personneId && !await db.Personnes.AnyAsync(p => p.Id == personneId, annulation))
        {
            erreurs["personneId"] = "La personne n'existe pas.";
        }

        if (erreurs.Count > 0) return Invalide(erreurs);

        var autresAdminsActifs = await db.Comptes.CountAsync(c => c.Id != id && c.Actif && c.Role == Roles.Admin, annulation);
        if (ComptesRegles.RetireraitDernierAdminActif(compte.Role, compte.Actif, requete.Role!, requete.Actif, autresAdminsActifs))
        {
            return Conflit(ComptesRegles.MessageDernierAdmin);
        }

        // Rôle, activité ou fiche liée modifiés : les sessions ouvertes de ce compte cessent d'être valides.
        if (compte.Role != requete.Role || compte.PersonneId != requete.PersonneId || compte.Actif != requete.Actif) compte.RenouvelerStamp();
        compte.Role = requete.Role!;
        compte.PersonneId = requete.PersonneId;
        compte.Actif = requete.Actif;
        await db.SaveChangesAsync(annulation);
        journal.LogInformation("Compte {Id} modifié (rôle {Role}, actif {Actif}, personne {Personne}) par le compte {Acteur} depuis {Ip}.",
            compte.Id, compte.Role, compte.Actif, compte.PersonneId, Utilisateur.CompteId, JournalSecurite.Ip(HttpContext));
        return Ok(VersDto(compte));
    }

    [HttpPost("{id:guid}/reinitialiser-mot-de-passe")]
    public async Task<IActionResult> Reinitialiser(Guid id, [FromBody] ReinitialisationRequete requete, CancellationToken annulation)
    {
        if (!Peut(ActionDroit.GererComptes)) return Refuser();

        var compte = await db.Comptes.FirstOrDefaultAsync(c => c.Id == id, annulation);
        if (compte is null) return Introuvable("Compte introuvable.");

        if (ComptesRegles.ErreurMotDePasse(requete.Nouveau) is { } erreur) return Invalide("nouveau", erreur);

        compte.HashMotDePasse = hachage.Hacher(requete.Nouveau!);
        compte.DoitChangerMotDePasse = true;
        compte.RenouvelerStamp();
        await db.SaveChangesAsync(annulation);
        journal.LogInformation("Mot de passe du compte {Id} réinitialisé par le compte {Acteur} depuis {Ip}.",
            compte.Id, Utilisateur.CompteId, JournalSecurite.Ip(HttpContext));
        return NoContent();
    }

    private ObjectResult Refuser()
    {
        journal.LogWarning("Gestion des comptes refusée au compte {Acteur} depuis {Ip}.", Utilisateur.CompteId, JournalSecurite.Ip(HttpContext));
        return Interdit();
    }

    private static CompteDto VersDto(Compte c) => new(c.Id, c.Identifiant, c.Role, c.PersonneId, c.Actif, c.DoitChangerMotDePasse);
}
