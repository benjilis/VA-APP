using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Migrations.Internal;

namespace ProjectManagement.Api.Data;

/// <summary>
/// La convention snake_case renomme aussi les colonnes de la table d'historique des migrations ;
/// on conserve ici les noms standard d'EF Core (<c>"MigrationId"</c>, <c>"ProductVersion"</c>) pour rester
/// compatible avec les outils et les requêtes habituelles sur <c>"__EFMigrationsHistory"</c>.
/// </summary>
#pragma warning disable EF1001 // NpgsqlHistoryRepository est une API interne du fournisseur ; aucune alternative publique.
internal sealed class HistoriqueMigrationsRepository(HistoryRepositoryDependencies dependencies)
    : NpgsqlHistoryRepository(dependencies)
{
    protected override void ConfigureTable(EntityTypeBuilder<HistoryRow> history)
    {
        base.ConfigureTable(history);
        history.Property(h => h.MigrationId).HasColumnName("MigrationId");
        history.Property(h => h.ProductVersion).HasColumnName("ProductVersion");
    }
}
#pragma warning restore EF1001
