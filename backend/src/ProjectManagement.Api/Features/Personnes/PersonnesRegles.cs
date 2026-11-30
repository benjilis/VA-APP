using System.Text.RegularExpressions;
using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Personnes;

public static partial class PersonnesRegles
{
    public const string MessageEmailPris = "Cet e-mail est déjà utilisé.";
    public const string MessageHeures = "Saisissez une valeur entre 0,5 et 24.";
    public const string MessageProfilInconnu = "Le profil est inconnu.";
    public const string MessageCompetencesInconnues = "Une ou plusieurs compétences sont inconnues.";
    private const decimal TauxMax = 99_999_999m;

    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
    private static partial Regex FormeEmail();

    public static bool EmailValide(string email) => FormeEmail().IsMatch(email);

    /// <summary>Validation des champs propres (les références inconnues sont vérifiées par le contrôleur).</summary>
    public static Dictionary<string, string> Valider(PersonneEntree entree)
    {
        var erreurs = new Dictionary<string, string>();
        ReferentielsAide.ValiderNom(entree.Nom, erreurs);

        var email = entree.Email?.Trim();
        if (string.IsNullOrEmpty(email)) erreurs["email"] = "L'e-mail est obligatoire.";
        else if (email.Length > ReferentielsAide.LongueurMax) erreurs["email"] = $"L'e-mail ne doit pas dépasser {ReferentielsAide.LongueurMax} caractères.";
        else if (!EmailValide(email)) erreurs["email"] = "Saisissez un e-mail valide.";

        if (entree.ProfilId is null || entree.ProfilId == Guid.Empty) erreurs["profilId"] = "Le profil est obligatoire.";
        if (entree.HeuresParJour is not (>= 0.5m and <= 24m)) erreurs["heuresParJour"] = MessageHeures;
        if (entree.Type is { } type && !Enum.IsDefined(type)) erreurs["type"] = "Valeur inconnue.";
        if (entree.TauxHoraire is < 0 or > TauxMax) erreurs["tauxHoraire"] = "Saisissez un taux positif ou nul.";
        return erreurs;
    }
}
