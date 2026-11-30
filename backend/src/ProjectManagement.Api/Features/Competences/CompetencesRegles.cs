using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Competences;

public static class CompetencesRegles
{
    public const string MessageDoublon = "Cette compétence existe déjà.";

    public static Dictionary<string, string> Valider(CompetenceEntree entree)
    {
        var erreurs = new Dictionary<string, string>();
        ReferentielsAide.ValiderNom(entree.Nom, erreurs);
        return erreurs;
    }
}
