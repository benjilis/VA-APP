using ProjectManagement.Api.Features.Planning;

namespace ProjectManagement.Api.Features.Affectations;

public static class AffectationsRegles
{
    public const string MessageHeures = "Saisissez une valeur entre 0,25 et 24 heures.";
    public const string MessageProjetArchive = "Un projet archivé n'accepte pas d'affectation.";

    /// <summary>Validations sans accès aux données : champ (camelCase) → message.</summary>
    public static Dictionary<string, string> Valider(AffectationDto dto)
    {
        var erreurs = new Dictionary<string, string>();
        if (!PlanningRegles.HeuresValides(dto.HeuresParJour, 0.25m, 24m)) erreurs["heuresParJour"] = MessageHeures;
        if (!PlanningRegles.DateDansBornes(dto.DateDebut)) erreurs["dateDebut"] = PlanningRegles.MessageDateHorsBornes;
        if (!PlanningRegles.DateDansBornes(dto.DateFin)) erreurs["dateFin"] = PlanningRegles.MessageDateHorsBornes;
        else if (!PlanningRegles.FinValide(dto.DateDebut, dto.DateFin) && !erreurs.ContainsKey("dateDebut")) erreurs["dateFin"] = PlanningRegles.MessageFinAvantDebut;
        if (!PlanningRegles.EnumDefinie(dto.Statut)) erreurs["statut"] = PlanningRegles.MessageValeurInconnue;
        if (dto.Libelle is { Length: > PlanningRegles.LongueurNom }) erreurs["libelle"] = $"Maximum {PlanningRegles.LongueurNom} caractères.";
        if (dto.Note is { Length: > PlanningRegles.LongueurNote }) erreurs["note"] = $"Maximum {PlanningRegles.LongueurNote} caractères.";
        return erreurs;
    }
}
