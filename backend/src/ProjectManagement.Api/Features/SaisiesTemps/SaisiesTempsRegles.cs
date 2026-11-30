using ProjectManagement.Api.Features.Planning;

namespace ProjectManagement.Api.Features.SaisiesTemps;

public static class SaisiesTempsRegles
{
    public const decimal HeuresMaxParJour = 24m;
    public const string MessageHeures = "Saisissez une valeur entre 0 et 24 heures.";
    public const string MessageAffectationIncoherente = "L'affectation doit concerner la même personne et le même projet.";
    public const string MessageTotalJournee = "Le total d'une journée ne peut pas dépasser 24 heures.";

    public static bool HeuresValides(decimal heures) => PlanningRegles.HeuresValides(heures, 0m, HeuresMaxParJour);

    /// <summary>Le total de la journée (autres saisies + celle-ci) dépasse-t-il 24 heures ?</summary>
    public static bool DepasseLeTotalJournalier(decimal totalAutresSaisies, decimal heures) =>
        totalAutresSaisies + heures > HeuresMaxParJour;
}
