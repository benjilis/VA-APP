using ProjectManagement.Api.Features.Planning;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Phases;

public static class PhasesRegles
{
    public static Dictionary<string, string> Valider(PhaseDto p)
    {
        var erreurs = new Dictionary<string, string>();
        ProjetsRegles.ValiderNom(p.Nom, erreurs);
        ProjetsRegles.ValiderDates(p.DateDebut, p.DateFin, erreurs);
        if (p.Couleur is { Length: > 20 }) erreurs["couleur"] = "La couleur ne doit pas dépasser 20 caractères.";
        if (p.BudgetHeures is < 0) erreurs["budgetHeures"] = "Le budget en heures ne peut pas être négatif.";
        else if (p.BudgetHeures > PlanningRegles.MontantMax) erreurs["budgetHeures"] = PlanningRegles.MessageMontantMax;
        return erreurs;
    }
}
