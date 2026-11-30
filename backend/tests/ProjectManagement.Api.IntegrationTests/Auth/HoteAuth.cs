using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Auth;

/// <summary>
/// Fabrique propre aux tests d'authentification (ApiFactory n'accepte pas de réglages supplémentaires) :
/// base migrée, environnement et réglages (<c>ComptesParDefaut:*</c>...) au choix.
/// </summary>
internal sealed class FabriqueAuth(string connectionString, string environnement, IReadOnlyDictionary<string, string> reglages)
    : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environnement);
        builder.UseSetting("ConnectionStrings:Default", connectionString);
        builder.UseSetting("Database:MigrerAuDemarrage", "true");
        // Les tests passent en HTTP (TestServer) : un cookie Secure ne serait pas renvoyé par le conteneur de cookies.
        builder.UseSetting("Auth:CookieSecurise", "false");
        foreach (var (cle, valeur) in reglages)
        {
            builder.UseSetting(cle, valeur);
        }
    }
}

/// <summary>Hôte d'API sur une base neuve (une base par test : « premier démarrage » et « dernier admin » exigent une base maîtrisée).</summary>
internal sealed class HoteAuth : IAsyncDisposable
{
    public const string IdentifiantAdmin = "admin";
    public const string MotDePasseAdmin = "MotDePasse-Admin-Initial-1";
    public const string MotDePasseValide = "MotDePasse-Valide-123";

    public required FabriqueAuth Factory { get; init; }

    public required string ConnectionString { get; init; }

    public static async Task<string> CreerBaseAsync(string connectionStringServeur)
    {
        var nom = "planif_auth_" + Guid.NewGuid().ToString("N");
        await using (var connexion = new NpgsqlConnection(connectionStringServeur))
        {
            await connexion.OpenAsync();
            await using var commande = new NpgsqlCommand($"CREATE DATABASE \"{nom}\"", connexion);
            await commande.ExecuteNonQueryAsync();
        }

        return new NpgsqlConnectionStringBuilder(connectionStringServeur) { Database = nom, Pooling = false }.ConnectionString;
    }

    public static Dictionary<string, string> ReglagesAdmin(string identifiant = IdentifiantAdmin, string motDePasse = MotDePasseAdmin) => new()
    {
        ["ComptesParDefaut:Admin:Identifiant"] = identifiant,
        ["ComptesParDefaut:Admin:MotDePasse"] = motDePasse,
    };

    /// <summary>Démarre l'API (migrations + compte par défaut) sur une base vide neuve.</summary>
    public static async Task<HoteAuth> DemarrerAsync(string connectionStringServeur)
    {
        var cs = await CreerBaseAsync(connectionStringServeur);
        return await DemarrerSurAsync(cs, "Testing", ReglagesAdmin());
    }

    public static async Task<HoteAuth> DemarrerSurAsync(string cs, string environnement, IReadOnlyDictionary<string, string> reglages)
    {
        var factory = new FabriqueAuth(cs, environnement, reglages);
        using var client = factory.CreateClient(); // force le démarrage de l'hôte
        await client.GetAsync("/api/health");
        return new HoteAuth { Factory = factory, ConnectionString = cs };
    }

    public HttpClient ClientCookie() => Factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });

    /// <summary>Client anonyme sans cookie.</summary>
    public HttpClient ClientAnonyme() => Factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });

    /// <summary>Identité de test (en-têtes X-Test-*), sans passer par la connexion.</summary>
    public HttpClient ClientTest(string role, Guid? personneId = null)
    {
        var client = ClientAnonyme();
        client.DefaultRequestHeaders.Add("X-Test-Role", role);
        if (personneId is not null) client.DefaultRequestHeaders.Add("X-Test-Personne", personneId.Value.ToString());
        return client;
    }

    public HttpClient ClientAdminTest() => ClientTest("admin");

    public async Task<Personne> CreerPersonneAsync()
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profil = new Profil { Id = Aide.Id(), Nom = Aide.Unique("profil"), CompetenceIds = [] };
        var personne = Graine.NouvellePersonne(profil.Id);
        db.AddRange(profil, personne);
        await db.SaveChangesAsync();
        return personne;
    }

    public Compte LireCompte(string identifiant)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return db.Comptes.AsEnumerable().Single(c => string.Equals(c.Identifiant, identifiant, StringComparison.OrdinalIgnoreCase));
    }

    public Compte LireCompte(Guid id)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return db.Comptes.Single(c => c.Id == id);
    }

    /// <summary>Crée un compte via l'API (admin de test) et renvoie son id, son identifiant et son mot de passe.</summary>
    public async Task<(Guid Id, string Identifiant, string MotDePasse)> CreerCompteAsync(string role = "membre", Guid? personneId = null, string? identifiant = null)
    {
        identifiant ??= Aide.Unique("u");
        using var admin = ClientAdminTest();
        var reponse = await admin.PostAsJsonAsync("/api/comptes", new { identifiant, motDePasse = MotDePasseValide, role, personneId });
        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        using var json = await Json.LireAsync(reponse);
        return (json.RootElement.GetProperty("id").GetGuid(), identifiant, MotDePasseValide);
    }

    /// <summary>Connexion réelle (cookie) ; si le compte doit changer son mot de passe, le change aussitôt.</summary>
    public async Task<HttpClient> ClientConnecteAsync(string identifiant, string motDePasse)
    {
        var client = ClientCookie();
        var reponse = await AuthAide.ConnecterAsync(client, identifiant, motDePasse);
        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        using var json = await Json.LireAsync(reponse);
        if (json.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean())
        {
            var changement = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = motDePasse, nouveau = "Autre-MotDePasse-456" });
            Assert.Equal(HttpStatusCode.NoContent, changement.StatusCode);
        }

        return client;
    }

    public async ValueTask DisposeAsync() => await Factory.DisposeAsync();
}

internal static class AuthAide
{
    public static Task<HttpResponseMessage> ConnecterAsync(HttpClient client, string identifiant, string motDePasse) =>
        client.PostAsJsonAsync("/api/auth/connexion", new { identifiant, motDePasse });

    public static void AssertProblemJson(HttpResponseMessage reponse, HttpStatusCode statut)
    {
        Assert.Equal(statut, reponse.StatusCode);
        Assert.Equal("application/problem+json", reponse.Content.Headers.ContentType?.MediaType);
    }

    /// <summary>Le corps (detail ou errors) contient le message exact.</summary>
    public static async Task AssertMessageAsync(HttpResponseMessage reponse, string message)
    {
        using var json = await Json.LireAsync(reponse);
        Assert.Contains(message, json.RootElement.ToString());
    }

    public static string? CookieSession(HttpResponseMessage reponse) =>
        reponse.Headers.TryGetValues("Set-Cookie", out var valeurs)
            ? valeurs.FirstOrDefault(v => v.StartsWith("planif.session=", StringComparison.Ordinal))
            : null;
}

internal static class Json
{
    public static async Task<JsonDocument> LireAsync(HttpResponseMessage reponse) =>
        JsonDocument.Parse(await reponse.Content.ReadAsStringAsync());
}
