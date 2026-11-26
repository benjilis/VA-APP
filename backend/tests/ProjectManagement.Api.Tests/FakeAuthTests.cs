using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ProjectManagement.Api.Tests;

public sealed class FakeAuthTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private sealed record Me(string ObjectId, string TenantId, string Name, string Email, List<string> Roles);

    [Fact]
    public async Task Me_sans_entete_retourne_utilisateur_par_defaut()
    {
        var me = await factory.CreateClient().GetFromJsonAsync<Me>("/api/me");

        Assert.Equal("Alice Admin", me!.Name);
        Assert.Contains("Admin", me.Roles);
    }

    [Fact]
    public async Task Me_avec_entete_retourne_utilisateur_choisi()
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Fake-User", "aaaaaaaa-0000-0000-0000-000000000002");

        var me = await client.GetFromJsonAsync<Me>("/api/me");

        Assert.Equal("Bob Membre", me!.Name);
    }

    [Fact]
    public async Task Me_avec_utilisateur_inconnu_retourne_401()
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Fake-User", "inconnu");

        var response = await client.GetAsync("/api/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
