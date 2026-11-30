using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace ProjectManagement.Api.Data.Configurations;

/// <summary>Constantes de longueur (équivalents de LONGUEUR_NOM_MAX et LONGUEUR_NOTE_MAX du front).</summary>
internal static class Longueurs
{
    public const int Nom = 200;
    public const int Note = 2000;
    public const int Couleur = 20;
}

/// <summary>Convertit une énumération en texte snake_case (AVenir devient a_venir), comme le front.</summary>
internal sealed partial class ConvertisseurEnumTexte<TEnum>()
    : ValueConverter<TEnum, string>(v => VersTexte(v), t => VersEnum(t))
    where TEnum : struct, Enum
{
    private static string VersTexte(TEnum valeur) => MajusculeInterne().Replace(valeur.ToString(), "_$1").ToLowerInvariant();

    private static TEnum VersEnum(string texte) =>
        Enum.GetValues<TEnum>().Single(v => VersTexte(v) == texte);

    [GeneratedRegex("(?<!^)([A-Z])")]
    private static partial Regex MajusculeInterne();
}

internal static class ExtensionsDeMapping
{
    private static readonly JsonSerializerOptions OptionsJson = new(JsonSerializerDefaults.Web);

    public static PropertyBuilder<TEnum> StockeEnTexte<TEnum>(this PropertyBuilder<TEnum> propriete)
        where TEnum : struct, Enum =>
        propriete.HasConversion(new ConvertisseurEnumTexte<TEnum>()).HasMaxLength(30);

    /// <summary>Stocke l'objet (ou la liste) dans une colonne jsonb, avec les noms de propriétés en camelCase du front.</summary>
    public static PropertyBuilder<T> StockeEnJsonb<T>(this PropertyBuilder<T> propriete)
        where T : class
    {
        var comparateur = new ValueComparer<T>(
            (a, b) => Serialiser(a) == Serialiser(b),
            v => Serialiser(v).GetHashCode(),
            v => Deserialiser<T>(Serialiser(v)));
        propriete
            .HasConversion(v => Serialiser(v), s => Deserialiser<T>(s))
            .HasColumnType("jsonb")
            .Metadata.SetValueComparer(comparateur);
        return propriete;
    }

    private static string Serialiser<T>(T valeur) => JsonSerializer.Serialize(valeur, OptionsJson);

    private static T Deserialiser<T>(string json) => JsonSerializer.Deserialize<T>(json, OptionsJson)!;
}
