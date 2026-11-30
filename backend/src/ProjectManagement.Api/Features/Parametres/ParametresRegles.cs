namespace ProjectManagement.Api.Features.Parametres;

public static class ParametresRegles
{
    public static Dictionary<string, string> Valider(ParametresEntree entree)
    {
        var erreurs = new Dictionary<string, string>();
        if (entree.JoursOuvres is null || entree.JoursOuvres.Count == 0) erreurs["joursOuvres"] = "Cochez au moins un jour ouvré.";
        else if (entree.JoursOuvres.Any(j => j is < 1 or > 7)) erreurs["joursOuvres"] = "Les jours ouvrés doivent être compris entre 1 (lundi) et 7 (dimanche).";

        if (entree.HeuresParJourDefaut is not (>= 0.5m and <= 24m)) erreurs["heuresParJourDefaut"] = "Saisissez une valeur entre 0,5 et 24.";
        if (entree.TauxUtilisationCible is not (>= 1 and <= 100)) erreurs["tauxUtilisationCible"] = "Saisissez une valeur entre 1 et 100.";
        return erreurs;
    }

    /// <summary>Jours distincts et triés.</summary>
    public static int[] JoursNormalises(IEnumerable<int> jours) => [.. jours.Distinct().Order()];
}
