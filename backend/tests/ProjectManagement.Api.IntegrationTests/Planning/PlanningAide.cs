using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Planning;

/// <summary>
/// Préparation commune des tests du groupe L (§2.6) : paramètres (lundi-vendredi), personnes P1 (cheffe du projet A),
/// P2 (membre), P3, projets A (chef P1), B (autre chef : P3) et C (archivé). Données uniques par instance.
/// </summary>
internal sealed class Monde : IAsyncDisposable
{
    private readonly List<HttpClient> _clients = [];

    public required ApiFactory F { get; init; }
    public required Personne P1 { get; init; }
    public required Personne P2 { get; init; }
    public required Personne P3 { get; init; }
    public required Projet A { get; init; }
    public required Projet B { get; init; }
    public required Projet C { get; init; }

    public static async Task<Monde> CreerAsync(string connectionString)
    {
        var f = await Aide.DemarrerMigreeAsync(connectionString);
        using (var scope = f.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            if (await db.Parametres.FindAsync(Parametres.IdUnique) is null)
            {
                db.Parametres.Add(new Parametres { JoursOuvres = [1, 2, 3, 4, 5], HeuresParJourDefaut = 7.5m, TauxUtilisationCible = 80 });
                await db.SaveChangesAsync();
            }
        }

        var profil = await Graine.ProfilAsync(f);
        var p1 = Graine.NouvellePersonne(profil.Id);
        var p2 = Graine.NouvellePersonne(profil.Id);
        var p3 = Graine.NouvellePersonne(profil.Id);
        await Aide.SauverAsync(f, p1, p2, p3);

        var a = Graine.NouveauProjet();
        a.ChefDeProjetId = p1.Id;
        var b = Graine.NouveauProjet();
        b.ChefDeProjetId = p3.Id;
        var c = Graine.NouveauProjet();
        c.ChefDeProjetId = p1.Id;
        c.Statut = StatutProjet.Archive;
        await Aide.SauverAsync(f, a, b, c);

        return new Monde { F = f, P1 = p1, P2 = p2, P3 = p3, A = a, B = b, C = c };
    }

    public HttpClient Anonyme() => Suivre(F.CreateClient());

    public HttpClient Admin() => Suivre(F.ClientAdmin());

    public HttpClient Chef() => Suivre(F.ClientChef(P1.Id));

    public HttpClient Membre() => Suivre(F.ClientMembre(P2.Id));

    private HttpClient Suivre(HttpClient c)
    {
        _clients.Add(c);
        return c;
    }

    public async Task<Affectation> AffectationAsync(Projet projet, Personne personne, string debut = "2026-03-02", string fin = "2026-03-04", decimal heures = 4m)
    {
        var a = new Affectation
        {
            Id = Aide.Id(),
            PersonneId = personne.Id,
            ProjetId = projet.Id,
            DateDebut = Dates.D(debut),
            DateFin = Dates.D(fin),
            HeuresParJour = heures,
            Statut = StatutAffectation.Confirmee,
            Note = "",
        };
        await Aide.SauverAsync(F, a);
        return a;
    }

    public async Task<Conge> CongeAsync(Personne personne, string debut, string fin, StatutConge statut = StatutConge.EnAttente)
    {
        var c = new Conge
        {
            Id = Aide.Id(),
            PersonneId = personne.Id,
            Type = TypeConge.CongesPayes,
            DateDebut = Dates.D(debut),
            DateFin = Dates.D(fin),
            HeuresParJour = null,
            Statut = statut,
            Note = "",
            MotifRefus = statut == StatutConge.Refuse ? "Refusé" : null,
        };
        await Aide.SauverAsync(F, c);
        return c;
    }

    public async Task<SaisieTemps> SaisieAsync(Personne personne, Projet projet, string date, decimal heures, Guid? affectationId = null)
    {
        var s = new SaisieTemps
        {
            Id = Aide.Id(),
            PersonneId = personne.Id,
            ProjetId = projet.Id,
            AffectationId = affectationId,
            Date = Dates.D(date),
            Heures = heures,
        };
        await Aide.SauverAsync(F, s);
        return s;
    }

    public async ValueTask DisposeAsync()
    {
        foreach (var c in _clients) c.Dispose();
        await F.DisposeAsync();
    }
}

internal static class Dates
{
    public static DateOnly D(string iso) => DateOnly.ParseExact(iso, "yyyy-MM-dd");
}

internal static class HttpAide
{
    public static async Task<JsonElement> JsonAsync(this HttpResponseMessage r) =>
        await r.Content.ReadFromJsonAsync<JsonElement>();

    public static Task<HttpResponseMessage> PostAsync(this HttpClient c, string url, object corps) => c.PostAsJsonAsync(url, corps);

    public static Task<HttpResponseMessage> PutAsync(this HttpClient c, string url, object corps) => c.PutAsJsonAsync(url, corps);

    /// <summary>Statut attendu + corps ProblemDetails (application/problem+json) avec le même statut.</summary>
    public static async Task<JsonElement> AssertProblemeAsync(this HttpResponseMessage r, HttpStatusCode statut)
    {
        Assert.Equal(statut, r.StatusCode);
        Assert.Equal("application/problem+json", r.Content.Headers.ContentType?.MediaType);
        var json = await r.JsonAsync();
        Assert.Equal((int)statut, json.GetProperty("status").GetInt32());
        return json;
    }

    public static async Task AssertConflitAsync(this HttpResponseMessage r, string message)
    {
        var json = await r.AssertProblemeAsync(HttpStatusCode.Conflict);
        Assert.Equal(message, json.GetProperty("detail").GetString());
    }

    public static async Task AssertInterditAsync(this HttpResponseMessage r)
    {
        var json = await r.AssertProblemeAsync(HttpStatusCode.Forbidden);
        Assert.Equal(Droits.MessageInterdit, json.GetProperty("detail").GetString());
    }

    /// <summary>400 ProblemDetails dont le dictionnaire <c>errors</c> contient <paramref name="message"/> (le nom du champ n'est pas imposé).</summary>
    public static async Task AssertValidationAsync(this HttpResponseMessage r, string? message = null)
    {
        var json = await r.AssertProblemeAsync(HttpStatusCode.BadRequest);
        var errors = json.GetProperty("errors");
        Assert.Equal(JsonValueKind.Object, errors.ValueKind);
        if (message is null) return;
        var messages = errors.EnumerateObject().SelectMany(p => p.Value.EnumerateArray().Select(x => x.GetString())).ToList();
        Assert.Contains(message, messages);
    }

    public static void AssertLocation(this HttpResponseMessage r, string id)
    {
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.NotNull(r.Headers.Location);
        Assert.Contains(id, r.Headers.Location!.ToString());
    }

    public static List<string> Ids(this JsonElement liste) =>
        [.. liste.EnumerateArray().Select(e => e.GetProperty("id").GetString()!)];
}
