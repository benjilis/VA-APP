using ProjectManagement.Api.Domain;
using ProjectManagement.Api.Features.Planning;

namespace ProjectManagement.Api.Features.Projets;

/// <summary>Règles pures des projets, partagées par les modules dépendants (dates, noms, budget, statut).</summary>
public static class ProjetsRegles
{
    public const int LongueurNomMax = 200;
    public const int LongueurNoteMax = 2000;
    public const string MessageDates = "La date de fin doit être postérieure ou égale à la date de début.";
    public const string MessageNomVide = "Le nom est obligatoire.";
    public const string MessageNomLong = "Le nom ne doit pas dépasser 200 caractères.";
    public const string MessageNomPris = "Un projet porte déjà ce nom.";
    public const string MessageUtilise = "Cet élément est utilisé et ne peut pas être supprimé.";
    public const string MessageIdDifferent = "L'identifiant du corps doit correspondre à celui de l'URL.";

    public static bool DatesValides(DateOnly debut, DateOnly fin) => fin >= debut;

    /// <summary>Ajoute les erreurs de nom (obligatoire, longueur) pour le champ <paramref name="champ"/>.</summary>
    public static void ValiderNom(string? nom, IDictionary<string, string> erreurs, string champ = "nom")
    {
        if (string.IsNullOrWhiteSpace(nom)) erreurs[champ] = MessageNomVide;
        else if (nom.Length > LongueurNomMax) erreurs[champ] = MessageNomLong;
    }

    public static void ValiderTexteLong(string? texte, string champ, IDictionary<string, string> erreurs)
    {
        if (texte is { Length: > LongueurNoteMax }) erreurs[champ] = "Ce champ ne doit pas dépasser 2000 caractères.";
    }

    /// <summary>Dates dans les bornes 2000-2100 (vérifiées avant toute boucle sur la période) puis fin ≥ début.</summary>
    public static void ValiderDates(DateOnly debut, DateOnly fin, IDictionary<string, string> erreurs)
    {
        if (!PlanningRegles.DateDansBornes(debut)) erreurs["dateDebut"] = PlanningRegles.MessageDateHorsBornes;
        if (!PlanningRegles.DateDansBornes(fin)) erreurs["dateFin"] = PlanningRegles.MessageDateHorsBornes;
        else if (!DatesValides(debut, fin) && !erreurs.ContainsKey("dateDebut")) erreurs["dateFin"] = MessageDates;
    }

    /// <summary>Type « aucun » : budget enregistré à 0.</summary>
    public static decimal BudgetEffectif(TypeBudget type, decimal budget) => type == TypeBudget.Aucun ? 0m : budget;

    public static Dictionary<string, string> Valider(ProjetDto p)
    {
        var erreurs = new Dictionary<string, string>();
        ValiderNom(p.Nom, erreurs);
        if (p.Client is { Length: > LongueurNomMax }) erreurs["client"] = "Le client ne doit pas dépasser 200 caractères.";
        if (p.Couleur is { Length: > 20 }) erreurs["couleur"] = "La couleur ne doit pas dépasser 20 caractères.";
        ValiderTexteLong(p.Description, "description", erreurs);
        ValiderDates(p.DateDebut, p.DateFin, erreurs);
        if (p.Budget is < 0) erreurs["budget"] = "Le budget ne peut pas être négatif.";
        else if (p.Budget > PlanningRegles.MontantMax) erreurs["budget"] = PlanningRegles.MessageMontantMax;
        if (!PlanningRegles.EnumDefinie(p.Statut)) erreurs["statut"] = PlanningRegles.MessageValeurInconnue;
        if (!PlanningRegles.EnumDefinie(p.TypeBudget)) erreurs["typeBudget"] = PlanningRegles.MessageValeurInconnue;
        return erreurs;
    }

    /// <summary>Convertit un texte de filtre (<c>termine</c>, <c>a_venir</c>...) en énumération, sans tenir compte de la casse ni des soulignés.</summary>
    public static bool TryParseTexte<TEnum>(string? texte, out TEnum valeur) where TEnum : struct, Enum =>
        Enum.TryParse(texte?.Replace("_", "", StringComparison.Ordinal), ignoreCase: true, out valeur);
}
