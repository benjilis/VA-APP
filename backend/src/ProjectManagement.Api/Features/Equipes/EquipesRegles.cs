using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.Equipes;

public static class EquipesRegles
{
    public static Dictionary<string, string> Valider(EquipeEntree entree)
    {
        var erreurs = new Dictionary<string, string>();
        ReferentielsAide.ValiderNom(entree.Nom, erreurs);
        return erreurs;
    }
}
