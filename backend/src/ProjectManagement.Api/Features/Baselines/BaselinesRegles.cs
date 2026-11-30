using ProjectManagement.Api.Features.Planning;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Baselines;

public static class BaselinesRegles
{
    public const string MessageDoublon = "Ce projet possède déjà une baseline.";
    public const string MessageElementVide = "La liste contient un élément vide.";
    public const int MaxPhases = 200;
    public const int MaxTaches = 5000;

    private static bool DansLesBornes(DateOnly debut, DateOnly fin) => PlanningRegles.DateDansBornes(debut) && PlanningRegles.DateDansBornes(fin);

    public static Dictionary<string, string> Valider(BaselineDto b)
    {
        var erreurs = new Dictionary<string, string>();
        if (b.Projet is null || b.Phases is null || b.Taches is null)
        {
            erreurs["projet"] = "Le contenu de la baseline est incomplet.";
            return erreurs;
        }

        if (b.Phases.Count > MaxPhases) erreurs["phases"] = $"Une baseline ne peut pas contenir plus de {MaxPhases} phases.";
        if (b.Taches.Count > MaxTaches) erreurs["taches"] = $"Une baseline ne peut pas contenir plus de {MaxTaches} tâches.";
        if (b.Phases.Any(p => p is null)) erreurs["phases"] = MessageElementVide;
        if (b.Taches.Any(t => t is null)) erreurs["taches"] = MessageElementVide;
        if (erreurs.Count > 0) return erreurs; // les contrôles suivants parcourent les listes : bornées et sans élément vide

        ProjetsRegles.ValiderDates(b.Projet.DateDebut, b.Projet.DateFin, erreurs);
        if (b.Phases.Any(p => p.Nom is { Length: > ProjetsRegles.LongueurNomMax })) erreurs["phases"] = ProjetsRegles.MessageNomLong;
        if (b.Taches.Any(t => t.Nom is { Length: > ProjetsRegles.LongueurNomMax })) erreurs["taches"] = ProjetsRegles.MessageNomLong;
        if (b.Projet.Heures < 0 || b.Phases.Any(p => p.Heures < 0) || b.Taches.Any(t => t.Heures < 0))
            erreurs["heures"] = "Les heures ne peuvent pas être négatives.";
        else if (b.Projet.Heures > PlanningRegles.MontantMax || b.Phases.Any(p => p.Heures > PlanningRegles.MontantMax) || b.Taches.Any(t => t.Heures > PlanningRegles.MontantMax))
            erreurs["heures"] = PlanningRegles.MessageMontantMax;
        if (b.Phases.Any(p => !ProjetsRegles.DatesValides(p.DateDebut, p.DateFin)) || b.Taches.Any(t => !ProjetsRegles.DatesValides(t.DateDebut, t.DateFin)))
            erreurs["dateFin"] = ProjetsRegles.MessageDates;
        if (b.Phases.Any(p => !DansLesBornes(p.DateDebut, p.DateFin)) || b.Taches.Any(t => !DansLesBornes(t.DateDebut, t.DateFin)))
            erreurs["dateFin"] = PlanningRegles.MessageDateHorsBornes;
        return erreurs;
    }
}
