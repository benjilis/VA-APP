namespace ProjectManagement.Api.Domain;

/// <summary>Paramètres globaux : une seule ligne (identifiant fixe).</summary>
public sealed class Parametres
{
    public static readonly Guid IdUnique = Guid.Parse("00000000-0000-0000-0000-000000000001");

    public Guid Id { get; set; } = IdUnique;

    /// <summary>1 = lundi ... 7 = dimanche.</summary>
    public int[] JoursOuvres { get; set; } = [1, 2, 3, 4, 5];
    public decimal HeuresParJourDefaut { get; set; } = 7.5m;

    /// <summary>1 à 100.</summary>
    public int TauxUtilisationCible { get; set; } = 80;
}
