using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using ProjectManagement.Api.Data;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>Outils communs : démarrage de l'API migrée, persistance, relecture dans un nouveau contexte, SQL brut.</summary>
internal static class Aide
{
    /// <summary>Démarre l'API avec <c>Database:MigrerAuDemarrage=true</c> (le schéma est créé au démarrage).</summary>
    public static async Task<ApiFactory> DemarrerMigreeAsync(string connectionString)
    {
        var factory = new ApiFactory(connectionString, migrer: true);
        using var client = factory.CreateClient(); // force le démarrage de l'hôte
        await client.GetAsync("/api/health");
        return factory;
    }

    /// <summary>Enregistre les entités avec un contexte dédié (donc relues ensuite par un autre contexte).</summary>
    public static async Task SauverAsync(ApiFactory factory, params object[] entites)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.AddRange(entites);
        await db.SaveChangesAsync();
    }

    /// <summary>Relit une entité par clé dans un contexte neuf (aucun suivi hérité).</summary>
    public static async Task<T> LireAsync<T>(ApiFactory factory, Guid id) where T : class
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var entite = await db.Set<T>().FindAsync(id);
        return Assert.IsType<T>(entite);
    }

    public static async Task<List<object?[]>> RequeteAsync(string connectionString, string sql, params (string Nom, object Valeur)[] parametres)
    {
        await using var connexion = new NpgsqlConnection(connectionString);
        await connexion.OpenAsync();
        await using var commande = new NpgsqlCommand(sql, connexion);
        foreach (var (nom, valeur) in parametres)
        {
            commande.Parameters.AddWithValue(nom, valeur);
        }

        await using var lecteur = await commande.ExecuteReaderAsync();
        var lignes = new List<object?[]>();
        while (await lecteur.ReadAsync())
        {
            var ligne = new object?[lecteur.FieldCount];
            for (var i = 0; i < ligne.Length; i++)
            {
                ligne[i] = await lecteur.IsDBNullAsync(i) ? null : lecteur.GetValue(i);
            }

            lignes.Add(ligne);
        }

        return lignes;
    }

    public static async Task<object?> ScalaireAsync(string connectionString, string sql, params (string Nom, object Valeur)[] parametres)
    {
        var lignes = await RequeteAsync(connectionString, sql, parametres);
        return Assert.Single(lignes)[0];
    }

    public static Guid Id() => Guid.NewGuid();

    public static string Unique(string prefixe) => $"{prefixe}-{Guid.NewGuid():N}";
}
