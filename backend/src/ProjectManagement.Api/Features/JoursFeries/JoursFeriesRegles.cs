using ProjectManagement.Api.Features.Referentiels;

namespace ProjectManagement.Api.Features.JoursFeries;

public static class JoursFeriesRegles
{
    public const string MessageDoublon = "Un jour férié existe déjà à cette date pour ce lieu.";

    /// <summary>Champs propres au jour férié (la existence du lieu est vérifiée par le contrôleur).</summary>
    public static Dictionary<string, string> Valider(JourFerieEntree entree)
    {
        var erreurs = new Dictionary<string, string>();
        if (entree.LieuId is null || entree.LieuId == Guid.Empty) erreurs["lieuId"] = "Le lieu est obligatoire.";
        if (entree.Date is null) erreurs["date"] = "La date est obligatoire.";
        ReferentielsAide.ValiderNom(entree.Libelle, erreurs, "libelle", "Le libellé");
        return erreurs;
    }
}
