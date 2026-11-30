using System.Linq.Expressions;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Projets;

/// <summary>
/// Socle des tests B1-C6 / B1-C8 du groupe P (§2.5). Prépare par test : Camille (P1, chef de projet), un autre chef (P2),
/// un membre, le projet A (chef = P1) et le projet B (chef = P2). Les corps de requête sont des dictionnaires camelCase.
/// </summary>
public abstract class BaseProjetsTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>, IAsyncLifetime
{
    protected const string MessageInterdit = "Vous n'avez pas les droits pour cette action.";
    protected const string MessageDates = "La date de fin doit être postérieure ou égale à la date de début.";
    protected const string MessageBoucle = "Cette dépendance créerait une boucle.";
    protected const string MessageUtilise = "Cet élément est utilisé et ne peut pas être supprimé.";
    protected const string ProblemJson = "application/problem+json";

    /// <summary>Un lundi (2026-01-05).</summary>
    protected static readonly DateOnly Lundi = new(2026, 1, 5);

    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);
    private readonly List<HttpClient> _clients = [];

    protected ApiFactory F { get; private set; } = null!;
    protected Personne P1 { get; private set; } = null!;
    protected Personne P2 { get; private set; } = null!;
    protected Personne PMembre { get; private set; } = null!;
    protected Projet A { get; private set; } = null!;
    protected Projet B { get; private set; } = null!;

    public async Task InitializeAsync()
    {
        F = await Aide.DemarrerMigreeAsync(postgres.ConnectionString);
        var profil = await Graine.ProfilAsync(F);
        P1 = Graine.NouvellePersonne(profil.Id);
        P1.Nom = Aide.Unique("Camille");
        P2 = Graine.NouvellePersonne(profil.Id);
        PMembre = Graine.NouvellePersonne(profil.Id);
        await Aide.SauverAsync(F, P1, P2, PMembre);
        A = Graine.NouveauProjet();
        A.ChefDeProjetId = P1.Id;
        B = Graine.NouveauProjet();
        B.ChefDeProjetId = P2.Id;
        await Aide.SauverAsync(F, A, B);
    }

    public async Task DisposeAsync()
    {
        foreach (var c in _clients) c.Dispose();
        await F.DisposeAsync();
    }

    private HttpClient Suivre(HttpClient c)
    {
        _clients.Add(c);
        return c;
    }

    protected HttpClient Admin() => Suivre(F.ClientAdmin());
    protected HttpClient Chef() => Suivre(F.ClientChef(P1.Id));
    protected HttpClient Membre() => Suivre(F.ClientMembre(PMembre.Id));
    protected HttpClient Anonyme() => Suivre(F.CreateClient());

    // ---------- HTTP / JSON ----------
    protected static StringContent Corps(object? o) => new(JsonSerializer.Serialize(o, Options), Encoding.UTF8, "application/json");
    protected static Task<HttpResponseMessage> Post(HttpClient c, string url, object? o) => c.PostAsync(url, Corps(o));
    protected static Task<HttpResponseMessage> Put(HttpClient c, string url, object? o) => c.PutAsync(url, Corps(o));

    protected static async Task<JsonElement> Json(HttpResponseMessage r)
    {
        var texte = await r.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(texte);
        return doc.RootElement.Clone();
    }

    protected static async Task<List<JsonElement>> Liste(HttpClient c, string url)
    {
        var r = await c.GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(JsonValueKind.Array, json.ValueKind);
        return [.. json.EnumerateArray()];
    }

    protected static bool ContientId(IEnumerable<JsonElement> liste, Guid id) =>
        liste.Any(e => e.GetProperty("id").GetString() == id.ToString());

    protected static async Task AssertProblemAsync(HttpResponseMessage r, HttpStatusCode code, string? detail = null)
    {
        Assert.Equal(code, r.StatusCode);
        Assert.Equal(ProblemJson, r.Content.Headers.ContentType?.MediaType);
        var json = await Json(r);
        Assert.Equal((int)code, json.GetProperty("status").GetInt32());
        if (detail is not null) Assert.Equal(detail, json.GetProperty("detail").GetString());
    }

    protected static Task AssertInterditAsync(HttpResponseMessage r) =>
        AssertProblemAsync(r, HttpStatusCode.Forbidden, MessageInterdit);

    protected static Task AssertConflitAsync(HttpResponseMessage r, string message) =>
        AssertProblemAsync(r, HttpStatusCode.Conflict, message);

    /// <summary>400 ProblemDetails avec dictionnaire <c>errors</c> ; si <paramref name="message"/> est donné, il y figure.</summary>
    protected static async Task AssertValidationAsync(HttpResponseMessage r, string? message = null)
    {
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.Equal(ProblemJson, r.Content.Headers.ContentType?.MediaType);
        var json = await Json(r);
        Assert.Equal(400, json.GetProperty("status").GetInt32());
        var erreurs = json.GetProperty("errors");
        Assert.Equal(JsonValueKind.Object, erreurs.ValueKind);
        if (message is null) return;
        var messages = erreurs.EnumerateObject().SelectMany(p => p.Value.EnumerateArray().Select(m => m.GetString()));
        Assert.Contains(message, messages);
    }

    protected static async Task AssertCreeAsync(HttpResponseMessage r, string racine)
    {
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var json = await Json(r);
        var id = json.GetProperty("id").GetString();
        Assert.NotNull(r.Headers.Location);
        Assert.EndsWith($"{racine}/{id}", r.Headers.Location!.ToString(), StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>404 ProblemDetails sur GET, PUT et DELETE d'un id inconnu.</summary>
    protected async Task Verifier404Async(string racine, Guid idExistant, Func<Guid, object> corpsPourId)
    {
        var c = Admin();
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"{racine}/{idExistant}")).StatusCode); // la route existe
        var inconnu = Guid.NewGuid();
        await AssertProblemAsync(await c.GetAsync($"{racine}/{inconnu}"), HttpStatusCode.NotFound);
        await AssertProblemAsync(await Put(c, $"{racine}/{inconnu}", corpsPourId(inconnu)), HttpStatusCode.NotFound);
        await AssertProblemAsync(await c.DeleteAsync($"{racine}/{inconnu}"), HttpStatusCode.NotFound);
    }

    /// <summary>401 sans connexion sur les cinq verbes.</summary>
    protected async Task Verifier401Async(string racine, Guid idExistant, object corps)
    {
        var c = Anonyme();
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync(racine)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync($"{racine}/{idExistant}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Post(c, racine, corps)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Put(c, $"{racine}/{idExistant}", corps)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.DeleteAsync($"{racine}/{idExistant}")).StatusCode);
    }

    // ---------- Base de données ----------
    protected async Task<List<T>> RelireAsync<T>(Expression<Func<T, bool>> filtre) where T : class
    {
        using var scope = F.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Set<T>().AsNoTracking().Where(filtre).ToListAsync();
    }

    protected async Task<Phase> SemerPhaseAsync(Guid projetId)
    {
        var p = new Phase { Id = Aide.Id(), ProjetId = projetId, Nom = Aide.Unique("phase"), DateDebut = Lundi, DateFin = Lundi.AddDays(30), Couleur = "#388e3c", BudgetHeures = null };
        await Aide.SauverAsync(F, p);
        return p;
    }

    protected async Task<Jalon> SemerJalonAsync(Guid projetId)
    {
        var j = new Jalon { Id = Aide.Id(), ProjetId = projetId, Nom = Aide.Unique("jalon"), Date = Lundi.AddDays(10), Statut = StatutJalon.AVenir };
        await Aide.SauverAsync(F, j);
        return j;
    }

    protected async Task<Tache> SemerTacheAsync(Guid projetId, Guid? phaseId = null, params Guid[] predecesseurs)
    {
        var t = new Tache
        {
            Id = Aide.Id(),
            ProjetId = projetId,
            PhaseId = phaseId,
            Nom = Aide.Unique("tache"),
            DateDebut = Lundi,
            DateFin = Lundi.AddDays(5),
            HeuresEstimees = 8m,
            Statut = StatutTache.AFaire,
            PredecesseurIds = [.. predecesseurs],
        };
        await Aide.SauverAsync(F, t);
        return t;
    }

    protected async Task<Baseline> SemerBaselineAsync(Guid projetId)
    {
        var b = new Baseline
        {
            Id = Aide.Id(),
            ProjetId = projetId,
            DateCreation = Lundi,
            Projet = new BaselineProjet { DateDebut = Lundi, DateFin = Lundi.AddDays(60), Heures = 120m },
            Phases = [new BaselinePhase { PhaseId = Aide.Id(), Nom = "Cadrage", DateDebut = Lundi, DateFin = Lundi.AddDays(10), Heures = 40m }],
            Taches = [new BaselineTache { TacheId = Aide.Id(), Nom = "Atelier", DateDebut = Lundi, DateFin = Lundi.AddDays(2), Heures = 12.5m }],
        };
        await Aide.SauverAsync(F, b);
        return b;
    }

    protected async Task<RapportHebdo> SemerRapportAsync(Guid projetId, DateOnly semaine)
    {
        var r = new RapportHebdo { Id = Aide.Id(), ProjetId = projetId, Semaine = semaine, Risques = "risque initial", Actions = "action initiale" };
        await Aide.SauverAsync(F, r);
        return r;
    }

    protected async Task<ModeleProjet> SemerModeleAsync(string? nom = null)
    {
        var m = new ModeleProjet { Id = Aide.Id(), Nom = nom ?? Aide.Unique("modele"), Description = "desc", DureeJours = 30 };
        await Aide.SauverAsync(F, m);
        return m;
    }

    // ---------- Corps de requête ----------
    protected static Dictionary<string, object?> CorpsProjet(string? nom = null, Guid? id = null, Guid? chef = null) => new()
    {
        ["id"] = id ?? Guid.NewGuid(),
        ["nom"] = nom ?? Aide.Unique("projet"),
        ["client"] = "Client",
        ["couleur"] = "#1976d2",
        ["chefDeProjetId"] = chef,
        ["statut"] = "provisoire",
        ["dateDebut"] = "2026-01-05",
        ["dateFin"] = "2026-06-30",
        ["typeBudget"] = "heures",
        ["budget"] = 100,
        ["facturable"] = true,
        ["description"] = "Description",
    };

    protected static Dictionary<string, object?> CorpsPhase(Guid projetId, Guid? id = null) => new()
    {
        ["id"] = id ?? Guid.NewGuid(),
        ["projetId"] = projetId,
        ["nom"] = Aide.Unique("phase"),
        ["dateDebut"] = "2026-01-05",
        ["dateFin"] = "2026-02-05",
        ["couleur"] = "#388e3c",
        ["budgetHeures"] = 40.5,
    };

    protected static Dictionary<string, object?> CorpsJalon(Guid projetId, Guid? id = null) => new()
    {
        ["id"] = id ?? Guid.NewGuid(),
        ["projetId"] = projetId,
        ["nom"] = Aide.Unique("jalon"),
        ["date"] = "2026-02-02",
        ["statut"] = "a_venir",
    };

    protected static Dictionary<string, object?> CorpsTache(Guid projetId, Guid? id = null, IEnumerable<Guid>? predecesseurs = null, Guid? phaseId = null) => new()
    {
        ["id"] = id ?? Guid.NewGuid(),
        ["projetId"] = projetId,
        ["phaseId"] = phaseId,
        ["nom"] = Aide.Unique("tache"),
        ["personneId"] = null,
        ["dateDebut"] = "2026-01-05",
        ["dateFin"] = "2026-01-16",
        ["heuresEstimees"] = 16,
        ["statut"] = "a_faire",
        ["predecesseurIds"] = (predecesseurs ?? []).ToArray(),
    };

    protected static Dictionary<string, object?> CorpsBaseline(Guid projetId, Guid? id = null) => new()
    {
        ["id"] = id ?? Guid.NewGuid(),
        ["projetId"] = projetId,
        ["dateCreation"] = "2026-01-10",
        ["projet"] = new { dateDebut = "2026-01-05", dateFin = "2026-06-30", heures = 250.5 },
        ["phases"] = new[] { new { phaseId = Guid.NewGuid(), nom = "Cadrage", dateDebut = "2026-01-05", dateFin = "2026-01-30", heures = 40 } },
        ["taches"] = new[] { new { tacheId = Guid.NewGuid(), nom = "Atelier", dateDebut = "2026-01-05", dateFin = "2026-01-07", heures = 12.5 } },
    };

    protected static Dictionary<string, object?> CorpsRapport(Guid projetId, string semaine = "2026-01-05", Guid? id = null) => new()
    {
        ["id"] = id ?? Guid.NewGuid(),
        ["projetId"] = projetId,
        ["semaine"] = semaine,
        ["risques"] = "Retard fournisseur",
        ["actions"] = "Relancer le fournisseur",
    };

    protected static Dictionary<string, object?> CorpsModele(string? nom = null, Guid? id = null) => new()
    {
        ["id"] = id ?? Guid.NewGuid(),
        ["nom"] = nom ?? Aide.Unique("modele"),
        ["description"] = "Modèle de test",
        ["dureeJours"] = 45,
        ["phases"] = new[] { new { cle = "ph1", nom = "Cadrage", couleur = "#1976d2", decalageJours = 0, dureeJours = 10, budgetHeures = (decimal?)20.5m } },
        ["jalons"] = new[] { new { nom = "Go", decalageJours = 10 } },
        ["taches"] = new[] { new { cle = "t1", nom = "Atelier", phaseCle = (string?)"ph1", decalageJours = 0, dureeJours = 3, heuresEstimees = 12.5m, predecesseurCles = Array.Empty<string>() } },
    };
}
