using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.IntegrationTests.Auth;

namespace ProjectManagement.Api.IntegrationTests.Seed;

/// <summary>B3-C1 : comptes de démonstration facultatifs (Seed:MotDePasseComptesDemo).</summary>
public sealed class DonneesDemoComptesTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task B3_C1_avec_mot_de_passe_les_comptes_camille_et_bob_se_connectent_sur_leur_fiche()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "true", AttendusDemo.MotDePasseComptes);
        var (camille, bob) = await AideSeed.AvecDbAsync(hote, async db =>
            (await db.Personnes.SingleAsync(p => p.Nom == "Camille Lefèvre"), await db.Personnes.SingleAsync(p => p.Nom == "Bob Membre")));

        using var clientCamille = hote.ClientCookie();
        var repCamille = await AuthAide.ConnecterAsync(clientCamille, "camille", AttendusDemo.MotDePasseComptes);
        Assert.Equal(HttpStatusCode.OK, repCamille.StatusCode);
        using (var json = await Json.LireAsync(repCamille))
        {
            Assert.Equal("chef_de_projet", json.RootElement.GetProperty("role").GetString());
            Assert.Equal(camille.Id, json.RootElement.GetProperty("personneId").GetGuid());
            Assert.False(json.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean());
        }

        using var clientBob = hote.ClientCookie();
        var repBob = await AuthAide.ConnecterAsync(clientBob, "bob", AttendusDemo.MotDePasseComptes);
        Assert.Equal(HttpStatusCode.OK, repBob.StatusCode);
        using (var json = await Json.LireAsync(repBob))
        {
            Assert.Equal("membre", json.RootElement.GetProperty("role").GetString());
            Assert.Equal(bob.Id, json.RootElement.GetProperty("personneId").GetGuid());
            Assert.False(json.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean());
        }
    }

    [Fact]
    public async Task B3_C1_avec_mot_de_passe_les_comptes_demo_sont_actifs_et_le_mot_de_passe_n_est_pas_stocke_en_clair()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "true", AttendusDemo.MotDePasseComptes);
        var comptes = await AideSeed.AvecDbAsync(hote, db => db.Comptes.Where(c => c.Identifiant == "camille" || c.Identifiant == "bob").ToListAsync());
        Assert.Equal(2, comptes.Count);
        Assert.All(comptes, c =>
        {
            Assert.True(c.Actif);
            Assert.False(c.DoitChangerMotDePasse);
            Assert.NotNull(c.PersonneId);
            Assert.NotEqual(AttendusDemo.MotDePasseComptes, c.HashMotDePasse);
        });
    }

    [Fact]
    public async Task B3_C1_mauvais_mot_de_passe_refuse_pour_un_compte_de_demo()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "true", AttendusDemo.MotDePasseComptes);
        using var client = hote.ClientCookie();
        var reponse = await AuthAide.ConnecterAsync(client, "camille", "Un-Autre-MotDePasse-1");
        Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
    }

    [Fact]
    public async Task B3_C1_sans_mot_de_passe_aucun_compte_de_demo_et_connexion_refusee()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "true");
        var identifiants = await AideSeed.AvecDbAsync(hote, db => db.Comptes.Select(c => c.Identifiant).ToListAsync());
        Assert.DoesNotContain("camille", identifiants);
        Assert.DoesNotContain("bob", identifiants);

        using var client = hote.ClientCookie();
        var reponse = await AuthAide.ConnecterAsync(client, "camille", AttendusDemo.MotDePasseComptes);
        Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
    }

    [Fact]
    public async Task B3_C1_comptes_de_demo_non_crees_si_le_jeu_n_est_pas_charge()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "false", AttendusDemo.MotDePasseComptes);
        var identifiants = await AideSeed.AvecDbAsync(hote, db => db.Comptes.Select(c => c.Identifiant).ToListAsync());
        Assert.DoesNotContain("camille", identifiants);
        Assert.DoesNotContain("bob", identifiants);
    }

    [Fact]
    public async Task B3_C1_second_demarrage_avec_mot_de_passe_ne_duplique_pas_les_comptes()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using (await AideSeed.DemarrerAsync(cs, "Testing", "true", AttendusDemo.MotDePasseComptes)) { }

        await using var second = await AideSeed.DemarrerAsync(cs, "Testing", "true", AttendusDemo.MotDePasseComptes);
        var identifiants = await AideSeed.AvecDbAsync(second, db => db.Comptes.Select(c => c.Identifiant).ToListAsync());
        Assert.Single(identifiants, "camille");
        Assert.Single(identifiants, "bob");
    }
}
