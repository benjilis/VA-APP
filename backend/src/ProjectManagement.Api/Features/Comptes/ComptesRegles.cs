using ProjectManagement.Api.Auth;

namespace ProjectManagement.Api.Features.Comptes;

/// <summary>Règles pures de la gestion des comptes (contrat B1 §2.3).</summary>
public static class ComptesRegles
{
    public const int LongueurMinimaleMotDePasse = 12;
    public const int LongueurMaximaleIdentifiant = 100;
    public const int LongueurMaximaleMotDePasse = 128;
    public const string MessageMotDePasseLong = "Le mot de passe ne doit pas dépasser 128 caractères.";
    public const string MessageMotDePasseIdentique = "Le nouveau mot de passe doit être différent de l'actuel.";
    public const string MessageMotDePasseCourt = "Le mot de passe doit contenir au moins 12 caractères.";
    public const string MessageIdentifiantDoublon = "Cet identifiant est déjà utilisé.";
    public const string MessageDernierAdmin = "Il doit rester au moins un administrateur actif.";

    public static bool MotDePasseAssezLong(string? motDePasse) => motDePasse is { Length: >= LongueurMinimaleMotDePasse };

    /// <summary>Message d'erreur sur un nouveau mot de passe (trop court ou trop long), null s'il est acceptable.</summary>
    public static string? ErreurMotDePasse(string? motDePasse) =>
        !MotDePasseAssezLong(motDePasse) ? MessageMotDePasseCourt
        : motDePasse!.Length > LongueurMaximaleMotDePasse ? MessageMotDePasseLong
        : null;

    public static bool RoleValide(string? role) => role is Roles.Admin or Roles.ChefDeProjet or Roles.Membre;

    /// <summary>
    /// Vrai si la modification retirerait le dernier administrateur actif : le compte est aujourd'hui un admin actif
    /// et cesse de l'être (rôle changé ou désactivé) alors qu'aucun autre admin actif n'existe.
    /// </summary>
    public static bool RetireraitDernierAdminActif(string roleActuel, bool actifActuel, string nouveauRole, bool nouvelActif, int autresAdminsActifs) =>
        roleActuel == Roles.Admin && actifActuel
        && !(nouveauRole == Roles.Admin && nouvelActif)
        && autresAdminsActifs == 0;
}
