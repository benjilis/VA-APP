using ProjectManagement.Api.Features.Planning;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Modeles;

public static class ModelesRegles
{
    public const string MessageNomPris = "Un modèle porte déjà ce nom.";
    public const string MessageElementVide = "La liste contient un élément vide.";
    public const int MaxPhases = 200;
    public const int MaxJalons = 500;
    public const int MaxTaches = 5000;

    private static bool TropLong(string? texte) => texte is { Length: > ProjetsRegles.LongueurNomMax };

    public static Dictionary<string, string> Valider(ModeleProjetDto m)
    {
        var erreurs = new Dictionary<string, string>();
        ProjetsRegles.ValiderNom(m.Nom, erreurs);
        ProjetsRegles.ValiderTexteLong(m.Description, "description", erreurs);
        if (m.DureeJours < 0) erreurs["dureeJours"] = "La durée ne peut pas être négative.";
        if (m.Phases is null || m.Jalons is null || m.Taches is null)
        {
            erreurs["phases"] = "Le contenu du modèle est incomplet.";
            return erreurs;
        }

        if (m.Phases.Count > MaxPhases) erreurs["phases"] = $"Un modèle ne peut pas contenir plus de {MaxPhases} phases.";
        if (m.Jalons.Count > MaxJalons) erreurs["jalons"] = $"Un modèle ne peut pas contenir plus de {MaxJalons} jalons.";
        if (m.Taches.Count > MaxTaches) erreurs["taches"] = $"Un modèle ne peut pas contenir plus de {MaxTaches} tâches.";
        if (m.Phases.Any(p => p is null)) erreurs["phases"] = MessageElementVide;
        if (m.Jalons.Any(j => j is null)) erreurs["jalons"] = MessageElementVide;
        if (m.Taches.Any(t => t is null || t.PredecesseurCles is null || t.PredecesseurCles.Any(c => c is null))) erreurs["taches"] = MessageElementVide;
        if (erreurs.Count > 0) return erreurs; // les contrôles suivants parcourent les listes : bornées et sans élément vide

        if (m.Phases.Any(p => TropLong(p.Nom) || TropLong(p.Cle) || p.Couleur is { Length: > 20 })) erreurs["phases"] = ProjetsRegles.MessageNomLong;
        if (m.Jalons.Any(j => TropLong(j.Nom))) erreurs["jalons"] = ProjetsRegles.MessageNomLong;
        if (m.Taches.Any(t => TropLong(t.Nom) || TropLong(t.Cle) || t.PredecesseurCles.Any(TropLong))) erreurs["taches"] = ProjetsRegles.MessageNomLong;
        if (m.Taches.Any(t => !PlanningRegles.MontantValide(t.HeuresEstimees))) erreurs["taches"] = PlanningRegles.MessageMontantMax;
        if (m.Phases.Any(p => p.BudgetHeures is { } b && !PlanningRegles.MontantValide(b))) erreurs["phases"] = PlanningRegles.MessageMontantMax;
        return erreurs;
    }
}
