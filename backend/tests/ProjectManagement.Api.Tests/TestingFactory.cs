using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ProjectManagement.Api.Tests;

/// <summary>
/// Fabrique des tests unitaires : environnement « Testing », pour ne jamais lire appsettings.Development.json
/// (qui pointe vers la base de dev et applique les migrations au démarrage). Ces tests n'ont pas besoin de base.
/// </summary>
public sealed class TestingFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseEnvironment("Testing");
}
