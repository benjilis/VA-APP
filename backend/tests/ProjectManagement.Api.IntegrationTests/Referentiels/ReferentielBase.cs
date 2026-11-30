using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>
/// Socle des tests des référentiels (B1-C5, B1-C8) : hôte migré unique par classe, clients par rôle,
/// assertions ProblemDetails (§2.2) et lecture du JSON camelCase.
/// </summary>
public abstract class ReferentielBase(PostgresFixture postgres) : IClassFixture<PostgresFixture>, IAsyncLifetime
{
    public const string MessageInterdit = "Vous n'avez pas les droits pour cette action.";
    public const string MessageUtilise = "Cet élément est utilisé et ne peut pas être supprimé.";

    private static readonly JsonSerializerOptions OptionsJson = new(JsonSerializerDefaults.Web);

    protected string Cs => postgres.ConnectionString;

    protected ApiFactory Factory { get; private set; } = null!;

    public async Task InitializeAsync() => Factory = await Aide.DemarrerMigreeAsync(Cs);

    public async Task DisposeAsync() => await Factory.DisposeAsync();

    protected HttpClient Admin() => Factory.ClientAdmin();

    protected HttpClient Chef() => Factory.ClientChef(Guid.NewGuid());

    protected HttpClient Membre() => Factory.ClientMembre(Guid.NewGuid());

    protected HttpClient Anonyme() => Factory.CreateClient();

    protected static JsonContent Corps(object valeur) => JsonContent.Create(valeur, options: OptionsJson);

    protected static Task<HttpResponseMessage> PostAsync(HttpClient c, string url, object corps) => c.PostAsync(url, Corps(corps));

    protected static Task<HttpResponseMessage> PutAsync(HttpClient c, string url, object corps) => c.PutAsync(url, Corps(corps));

    protected static async Task<JsonElement> LireAsync(HttpResponseMessage reponse)
    {
        var texte = await reponse.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(texte);
        return doc.RootElement.Clone();
    }

    protected static Guid IdDe(JsonElement e) => Guid.Parse(e.GetProperty("id").GetString()!);

    protected static string Chaine(JsonElement e, string propriete) => e.GetProperty(propriete).GetString()!;

    protected static void AssertForme(JsonElement e, params string[] proprietes)
    {
        Assert.Equal(JsonValueKind.Object, e.ValueKind);
        var noms = e.EnumerateObject().Select(p => p.Name).Order(StringComparer.Ordinal).ToArray();
        Assert.Equal(proprietes.Order(StringComparer.Ordinal).ToArray(), noms);
    }

    protected static async Task<JsonElement> AssertProblemeAsync(HttpResponseMessage reponse, HttpStatusCode statut)
    {
        Assert.Equal(statut, reponse.StatusCode);
        Assert.Equal("application/problem+json", reponse.Content.Headers.ContentType?.MediaType);
        var corps = await LireAsync(reponse);
        Assert.Equal((int)statut, corps.GetProperty("status").GetInt32());
        return corps;
    }

    protected static async Task AssertInterditAsync(HttpResponseMessage reponse)
    {
        var p = await AssertProblemeAsync(reponse, HttpStatusCode.Forbidden);
        Assert.Equal(MessageInterdit, p.GetProperty("detail").GetString());
    }

    protected static async Task AssertConflitAsync(HttpResponseMessage reponse, string detail)
    {
        var p = await AssertProblemeAsync(reponse, HttpStatusCode.Conflict);
        Assert.Equal(detail, p.GetProperty("detail").GetString());
    }

    /// <summary>400 avec <c>errors</c> : le champ (nom JSON camelCase) porte au moins un message, éventuellement le message exact.</summary>
    protected static async Task AssertErreurChampAsync(HttpResponseMessage reponse, string champ, string? message = null)
    {
        var p = await AssertProblemeAsync(reponse, HttpStatusCode.BadRequest);
        var errors = p.GetProperty("errors");
        Assert.True(errors.TryGetProperty(champ, out var messages), $"errors ne contient pas le champ « {champ} » : {errors}");
        var liste = messages.EnumerateArray().Select(m => m.GetString()).ToList();
        Assert.NotEmpty(liste);
        if (message is not null) Assert.Contains(message, liste);
    }

    protected static async Task AssertNonTrouveAsync(HttpResponseMessage reponse) =>
        await AssertProblemeAsync(reponse, HttpStatusCode.NotFound);

    protected static void AssertNonConnecte(HttpResponseMessage reponse) =>
        Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);

    protected static void AssertLocation(HttpResponseMessage reponse, string route, Guid id)
    {
        var location = reponse.Headers.Location;
        Assert.NotNull(location);
        Assert.EndsWith($"{route}/{id}", location.ToString(), StringComparison.OrdinalIgnoreCase);
    }
}
