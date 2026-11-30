using System.Net;
using System.Net.Sockets;
using System.Text.Json;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>B0-C7 (santé) et B0-C8 (erreurs ProblemDetails).</summary>
public sealed class SanteEtErreursTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private const string ProblemJson = "application/problem+json";

    /// <summary>Port local libre puis refermé : aucune base n'y écoute.</summary>
    private static string ChaineVersPortFerme()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return $"Host=127.0.0.1;Port={port};Database=planif_test;Username=planif;Password=x;Timeout=3;Command Timeout=3;Pooling=false";
    }

    [Fact]
    public async Task B0_C7_Health_base_joignable_200_status_ok_base_ok()
    {
        await using var f = await Aide.DemarrerMigreeAsync(postgres.ConnectionString);
        using var client = f.CreateClient();

        var reponse = await client.GetAsync("/api/health");

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        Assert.Equal("application/json", reponse.Content.Headers.ContentType?.MediaType);
        using var json = JsonDocument.Parse(await reponse.Content.ReadAsStringAsync());
        Assert.Equal("ok", json.RootElement.GetProperty("status").GetString());
        Assert.Equal("ok", json.RootElement.GetProperty("base").GetString());
    }

    [Fact]
    public async Task B0_C7_Health_est_anonyme()
    {
        await using var f = new ApiFactory(postgres.ConnectionString);
        using var client = f.CreateClient();
        var reponse = await client.GetAsync("/api/health");
        Assert.NotEqual(HttpStatusCode.Unauthorized, reponse.StatusCode);
        Assert.NotEqual(HttpStatusCode.Forbidden, reponse.StatusCode);
    }

    [Fact]
    public async Task B0_C7_Health_base_injoignable_503_status_degrade_base_injoignable()
    {
        await using var f = new ApiFactory(ChaineVersPortFerme());
        using var client = f.CreateClient();

        var reponse = await client.GetAsync("/api/health");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, reponse.StatusCode);
        using var json = JsonDocument.Parse(await reponse.Content.ReadAsStringAsync());
        Assert.Equal("degrade", json.RootElement.GetProperty("status").GetString());
        Assert.Equal("injoignable", json.RootElement.GetProperty("base").GetString());
    }

    [Fact]
    public async Task B0_C8_Route_api_inconnue_404_ProblemDetails()
    {
        await using var f = new ApiFactory(postgres.ConnectionString);
        using var client = f.CreateClient();

        var reponse = await client.GetAsync("/api/inexistante");

        Assert.Equal(HttpStatusCode.NotFound, reponse.StatusCode);
        Assert.Equal(ProblemJson, reponse.Content.Headers.ContentType?.MediaType);
        using var json = JsonDocument.Parse(await reponse.Content.ReadAsStringAsync());
        Assert.Equal(404, json.RootElement.GetProperty("status").GetInt32());
    }

    [Fact]
    public async Task B0_C8_Sous_route_api_inconnue_404_ProblemDetails()
    {
        await using var f = new ApiFactory(postgres.ConnectionString);
        using var client = f.CreateClient();

        var reponse = await client.PostAsync("/api/projets/inexistant/truc", content: null);

        Assert.Equal(HttpStatusCode.NotFound, reponse.StatusCode);
        Assert.Equal(ProblemJson, reponse.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task B0_C8_Exception_non_geree_500_ProblemDetails_sans_pile()
    {
        await using var f = new ApiFactory(postgres.ConnectionString);
        using var client = f.CreateClient();

        var reponse = await client.GetAsync("/api/test/erreur");

        Assert.Equal(HttpStatusCode.InternalServerError, reponse.StatusCode);
        Assert.Equal(ProblemJson, reponse.Content.Headers.ContentType?.MediaType);
        var corps = await reponse.Content.ReadAsStringAsync();
        using var json = JsonDocument.Parse(corps);
        Assert.Equal(500, json.RootElement.GetProperty("status").GetInt32());
        Assert.False(json.RootElement.TryGetProperty("stackTrace", out _));
        Assert.False(json.RootElement.TryGetProperty("exception", out _));
        Assert.DoesNotContain("   at ", corps);
        Assert.DoesNotContain(".cs:line", corps);
        Assert.DoesNotContain("System.", corps);
        Assert.DoesNotContain("ProjectManagement.Api", corps);
    }

    [Fact]
    public async Task B0_C8_Endpoint_de_test_absent_hors_environnement_Testing()
    {
        await using var f = new ApiFactory(postgres.ConnectionString, environnement: "Production");
        using var client = f.CreateClient();

        var reponse = await client.GetAsync("/api/test/erreur");

        Assert.Equal(HttpStatusCode.NotFound, reponse.StatusCode);
    }

    [Fact]
    public async Task B0_C8_Production_route_inconnue_404_ProblemDetails_sans_pile()
    {
        await using var f = new ApiFactory(postgres.ConnectionString, environnement: "Production");
        using var client = f.CreateClient();

        var reponse = await client.GetAsync("/api/inexistante");

        Assert.Equal(HttpStatusCode.NotFound, reponse.StatusCode);
        Assert.Equal(ProblemJson, reponse.Content.Headers.ContentType?.MediaType);
        Assert.DoesNotContain("   at ", await reponse.Content.ReadAsStringAsync());
    }
}
