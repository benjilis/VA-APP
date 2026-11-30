using Microsoft.EntityFrameworkCore;
using Npgsql;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>B0-C5 : les unicités du contrat (§1.3) sont imposées par la base (DbUpdateException, violation 23505).</summary>
public sealed class UniciteTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private string Cs => postgres.ConnectionString;

    private static async Task AssertDoublonAsync(ApiFactory f, params object[] entites)
    {
        var ex = await Assert.ThrowsAsync<DbUpdateException>(() => Aide.SauverAsync(f, entites));
        var pg = Assert.IsType<PostgresException>(ex.InnerException);
        Assert.Equal("23505", pg.SqlState);
    }

    [Fact]
    public async Task B0_C5_Personne_email_en_double_rejete()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var profil = await Graine.ProfilAsync(f);
        var email = $"{Aide.Unique("dup")}@exemple.test";
        await Aide.SauverAsync(f, Graine.NouvellePersonne(profil.Id, email));

        await AssertDoublonAsync(f, Graine.NouvellePersonne(profil.Id, email));
    }

    [Fact]
    public async Task B0_C5_Personne_email_en_double_a_la_casse_pres_rejete()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var profil = await Graine.ProfilAsync(f);
        var email = $"{Aide.Unique("casse")}@exemple.test";
        await Aide.SauverAsync(f, Graine.NouvellePersonne(profil.Id, email));

        await AssertDoublonAsync(f, Graine.NouvellePersonne(profil.Id, email.ToUpperInvariant()));
    }

    [Fact]
    public async Task B0_C5_Personne_emails_distincts_acceptes()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var profil = await Graine.ProfilAsync(f);
        await Aide.SauverAsync(f, Graine.NouvellePersonne(profil.Id), Graine.NouvellePersonne(profil.Id));
    }

    [Fact]
    public async Task B0_C5_Competence_nom_en_double_rejete()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var nom = Aide.Unique("Docker");
        await Aide.SauverAsync(f, new Competence { Id = Aide.Id(), Nom = nom });

        await AssertDoublonAsync(f, new Competence { Id = Aide.Id(), Nom = nom });
    }

    [Fact]
    public async Task B0_C5_Competence_nom_en_double_a_la_casse_pres_rejete()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var nom = Aide.Unique("Kubernetes");
        await Aide.SauverAsync(f, new Competence { Id = Aide.Id(), Nom = nom });

        await AssertDoublonAsync(f, new Competence { Id = Aide.Id(), Nom = nom.ToUpperInvariant() });
    }

    [Fact]
    public async Task B0_C5_Competence_noms_distincts_acceptes()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        await Aide.SauverAsync(f, new Competence { Id = Aide.Id(), Nom = Aide.Unique("A") }, new Competence { Id = Aide.Id(), Nom = Aide.Unique("B") });
    }

    private static ModeleProjet NouveauModele(string nom) => new()
    {
        Id = Aide.Id(),
        Nom = nom,
        Description = "",
        DureeJours = 10,
        Phases = [],
        Jalons = [],
        Taches = [],
    };

    [Fact]
    public async Task B0_C5_ModeleProjet_nom_en_double_rejete()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var nom = Aide.Unique("modele");
        await Aide.SauverAsync(f, NouveauModele(nom));

        await AssertDoublonAsync(f, NouveauModele(nom));
    }

    [Fact]
    public async Task B0_C5_ModeleProjet_noms_distincts_acceptes()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        await Aide.SauverAsync(f, NouveauModele(Aide.Unique("m1")), NouveauModele(Aide.Unique("m2")));
    }

    [Fact]
    public async Task B0_C5_JourFerie_lieu_et_date_en_double_rejete()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var lieu = await Graine.LieuAsync(f);
        var date = new DateOnly(2026, 7, 14);
        await Aide.SauverAsync(f, new JourFerie { Id = Aide.Id(), LieuId = lieu.Id, Date = date, Libelle = "Fête nationale" });

        await AssertDoublonAsync(f, new JourFerie { Id = Aide.Id(), LieuId = lieu.Id, Date = date, Libelle = "Autre libellé" });
    }

    [Fact]
    public async Task B0_C5_JourFerie_meme_date_pour_deux_lieux_ou_deux_dates_pour_un_lieu_acceptes()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var lieu1 = await Graine.LieuAsync(f);
        var lieu2 = await Graine.LieuAsync(f);
        var date = new DateOnly(2026, 5, 1);
        await Aide.SauverAsync(
            f,
            new JourFerie { Id = Aide.Id(), LieuId = lieu1.Id, Date = date, Libelle = "1er mai" },
            new JourFerie { Id = Aide.Id(), LieuId = lieu2.Id, Date = date, Libelle = "1er mai" },
            new JourFerie { Id = Aide.Id(), LieuId = lieu1.Id, Date = date.AddDays(7), Libelle = "autre" });
    }

    [Fact]
    public async Task B0_C5_RapportHebdo_projet_et_semaine_en_double_rejete()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var semaine = new DateOnly(2026, 3, 16);
        await Aide.SauverAsync(f, new RapportHebdo { Id = Aide.Id(), ProjetId = projet.Id, Semaine = semaine, Risques = "", Actions = "" });

        await AssertDoublonAsync(f, new RapportHebdo { Id = Aide.Id(), ProjetId = projet.Id, Semaine = semaine, Risques = "x", Actions = "y" });
    }

    [Fact]
    public async Task B0_C5_RapportHebdo_meme_semaine_pour_deux_projets_ou_deux_semaines_acceptes()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var p1 = await Graine.ProjetAsync(f);
        var p2 = await Graine.ProjetAsync(f);
        var semaine = new DateOnly(2026, 3, 23);
        await Aide.SauverAsync(
            f,
            new RapportHebdo { Id = Aide.Id(), ProjetId = p1.Id, Semaine = semaine, Risques = "", Actions = "" },
            new RapportHebdo { Id = Aide.Id(), ProjetId = p2.Id, Semaine = semaine, Risques = "", Actions = "" },
            new RapportHebdo { Id = Aide.Id(), ProjetId = p1.Id, Semaine = semaine.AddDays(7), Risques = "", Actions = "" });
    }
}
