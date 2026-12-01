using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.IntegrationTests.Auth;

namespace ProjectManagement.Api.IntegrationTests.Securite;

/// <summary>Horloge pilotable (le cookie, le limiteur et les comptes lisent le même <see cref="TimeProvider"/>).</summary>
internal sealed class HorlogeTest : TimeProvider
{
    private DateTimeOffset _maintenant = DateTimeOffset.UtcNow;

    public override DateTimeOffset GetUtcNow() => _maintenant;

    public void Avancer(TimeSpan duree) => _maintenant += duree;
}

/// <summary>Journal en mémoire : messages formatés, niveau et catégorie.</summary>
internal sealed class JournalTest : ILoggerProvider
{
    private readonly List<(LogLevel Niveau, string Categorie, string Message)> _lignes = [];

    public IReadOnlyList<(LogLevel Niveau, string Categorie, string Message)> Lignes
    {
        get
        {
            lock (_lignes) return [.. _lignes];
        }
    }

    public ILogger CreateLogger(string categorie) => new Enregistreur(this, categorie);

    public void Dispose()
    {
    }

    private sealed class Enregistreur(JournalTest parent, string categorie) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            lock (parent._lignes) parent._lignes.Add((logLevel, categorie, formatter(state, exception)));
        }
    }
}

/// <summary>
/// Hôte d'API propre aux tests de sécurité : base neuve, réglages en mémoire (prioritaires sur les fichiers appsettings),
/// horloge pilotable, journal capturé et adresse distante simulée (TestServer n'en fournit aucune).
/// </summary>
internal sealed class FabriqueSecurite(string connectionString, string environnement, IReadOnlyDictionary<string, string?> reglages, string? ipDistante)
    : WebApplicationFactory<Program>
{
    public HorlogeTest Horloge { get; } = new();

    public JournalTest Journal { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environnement);
        var valeurs = new Dictionary<string, string?>
        {
            ["ConnectionStrings:Default"] = connectionString,
            ["Database:MigrerAuDemarrage"] = "true",
            ["Auth:CookieSecurise"] = "false",
            ["ComptesParDefaut:Admin:Identifiant"] = HoteAuth.IdentifiantAdmin,
            ["ComptesParDefaut:Admin:MotDePasse"] = HoteAuth.MotDePasseAdmin,
        };
        foreach (var (cle, valeur) in reglages) valeurs[cle] = valeur;
        foreach (var (cle, valeur) in valeurs) builder.UseSetting(cle, valeur);
        builder.ConfigureLogging(l => l.AddProvider(Journal));
        builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Horloge);
            if (ipDistante is not null) services.AddSingleton<IStartupFilter>(new FiltreIp(ipDistante));
        });
    }

    private sealed class FiltreIp(string ip) : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> suivant) => app =>
        {
            app.Use(async (contexte, next) =>
            {
                contexte.Connection.RemoteIpAddress = IPAddress.Parse(ip);
                await next();
            });
            suivant(app);
        };
    }
}

internal sealed class HoteSecurite : IAsyncDisposable
{
    public const string MotDePasse = "MotDePasse-Valide-123";

    public required FabriqueSecurite Factory { get; init; }

    public JournalTest Journal => Factory.Journal;

    public HorlogeTest Horloge => Factory.Horloge;

    /// <summary>Démarre l'API sur une base neuve. Par défaut : Testing, limite par IP très haute, IP distante 10.1.2.3 (proxy privé).</summary>
    public static async Task<HoteSecurite> DemarrerAsync(string serveur, Dictionary<string, string?>? reglages = null,
        string environnement = "Testing", string? ipDistante = "10.1.2.3", bool ipHaute = true)
    {
        var cs = await HoteAuth.CreerBaseAsync(serveur);
        var tous = new Dictionary<string, string?>();
        if (ipHaute) tous["Securite:ConnexionsParMinuteParIp"] = "100000";
        if (reglages is not null)
        {
            foreach (var (k, v) in reglages) tous[k] = v;
        }

        var factory = new FabriqueSecurite(cs, environnement, tous, ipDistante);
        using var client = factory.CreateClient();
        await client.GetAsync("/api/health");
        return new HoteSecurite { Factory = factory };
    }

    public HttpClient ClientCookie() => Factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });

    public HttpClient ClientTest(string role, Guid? personneId = null)
    {
        var client = Factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
        client.DefaultRequestHeaders.Add("X-Test-Role", role);
        if (personneId is not null) client.DefaultRequestHeaders.Add("X-Test-Personne", personneId.Value.ToString());
        return client;
    }

    public async Task SauverAsync(params object[] entites)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.AddRange(entites);
        await db.SaveChangesAsync();
    }

    public async Task<Personne> PersonneAsync()
    {
        var profil = new Profil { Id = Aide.Id(), Nom = Aide.Unique("profil"), CompetenceIds = [] };
        var personne = Graine.NouvellePersonne(profil.Id);
        await SauverAsync(profil, personne);
        return personne;
    }

    public async Task<Projet> ProjetAsync(Guid? chefId = null)
    {
        var projet = Graine.NouveauProjet();
        projet.ChefDeProjetId = chefId;
        await SauverAsync(projet);
        return projet;
    }

    public T Lire<T>(Func<AppDbContext, T> lecture)
    {
        using var scope = Factory.Services.CreateScope();
        return lecture(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    public Compte LireCompte(Guid id) => Lire(db => db.Comptes.AsEnumerable().Single(c => c.Id == id));

    /// <summary>Crée un compte (admin de test) et renvoie un client cookie connecté.</summary>
    public async Task<(Guid Id, string Identifiant, HttpClient Client)> CompteConnecteAsync(string role = "membre", Guid? personneId = null)
    {
        var identifiant = Aide.Unique("u");
        using var admin = ClientTest("admin");
        var creation = await admin.PostAsJsonAsync("/api/comptes", new { identifiant, motDePasse = MotDePasse, role, personneId });
        Assert.Equal(HttpStatusCode.Created, creation.StatusCode);
        var json = await creation.LireJsonAsync();
        var client = ClientCookie();
        var reponse = await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant, motDePasse = MotDePasse });
        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        return (json.GetProperty("id").GetGuid(), identifiant, client);
    }

    public async ValueTask DisposeAsync() => await Factory.DisposeAsync();
}

internal static class JsonAide
{
    public static async Task<JsonElement> LireJsonAsync(this HttpResponseMessage reponse) =>
        JsonDocument.Parse(await reponse.Content.ReadAsStringAsync()).RootElement.Clone();

    public static async Task<string> LireTexteAsync(this HttpResponseMessage reponse) => await reponse.Content.ReadAsStringAsync();
}
