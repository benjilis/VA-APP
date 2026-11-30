using System.Security.Claims;

namespace ProjectManagement.Api.Auth;

/// <summary>Rôle d'un compte. Texte stocké et transporté : <c>admin</c>, <c>chef_de_projet</c>, <c>membre</c>.</summary>
public enum Role
{
    Admin,
    ChefDeProjet,
    Membre,
}

public static class Roles
{
    public const string Admin = "admin";
    public const string ChefDeProjet = "chef_de_projet";
    public const string Membre = "membre";

    public static string VersTexte(Role role) => role switch
    {
        Role.Admin => Admin,
        Role.ChefDeProjet => ChefDeProjet,
        _ => Membre,
    };

    /// <summary>Texte inconnu ou absent : Membre (droits minimaux).</summary>
    public static Role DepuisTexte(string? texte) => texte switch
    {
        Admin => Role.Admin,
        ChefDeProjet => Role.ChefDeProjet,
        _ => Role.Membre,
    };
}

/// <summary>Noms des claims posées par l'authentification (cookie ou identité de test).</summary>
public static class ClaimsPlanif
{
    public const string CompteId = "compte_id";
    public const string PersonneId = "personne_id";
    public const string DoitChangerMotDePasse = "doit_changer_mot_de_passe";
    public const string Stamp = "stamp";
}

/// <summary>Utilisateur connecté, tel que vu par les règles de droits.</summary>
public sealed record UtilisateurCourant(Guid CompteId, Role Role, Guid? PersonneId)
{
    public static UtilisateurCourant? Depuis(ClaimsPrincipal principal)
    {
        if (principal.Identity?.IsAuthenticated != true) return null;
        if (!Guid.TryParse(principal.FindFirstValue(ClaimsPlanif.CompteId), out var compteId)) return null;
        var personne = Guid.TryParse(principal.FindFirstValue(ClaimsPlanif.PersonneId), out var p) ? p : (Guid?)null;
        return new UtilisateurCourant(compteId, Roles.DepuisTexte(principal.FindFirstValue(ClaimTypes.Role)), personne);
    }
}

/// <summary>
/// Actions soumises à droits. Miroir côté serveur de <c>frontend/src/app/core/auth/droits.ts</c> (matrice F24, hypothèse H8).
/// </summary>
public enum ActionDroit
{
    VoirMontants,
    ModifierProjet,
    CreerProjet,
    SaisirPourAutrui,
    ApprouverConges,
    GererReferentiels,
    AccederParametres,
    GererModeles,
    CreerAffectation,
    VoirDonneesEquipe,
    GererComptes,
}

/// <summary>Seule source des règles d'accès côté serveur. Les contrôleurs n'écrivent aucune règle eux-mêmes.</summary>
public static class Droits
{
    public const string MessageInterdit = "Vous n'avez pas les droits pour cette action.";

    /// <param name="chefDeProjetId">Chef du projet concerné (pour <see cref="ActionDroit.ModifierProjet"/>).</param>
    public static bool Peut(UtilisateurCourant? u, ActionDroit action, Guid? chefDeProjetId = null)
    {
        if (u is null) return false;
        if (u.Role == Role.Admin) return true;
        var chef = u.Role == Role.ChefDeProjet;
        return action switch
        {
            ActionDroit.VoirMontants or ActionDroit.CreerProjet or ActionDroit.ApprouverConges
                or ActionDroit.GererModeles or ActionDroit.CreerAffectation or ActionDroit.VoirDonneesEquipe => chef,
            ActionDroit.ModifierProjet => chef && u.PersonneId is not null && chefDeProjetId == u.PersonneId,
            _ => false, // SaisirPourAutrui, GererReferentiels, AccederParametres, GererComptes : Admin seulement
        };
    }

    /// <summary>Saisir pour soi-même (congés, temps) ou avoir le droit de saisir pour autrui.</summary>
    public static bool PeutSaisirPour(UtilisateurCourant? u, Guid personneId) =>
        u is not null && (u.PersonneId == personneId || Peut(u, ActionDroit.SaisirPourAutrui));
}
