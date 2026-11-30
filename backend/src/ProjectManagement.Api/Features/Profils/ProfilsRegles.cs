using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Profils;

public static class ProfilsRegles
{
    public const string MessageDoublon = "Ce profil existe déjà.";
    public const string MessageCompetencesInconnues = "Une ou plusieurs compétences sont inconnues.";

    public static Dictionary<string, string> Valider(ProfilEntree entree)
    {
        var erreurs = new Dictionary<string, string>();
        ReferentielsAide.ValiderNom(entree.Nom, erreurs);
        return erreurs;
    }

    public static string MessageUtilise(int personnes) => $"Ce profil est utilisé par {personnes} personne(s).";

    /// <summary>Identifiants sans doublon, ordre conservé.</summary>
    public static List<Guid> CompetencesDistinctes(IEnumerable<Guid>? ids) => [.. (ids ?? []).Distinct()];
}
