using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ProjectManagement.Api.Features.Referentiels;

/// <summary>Aide pure partagée par les modules de référentiels (validation de noms, unicité, erreurs PostgreSQL).</summary>
public static class ReferentielsAide
{
    public const int LongueurMax = 200;
    public const string MessageUtilise = "Cet élément est utilisé et ne peut pas être supprimé.";

    /// <summary>Forme de comparaison d'un nom : sans accents, sans casse, espaces de bord retirés.</summary>
    public static string Normaliser(string valeur)
    {
        var decomposee = valeur.Trim().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposee.Length);
        foreach (var c in decomposee)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark) sb.Append(c);
        }

        return sb.ToString().Normalize(NormalizationForm.FormC).ToLowerInvariant();
    }

    public static bool EstDoublon(IEnumerable<string> existants, string nom)
    {
        var cible = Normaliser(nom);
        return existants.Any(e => Normaliser(e) == cible);
    }

    /// <summary>Ajoute une erreur si le nom est vide ou dépasse 200 caractères.</summary>
    public static void ValiderNom(string? nom, IDictionary<string, string> erreurs, string champ = "nom", string libelle = "Le nom")
    {
        if (string.IsNullOrWhiteSpace(nom)) erreurs[champ] = $"{libelle} est obligatoire.";
        else if (nom.Trim().Length > LongueurMax) erreurs[champ] = $"{libelle} ne doit pas dépasser {LongueurMax} caractères.";
    }

    public static bool EstViolationUnicite(DbUpdateException ex) => ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };

    public static bool EstViolationCleEtrangere(DbUpdateException ex) => ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation };
}
