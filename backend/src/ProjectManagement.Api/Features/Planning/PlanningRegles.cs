using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Planning;

/// <summary>Règles pures partagées par les affectations, les congés et les saisies de temps (§2.6).</summary>
public static class PlanningRegles
{
    public const string MessageFinAvantDebut = "La date de fin doit être postérieure ou égale à la date de début.";
    public const string MessageIdDifferent = "L'identifiant du corps doit correspondre à celui de l'URL.";
    public const int LongueurNom = 200;
    public const int LongueurNote = 2000;

    public const decimal MontantMax = 99_999_999.99m;
    public const string MessageMontantMax = "Saisissez une valeur inférieure ou égale à 99 999 999,99.";
    public const string MessageDateHorsBornes = "Saisissez une date entre 2000 et 2100.";
    public const string MessageValeurInconnue = "Valeur inconnue.";
    public static readonly DateOnly DateMin = new(2000, 1, 1);
    public static readonly DateOnly DateMax = new(2100, 12, 31);

    /// <summary>Date comprise entre le 1er janvier 2000 et le 31 décembre 2100.</summary>
    public static bool DateDansBornes(DateOnly date) => date >= DateMin && date <= DateMax;

    /// <summary>Valeur définie de l'énumération (refuse tout entier hors des valeurs connues).</summary>
    public static bool EnumDefinie<TEnum>(TEnum valeur) where TEnum : struct, Enum => Enum.IsDefined(valeur);

    /// <summary>Montant ou nombre d'heures dans [0, <see cref="MontantMax"/>] (colonnes numeric(10,2)).</summary>
    public static bool MontantValide(decimal valeur) => valeur >= 0 && valeur <= MontantMax;

    /// <summary>Vrai si la valeur est un multiple de 0,25.</summary>
    public static bool EstUnMultipleDeQuart(decimal valeur) => valeur * 4 == decimal.Truncate(valeur * 4);

    /// <summary>Vrai si <paramref name="valeur"/> est dans [min, max] par pas de 0,25.</summary>
    public static bool HeuresValides(decimal valeur, decimal min, decimal max) =>
        valeur >= min && valeur <= max && EstUnMultipleDeQuart(valeur);

    public static bool FinValide(DateOnly debut, DateOnly fin) => fin >= debut;

    /// <summary>La période [debut, fin] contient-elle au moins un jour ouvré (1 = lundi ... 7 = dimanche) ?</summary>
    public static bool ContientUnJourOuvre(DateOnly debut, DateOnly fin, IReadOnlyCollection<int> joursOuvres)
    {
        for (var jour = debut; jour <= fin; jour = jour.AddDays(1))
        {
            if (joursOuvres.Contains(NumeroJour(jour))) return true;
        }

        return false;
    }

    /// <summary>1 = lundi ... 7 = dimanche.</summary>
    public static int NumeroJour(DateOnly date) => date.DayOfWeek == DayOfWeek.Sunday ? 7 : (int)date.DayOfWeek;

    /// <summary>Jours ouvrés de la ligne Parametres (valeurs par défaut de l'entité si absente).</summary>
    public static async Task<int[]> JoursOuvresAsync(AppDbContext db, CancellationToken ct) =>
        (await db.Parametres.AsNoTracking().FirstOrDefaultAsync(p => p.Id == Domain.Parametres.IdUnique, ct))?.JoursOuvres
        ?? new Domain.Parametres().JoursOuvres;
}
