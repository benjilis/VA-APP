using System.Net;
using Microsoft.Extensions.DependencyInjection;
using ProjectManagement.Api.Data;

namespace ProjectManagement.Api.IntegrationTests.Auth;

/// <summary>B1-C2 : compte administrateur par défaut au premier démarrage.</summary>
public sealed class CompteParDefautTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task B1_C2_premier_demarrage_cree_le_compte_admin_avec_changement_obligatoire()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);

        using var scope = hote.Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var admin = Assert.Single(db.Comptes.ToList());
        Assert.Equal("admin", admin.Identifiant);
        Assert.Equal("admin", admin.Role);
        Assert.True(admin.Actif);
        Assert.True(admin.DoitChangerMotDePasse);
        Assert.Null(admin.PersonneId);
        Assert.NotEqual(Guid.Empty, admin.Id);
        Assert.True(admin.CreeLe > DateTimeOffset.UtcNow.AddMinutes(-5));
    }

    [Fact]
    public async Task B1_C2_identifiant_et_mot_de_passe_viennent_de_la_configuration()
    {
        var cs = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);
        await using var hote = await HoteAuth.DemarrerSurAsync(cs, "Testing", HoteAuth.ReglagesAdmin("chef-supreme", "Un-Autre-MotDePasse-9"));

        var admin = hote.LireCompte("chef-supreme");
        Assert.Equal("admin", admin.Role);

        using var client = hote.ClientCookie();
        var bon = await AuthAide.ConnecterAsync(client, "chef-supreme", "Un-Autre-MotDePasse-9");
        Assert.Equal(HttpStatusCode.OK, bon.StatusCode);
        var ancien = await AuthAide.ConnecterAsync(hote.ClientAnonyme(), "admin", HoteAuth.MotDePasseAdmin);
        Assert.Equal(HttpStatusCode.Unauthorized, ancien.StatusCode);
    }

    [Fact]
    public async Task B1_C2_le_mot_de_passe_n_est_jamais_stocke_en_clair()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);

        var hash = (string?)await Aide.ScalaireAsync(hote.ConnectionString, "SELECT hash_mot_de_passe FROM comptes WHERE identifiant = @i", ("i", "admin"));

        Assert.False(string.IsNullOrWhiteSpace(hash));
        Assert.NotEqual(HoteAuth.MotDePasseAdmin, hash);
        Assert.DoesNotContain(HoteAuth.MotDePasseAdmin, hash);
        Assert.True(hash.Length > 30, "Un hachage ASP.NET Core Identity est bien plus long que le mot de passe.");

        using var client = hote.ClientCookie();
        var reponse = await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin);
        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
    }

    [Fact]
    public async Task B1_C2_pas_de_second_compte_au_redemarrage()
    {
        var cs = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);
        await using (await HoteAuth.DemarrerSurAsync(cs, "Testing", HoteAuth.ReglagesAdmin()))
        {
        }

        // Redémarrage sur la même base, même avec un autre identifiant configuré : des comptes existent déjà.
        await using (await HoteAuth.DemarrerSurAsync(cs, "Testing", HoteAuth.ReglagesAdmin("autre-admin", "Encore-Un-MotDePasse-7")))
        {
        }

        Assert.Equal(1L, await Aide.ScalaireAsync(cs, "SELECT count(*) FROM comptes"));
        Assert.Equal("admin", await Aide.ScalaireAsync(cs, "SELECT identifiant FROM comptes"));
    }

    [Fact]
    public async Task B1_C2_production_sans_mot_de_passe_le_demarrage_echoue_explicitement()
    {
        var cs = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);
        var reglages = new Dictionary<string, string> { ["ComptesParDefaut:Admin:Identifiant"] = "admin" };
        await using var fabrique = new FabriqueAuth(cs, "Production", reglages);

        var ex = Record.Exception(() =>
        {
            using var client = fabrique.CreateClient();
        });

        Assert.NotNull(ex);
        var messages = new List<string>();
        for (var e = ex; e is not null; e = e.InnerException) messages.Add(e.Message);
        Assert.Contains(messages, m => m.Contains("ComptesParDefaut:Admin:MotDePasse", StringComparison.Ordinal));
    }

    [Fact]
    public async Task B1_C2_production_avec_mot_de_passe_configure_demarre_et_cree_l_admin()
    {
        var cs = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);
        await using var hote = await HoteAuth.DemarrerSurAsync(cs, "Production", HoteAuth.ReglagesAdmin());

        Assert.True(hote.LireCompte("admin").DoitChangerMotDePasse);
    }

    [Fact]
    public async Task B1_C2_testing_sans_mot_de_passe_configure_le_demarrage_n_echoue_pas()
    {
        var cs = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);
        await using var hote = await HoteAuth.DemarrerSurAsync(cs, "Testing", new Dictionary<string, string>());

        using var client = hote.ClientAnonyme();
        var reponse = await client.GetAsync("/api/health");
        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
    }
}
