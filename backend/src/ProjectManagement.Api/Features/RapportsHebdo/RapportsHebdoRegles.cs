using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.RapportsHebdo;

public static class RapportsHebdoRegles
{
    public const string MessageSemaine = "La semaine doit être un lundi.";
    public const string MessageDoublon = "Un rapport existe déjà pour cette semaine.";

    public static bool EstLundi(DateOnly date) => date.DayOfWeek == DayOfWeek.Monday;

    public static Dictionary<string, string> Valider(RapportHebdoDto r)
    {
        var erreurs = new Dictionary<string, string>();
        if (!EstLundi(r.Semaine)) erreurs["semaine"] = MessageSemaine;
        ProjetsRegles.ValiderTexteLong(r.Risques, "risques", erreurs);
        ProjetsRegles.ValiderTexteLong(r.Actions, "actions", erreurs);
        return erreurs;
    }
}
