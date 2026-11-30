using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Baselines;

public static class BaselinesRegles
{
    public const string MessageDoublon = "Ce projet possède déjà une baseline.";

    public static Dictionary<string, string> Valider(BaselineDto b)
    {
        var erreurs = new Dictionary<string, string>();
        if (b.Projet is null || b.Phases is null || b.Taches is null)
        {
            erreurs["projet"] = "Le contenu de la baseline est incomplet.";
            return erreurs;
        }

        ProjetsRegles.ValiderDates(b.Projet.DateDebut, b.Projet.DateFin, erreurs);
        if (b.Projet.Heures < 0 || b.Phases.Any(p => p.Heures < 0) || b.Taches.Any(t => t.Heures < 0))
            erreurs["heures"] = "Les heures ne peuvent pas être négatives.";
        if (b.Phases.Any(p => !ProjetsRegles.DatesValides(p.DateDebut, p.DateFin))
            || b.Taches.Any(t => !ProjetsRegles.DatesValides(t.DateDebut, t.DateFin)))
            erreurs["dateFin"] = ProjetsRegles.MessageDates;
        return erreurs;
    }
}
