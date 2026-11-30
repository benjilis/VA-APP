using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>
/// Hôte de test de l'API branché sur la base du conteneur Testcontainers.
/// <paramref name="migrer"/> positionne <c>Database:MigrerAuDemarrage</c> ; <paramref name="environnement"/> vaut
/// <c>Testing</c> par défaut (jamais Development : la pile d'appels ne doit pas fuiter).
/// </summary>
public sealed class ApiFactory(string connectionString, bool migrer = false, string environnement = "Testing")
    : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environnement);
        builder.UseSetting("ConnectionStrings:Default", connectionString);
        builder.UseSetting("Database:MigrerAuDemarrage", migrer ? "true" : "false");
    }
}
