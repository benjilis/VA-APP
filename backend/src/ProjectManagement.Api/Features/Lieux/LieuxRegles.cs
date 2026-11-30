using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Lieux;

public static class LieuxRegles
{
    public const string MessageDoublon = "Ce lieu existe déjà.";

    public static Dictionary<string, string> Valider(LieuEntree entree)
    {
        var erreurs = new Dictionary<string, string>();
        ReferentielsAide.ValiderNom(entree.Nom, erreurs);
        return erreurs;
    }

    public static string MessageUtilise(int personnes) => $"Ce lieu est utilisé par {personnes} personne(s).";
}
