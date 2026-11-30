using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Modeles;

public static class ModelesRegles
{
    public const string MessageNomPris = "Un modèle porte déjà ce nom.";

    public static Dictionary<string, string> Valider(ModeleProjetDto m)
    {
        var erreurs = new Dictionary<string, string>();
        ProjetsRegles.ValiderNom(m.Nom, erreurs);
        ProjetsRegles.ValiderTexteLong(m.Description, "description", erreurs);
        if (m.DureeJours < 0) erreurs["dureeJours"] = "La durée ne peut pas être négative.";
        if (m.Phases is null || m.Jalons is null || m.Taches is null) erreurs["phases"] = "Le contenu du modèle est incomplet.";
        return erreurs;
    }
}
