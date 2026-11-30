using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>B0-C2 : plus de SQLite ; la chaîne de connexion vient de ConnectionStrings:Default, surchargeable par variable d'environnement.</summary>
public sealed class ConfigurationTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private static string RacineBackend()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "ProjectManagement.slnx")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new InvalidOperationException("ProjectManagement.slnx introuvable");
    }

    [Fact]
    public void B0_C2_Assembly_de_l_API_ne_reference_pas_Sqlite()
    {
        var references = typeof(Program).Assembly.GetReferencedAssemblies().Select(a => a.Name ?? "").ToList();
        Assert.DoesNotContain(references, n => n.Contains("Sqlite", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(
            AppDomain.CurrentDomain.GetAssemblies().Select(a => a.GetName().Name ?? ""),
            n => n.Contains("Sqlite", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void B0_C2_Assembly_de_l_API_utilise_Npgsql()
    {
        var references = typeof(Program).Assembly.GetReferencedAssemblies().Select(a => a.Name ?? "").ToList();
        Assert.Contains("Npgsql.EntityFrameworkCore.PostgreSQL", references);
    }

    [Fact]
    public void B0_C2_Aucune_reference_ni_fichier_Sqlite_dans_les_sources()
    {
        var racine = RacineBackend();
        var csproj = File.ReadAllText(Path.Combine(racine, "src", "ProjectManagement.Api", "ProjectManagement.Api.csproj"));
        Assert.DoesNotContain("Sqlite", csproj, StringComparison.OrdinalIgnoreCase);

        var src = Path.Combine(racine, "src");
        var fichiersDb = Directory.EnumerateFiles(src, "*.db", SearchOption.AllDirectories)
            .Where(p => !p.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}") && !p.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}"));
        Assert.Empty(fichiersDb);

        var sourcesCs = Directory.EnumerateFiles(src, "*.cs", SearchOption.AllDirectories)
            .Where(p => !p.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}") && !p.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}"));
        Assert.DoesNotContain(sourcesCs, p => File.ReadAllText(p).Contains("UseSqlite", StringComparison.Ordinal));
    }

    [Fact]
    public void B0_C2_La_connexion_par_defaut_est_lue_dans_ConnectionStrings_Default()
    {
        using var f = new ApiFactory(postgres.ConnectionString);
        using var _ = f.CreateClient();
        var configuration = f.Services.GetRequiredService<IConfiguration>();
        Assert.Equal(postgres.ConnectionString, configuration.GetConnectionString("Default"));
    }

    private sealed class FabriqueSansSurcharge : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseEnvironment("Testing");
    }

    [Fact]
    public async Task B0_C2_La_variable_d_environnement_ConnectionStrings__Default_surcharge_la_configuration()
    {
        // La valeur est la vraie chaîne du conteneur : elle ne perturbe pas les tests exécutés en parallèle.
        const string nomVariable = "ConnectionStrings__Default";
        var ancienne = Environment.GetEnvironmentVariable(nomVariable);
        Environment.SetEnvironmentVariable(nomVariable, postgres.ConnectionString);
        try
        {
            await using var f = new FabriqueSansSurcharge();
            using var client = f.CreateClient();
            var configuration = f.Services.GetRequiredService<IConfiguration>();
            Assert.Equal(postgres.ConnectionString, configuration.GetConnectionString("Default"));

            var reponse = await client.GetAsync("/api/health");
            Assert.Equal(System.Net.HttpStatusCode.OK, reponse.StatusCode);
        }
        finally
        {
            Environment.SetEnvironmentVariable(nomVariable, ancienne);
        }
    }
}
