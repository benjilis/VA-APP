using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectManagement.Api.Data;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>B0-C3 : conventions du schéma (§1.2 / §1.3), vérifiées dans information_schema et pg_catalog.</summary>
public sealed class SchemaTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private static readonly string[] TablesAttendues =
    [
        "competences", "profils", "profil_competences", "equipes", "lieux", "jours_feries", "personnes",
        "personne_competences", "projets", "phases", "jalons", "taches", "tache_dependances", "baselines",
        "rapports_hebdo", "affectations", "conges", "saisies_temps", "modeles_projet", "parametres",
    ];

    private sealed record Colonne(string Table, string Nom, string Type, string Udt, int? Precision, int? Echelle, int? Longueur);

    private async Task<Dictionary<string, Colonne>> ColonnesAsync()
    {
        await using var f = await Aide.DemarrerMigreeAsync(postgres.ConnectionString);
        var lignes = await Aide.RequeteAsync(
            postgres.ConnectionString,
            "select table_name, column_name, data_type, udt_name, numeric_precision, numeric_scale, character_maximum_length from information_schema.columns where table_schema = 'public'");
        return lignes.ToDictionary(
            l => $"{l[0]}.{l[1]}",
            l => new Colonne((string)l[0]!, (string)l[1]!, (string)l[2]!, (string)l[3]!, (int?)l[4], (int?)l[5], (int?)l[6]));
    }

    [Fact]
    public async Task B0_C3_Toutes_les_tables_du_contrat_existent()
    {
        await using var f = await Aide.DemarrerMigreeAsync(postgres.ConnectionString);
        var lignes = await Aide.RequeteAsync(postgres.ConnectionString, "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'");
        var presentes = lignes.Select(l => (string)l[0]!).ToHashSet();
        foreach (var table in TablesAttendues)
        {
            Assert.Contains(table, presentes);
        }
    }

    [Fact]
    public async Task B0_C3_Tous_les_noms_sont_en_snake_case()
    {
        var colonnes = await ColonnesAsync();
        var regle = new System.Text.RegularExpressions.Regex("^[a-z][a-z0-9_]*$");
        foreach (var c in colonnes.Values.Where(c => c.Table != "__EFMigrationsHistory"))
        {
            Assert.Matches(regle, c.Table);
            Assert.Matches(regle, c.Nom);
        }

        Assert.Contains("personnes.profil_id", colonnes.Keys);
        Assert.Contains("projets.chef_de_projet_id", colonnes.Keys);
        Assert.Contains("parametres.taux_utilisation_cible", colonnes.Keys);
        Assert.Contains("parametres.heures_par_jour_defaut", colonnes.Keys);
    }

    [Fact]
    public async Task B0_C3_Cles_primaires_et_etrangeres_sont_en_uuid()
    {
        var colonnes = await ColonnesAsync();
        foreach (var table in TablesAttendues.Where(t => !t.Contains("_competences") && t != "tache_dependances"))
        {
            Assert.Equal("uuid", colonnes[$"{table}.id"].Udt);
        }

        foreach (var c in colonnes.Values.Where(c => c.Table != "__EFMigrationsHistory" && (c.Nom == "id" || c.Nom.EndsWith("_id", StringComparison.Ordinal))))
        {
            Assert.True(c.Udt == "uuid", $"{c.Table}.{c.Nom} devrait être uuid, trouvé {c.Udt}");
        }
    }

    [Fact]
    public async Task B0_C3_Tables_de_liaison_ont_les_bonnes_colonnes()
    {
        var colonnes = await ColonnesAsync();
        foreach (var cle in new[]
        {
            "profil_competences.profil_id", "profil_competences.competence_id",
            "personne_competences.personne_id", "personne_competences.competence_id",
            "tache_dependances.tache_id", "tache_dependances.predecesseur_id",
        })
        {
            Assert.Contains(cle, colonnes.Keys);
            Assert.Equal("uuid", colonnes[cle].Udt);
        }
    }

    [Fact]
    public async Task B0_C3_Dates_metier_en_type_date()
    {
        var colonnes = await ColonnesAsync();
        foreach (var cle in new[]
        {
            "projets.date_debut", "projets.date_fin", "phases.date_debut", "phases.date_fin", "jalons.date",
            "taches.date_debut", "taches.date_fin", "baselines.date_creation", "rapports_hebdo.semaine",
            "affectations.date_debut", "affectations.date_fin", "conges.date_debut", "conges.date_fin",
            "saisies_temps.date", "jours_feries.date",
        })
        {
            Assert.True(colonnes.ContainsKey(cle), $"colonne absente : {cle}");
            Assert.Equal("date", colonnes[cle].Type);
        }
    }

    [Fact]
    public async Task B0_C3_Enumerations_en_texte()
    {
        var colonnes = await ColonnesAsync();
        foreach (var cle in new[]
        {
            "projets.statut", "projets.type_budget", "jalons.statut", "taches.statut", "affectations.statut",
            "conges.type", "conges.statut", "personnes.type",
        })
        {
            Assert.True(colonnes.ContainsKey(cle), $"colonne absente : {cle}");
            Assert.Contains(colonnes[cle].Type, new[] { "text", "character varying" });
        }
    }

    [Fact]
    public async Task B0_C3_Colonnes_jsonb_et_tableau_entier()
    {
        var colonnes = await ColonnesAsync();
        foreach (var cle in new[]
        {
            "baselines.projet", "baselines.phases", "baselines.taches",
            "modeles_projet.phases", "modeles_projet.jalons", "modeles_projet.taches",
        })
        {
            Assert.True(colonnes.ContainsKey(cle), $"colonne absente : {cle}");
            Assert.Equal("jsonb", colonnes[cle].Type);
        }

        Assert.Equal("ARRAY", colonnes["parametres.jours_ouvres"].Type);
        Assert.Equal("_int4", colonnes["parametres.jours_ouvres"].Udt);
    }

    [Fact]
    public async Task B0_C3_Montants_et_heures_en_numeric_10_2()
    {
        var colonnes = await ColonnesAsync();
        foreach (var cle in new[]
        {
            "projets.budget", "personnes.heures_par_jour", "personnes.taux_horaire", "phases.budget_heures",
            "taches.heures_estimees", "affectations.heures_par_jour", "conges.heures_par_jour",
            "saisies_temps.heures", "parametres.heures_par_jour_defaut",
        })
        {
            Assert.True(colonnes.ContainsKey(cle), $"colonne absente : {cle}");
            Assert.Equal("numeric", colonnes[cle].Type);
            Assert.Equal(10, colonnes[cle].Precision);
            Assert.Equal(2, colonnes[cle].Echelle);
        }
    }

    [Fact]
    public async Task B0_C3_Longueurs_noms_200_et_descriptions_2000()
    {
        var colonnes = await ColonnesAsync();
        foreach (var cle in new[] { "competences.nom", "profils.nom", "equipes.nom", "lieux.nom", "personnes.nom", "projets.nom", "phases.nom", "jalons.nom", "taches.nom", "modeles_projet.nom" })
        {
            Assert.True(colonnes.ContainsKey(cle), $"colonne absente : {cle}");
            Assert.Equal(200, colonnes[cle].Longueur);
        }

        Assert.Equal(2000, colonnes["projets.description"].Longueur);
        Assert.Equal(2000, colonnes["modeles_projet.description"].Longueur);
    }

    [Fact]
    public async Task B0_C3_Index_d_unicite_du_contrat()
    {
        await using var f = await Aide.DemarrerMigreeAsync(postgres.ConnectionString);
        var lignes = await Aide.RequeteAsync(
            postgres.ConnectionString,
            "select tablename, indexdef from pg_indexes where schemaname = 'public' and indexdef like 'CREATE UNIQUE INDEX%'");
        var index = lignes.Select(l => ((string)l[0]!, ((string)l[1]!).ToLowerInvariant())).ToList();

        Assert.Contains(index, i => i.Item1 == "personnes" && i.Item2.Contains("lower(") && i.Item2.Contains("email"));
        Assert.Contains(index, i => i.Item1 == "competences" && i.Item2.Contains("lower(") && i.Item2.Contains("nom"));
        Assert.Contains(index, i => i.Item1 == "modeles_projet" && i.Item2.Contains("nom"));
        Assert.Contains(index, i => i.Item1 == "jours_feries" && i.Item2.Contains("lieu_id") && i.Item2.Contains("date"));
        Assert.Contains(index, i => i.Item1 == "rapports_hebdo" && i.Item2.Contains("projet_id") && i.Item2.Contains("semaine"));
    }

    [Fact]
    public async Task B0_C3_Cles_etrangeres_indexees_et_sans_cascade()
    {
        await using var f = await Aide.DemarrerMigreeAsync(postgres.ConnectionString);
        var sansIndex = await Aide.RequeteAsync(
            postgres.ConnectionString,
            """
            select c.conrelid::regclass::text, a.attname
            from pg_constraint c
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
            where c.contype = 'f'
              and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
            """);
        Assert.True(sansIndex.Count == 0, "FK sans index : " + string.Join(", ", sansIndex.Select(l => $"{l[0]}.{l[1]}")));

        var nombre = await Aide.ScalaireAsync(postgres.ConnectionString, "select count(*) from pg_constraint where contype = 'f'");
        Assert.True((long)nombre! >= 20, "le schéma doit déclarer les clés étrangères");

        var pasRestrict = await Aide.RequeteAsync(
            postgres.ConnectionString,
            "select conrelid::regclass::text, conname from pg_constraint where contype = 'f' and confdeltype <> 'r'");
        Assert.True(pasRestrict.Count == 0, "FK sans ON DELETE RESTRICT : " + string.Join(", ", pasRestrict.Select(l => $"{l[0]}.{l[1]}")));
    }
}

/// <summary>B0-C6 : la migration Initial s'applique sur une base vide, y compris au démarrage de l'API.</summary>
public sealed class MigrationDemarrageTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task B0_C6_Au_demarrage_avec_MigrerAuDemarrage_vrai_le_schema_est_cree_sur_base_vide()
    {
        var propre = new PostgresFixture();
        await propre.InitializeAsync();
        try
        {
            Assert.Equal(0L, await Aide.ScalaireAsync(propre.ConnectionString, "select count(*) from information_schema.tables where table_schema = 'public'"));

            await using var f = new ApiFactory(propre.ConnectionString, migrer: true);
            using var client = f.CreateClient();
            var reponse = await client.GetAsync("/api/health");
            Assert.True(reponse.IsSuccessStatusCode);

            Assert.True((long)(await Aide.ScalaireAsync(propre.ConnectionString, "select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'"))! >= 21, "20 tables métier + __EFMigrationsHistory");
            var migrations = await Aide.RequeteAsync(propre.ConnectionString, "select \"MigrationId\" from \"__EFMigrationsHistory\"");
            Assert.Contains(migrations, l => ((string)l[0]!).EndsWith("_Initial", StringComparison.Ordinal));
        }
        finally
        {
            await propre.DisposeAsync();
        }
    }

    [Fact]
    public async Task B0_C6_Sans_MigrerAuDemarrage_le_schema_n_est_pas_cree_puis_Migrate_l_applique()
    {
        // Base propre : conteneur dédié via une seconde fixture manuelle.
        var propre = new PostgresFixture();
        await propre.InitializeAsync();
        try
        {
            await using var f = new ApiFactory(propre.ConnectionString, migrer: false);
            using var client = f.CreateClient();
            await client.GetAsync("/api/health");
            Assert.Equal(0L, await Aide.ScalaireAsync(propre.ConnectionString, "select count(*) from information_schema.tables where table_schema = 'public'"));

            using var scope = f.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Contains(await db.Database.GetPendingMigrationsAsync(), m => m.EndsWith("_Initial", StringComparison.Ordinal));
            await db.Database.MigrateAsync();

            Assert.Empty(await db.Database.GetPendingMigrationsAsync());
            Assert.Contains(await db.Database.GetAppliedMigrationsAsync(), m => m.EndsWith("_Initial", StringComparison.Ordinal));
            Assert.Equal(1L, await Aide.ScalaireAsync(propre.ConnectionString, "select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'projets'"));
        }
        finally
        {
            await propre.DisposeAsync();
        }
    }

    [Fact]
    public async Task B0_C6_Demarrer_deux_fois_est_idempotent()
    {
        await using (var premiere = await Aide.DemarrerMigreeAsync(postgres.ConnectionString))
        {
        }

        await using var seconde = await Aide.DemarrerMigreeAsync(postgres.ConnectionString);
        var lignes = await Aide.RequeteAsync(postgres.ConnectionString, "select count(*) from \"__EFMigrationsHistory\" where \"MigrationId\" like '%\\_Initial'");
        Assert.Equal(1L, lignes[0][0]);
    }
}
