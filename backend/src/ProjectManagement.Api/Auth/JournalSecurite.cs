namespace ProjectManagement.Api.Auth;

/// <summary>Aides de journalisation sûre : valeurs saisies nettoyées (pas d'injection de lignes) et adresse du client.</summary>
public static class JournalSecurite
{
    private const int LongueurMaximale = 100;

    /// <summary>Remplace les caractères de contrôle (retours à la ligne...) par une espace et tronque à 100 caractères.</summary>
    public static string Nettoyer(string? valeur)
    {
        if (string.IsNullOrEmpty(valeur)) return "";
        var coupe = valeur.Length > LongueurMaximale ? valeur[..LongueurMaximale] : valeur;
        return string.Create(coupe.Length, coupe, static (cible, source) =>
        {
            for (var i = 0; i < source.Length; i++) cible[i] = char.IsControl(source[i]) ? ' ' : source[i];
        });
    }

    public static string Ip(HttpContext contexte) => contexte.Connection.RemoteIpAddress?.ToString() ?? "inconnue";
}
