using Testcontainers.PostgreSql;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>
/// Démarre un conteneur PostgreSQL 17 jetable et expose sa chaîne de connexion.
/// À partager entre les tests d'une classe via <c>IClassFixture&lt;PostgresFixture&gt;</c>.
/// </summary>
public sealed class PostgresFixture : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:17-alpine")
        .WithDatabase("planif_test")
        .WithUsername("planif")
        .WithPassword("planif_test")
        .Build();

    public string ConnectionString => _container.GetConnectionString();

    public Task InitializeAsync() => _container.StartAsync();

    public Task DisposeAsync() => _container.DisposeAsync().AsTask();
}
