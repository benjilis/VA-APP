using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.Logging;
using ProjectManagement.Api.IntegrationTests.Auth;

namespace ProjectManagement.Api.IntegrationTests.Securite;

/// <summary>B3-C5 / F2 (journaux), F3 (mots de passe), M3 (identité de test), F5 (CORS et en-têtes).</summary>
public sealed class ComptesSecuriteTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private const string MessageIdentique = "Le nouveau mot de passe doit être différent de l'actuel.";
    private const string MessageTropLong = "Le mot de passe ne doit pas dépasser 128 caractères.";

    // ---------- F3 : mots de passe ----------

    [Fact]
    public async Task B3_C5_F3_nouveau_mot_de_passe_identique_a_l_actuel_400()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (_, _, client) = await hote.CompteConnecteAsync();

        var reponse = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = HoteSecurite.MotDePasse, nouveau = HoteSecurite.MotDePasse });

        Assert.Equal(HttpStatusCode.BadRequest, reponse.StatusCode);
        Assert.Contains(MessageIdentique, await reponse.LireTexteAsync());
    }

    [Fact]
    public async Task B3_C5_F3_mot_de_passe_de_plus_de_128_caracteres_refuse_partout()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (id, _, client) = await hote.CompteConnecteAsync();
        var trop = new string('m', 129);
        using var admin = hote.ClientTest("admin");

        var changement = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = HoteSecurite.MotDePasse, nouveau = trop });
        var reinit = await admin.PostAsJsonAsync($"/api/comptes/{id}/reinitialiser-mot-de-passe", new { nouveau = trop });
        var creation = await admin.PostAsJsonAsync("/api/comptes", new { identifiant = Aide.Unique("c"), motDePasse = trop, role = "membre" });

        foreach (var reponse in new[] { changement, reinit, creation })
        {
            Assert.Equal(HttpStatusCode.BadRequest, reponse.StatusCode);
            Assert.Contains(MessageTropLong, await reponse.LireTexteAsync());
        }
    }

    [Fact]
    public async Task B3_C5_F3_mot_de_passe_de_128_caracteres_accepte()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientTest("admin");

        var creation = await admin.PostAsJsonAsync("/api/comptes", new { identifiant = Aide.Unique("c"), motDePasse = new string('m', 128), role = "membre" });

        Assert.Equal(HttpStatusCode.Created, creation.StatusCode);
    }

    [Fact]
    public async Task B3_C5_F3_compte_par_defaut_hors_dev_et_test_exige_12_caracteres_sinon_le_demarrage_echoue()
    {
        var court = new Dictionary<string, string?> { ["ComptesParDefaut:Admin:MotDePasse"] = "court-11-ch" };
        var cs = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);

        await using var production = new FabriqueSecurite(cs, "Production", court, null);
        var erreur = Assert.ThrowsAny<Exception>(() => production.CreateClient());
        Assert.Contains("12 caractères", Descendre(erreur));

        var cs2 = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);
        await using var ok = new FabriqueSecurite(cs2, "Production", new Dictionary<string, string?> { ["ComptesParDefaut:Admin:MotDePasse"] = "assez-long-12+" }, null);
        using var client = ok.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/health")).StatusCode);
    }

    [Fact]
    public async Task B3_C5_F3_compte_par_defaut_en_developpement_garde_un_mot_de_passe_court()
    {
        var cs = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);
        await using var dev = new FabriqueSecurite(cs, "Development", new Dictionary<string, string?> { ["ComptesParDefaut:Admin:MotDePasse"] = "court" }, null);

        using var client = dev.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/health")).StatusCode);
    }

    private static string Descendre(Exception e) => e.InnerException is null ? e.Message : e.Message + " " + Descendre(e.InnerException);

    // ---------- M3 : identité de test ----------

    [Fact]
    public async Task B3_C5_M3_testing_sans_le_reglage_d_autorisation_echoue_au_demarrage()
    {
        var cs = await HoteAuth.CreerBaseAsync(postgres.ConnectionString);
        await using var factory = new FabriqueSecurite(cs, "Testing", new Dictionary<string, string?> { ["Auth:IdentiteDeTestAutorisee"] = "false" }, null);

        var erreur = Assert.ThrowsAny<Exception>(() => factory.CreateClient());

        Assert.Contains("IdentiteDeTestAutorisee", Descendre(erreur));
    }

    [Fact]
    public async Task B3_C5_M3_hors_testing_les_en_tetes_X_Test_sont_ignores_meme_avec_le_reglage()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString, new() { ["Auth:IdentiteDeTestAutorisee"] = "true" }, "Production");
        using var client = hote.ClientTest("admin");

        var reponse = await client.GetAsync("/api/comptes");

        Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
    }

    [Fact]
    public async Task B3_C5_M3_testing_avec_le_reglage_accepte_l_identite_de_test()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientTest("admin");

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/comptes")).StatusCode);
    }

    // ---------- F5 : CORS et en-têtes ----------

    private static HttpRequestMessage AvecOrigine(string url)
    {
        var requete = new HttpRequestMessage(HttpMethod.Get, url);
        requete.Headers.Add("Origin", "http://localhost:4200");
        return requete;
    }

    [Fact]
    public async Task B3_C5_F5_cors_absent_hors_developpement()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        var reponse = await client.SendAsync(AvecOrigine("/api/health"));

        Assert.False(reponse.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task B3_C5_F5_cors_actif_en_developpement()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString, environnement: "Development");
        using var client = hote.ClientCookie();

        var reponse = await client.SendAsync(AvecOrigine("/api/health"));

        Assert.True(reponse.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Theory]
    [InlineData("/api/health")]
    [InlineData("/api/projets")]
    [InlineData("/api/inexistant")]
    public async Task B3_C5_F5_en_tetes_nosniff_et_no_store_sur_les_reponses_api(string chemin)
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        var reponse = await client.GetAsync(chemin);

        Assert.Equal("nosniff", reponse.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Contains("no-store", reponse.Headers.GetValues("Cache-Control").Single());
    }

    // ---------- F2 : journaux ----------

    [Fact]
    public async Task B3_C5_F2_echec_de_connexion_journalise_avec_l_ip_sans_mot_de_passe()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString, ipDistante: "10.9.8.7");
        using var client = hote.ClientCookie();

        await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = "pirate", motDePasse = "Secret-Tres-Prive-42" });

        var ligne = Assert.Single(hote.Journal.Lignes, l => l.Message.Contains("pirate"));
        Assert.Equal(LogLevel.Warning, ligne.Niveau);
        Assert.Contains("10.9.8.7", ligne.Message);
        Assert.DoesNotContain(hote.Journal.Lignes, l => l.Message.Contains("Secret-Tres-Prive-42"));
    }

    [Fact]
    public async Task B3_C5_F2_identifiant_avec_retours_a_la_ligne_est_nettoye_dans_le_journal()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = "bob\r\nINFO Connexion réussie pour admin", motDePasse = "x" });

        var lignes = hote.Journal.Lignes.Where(l => l.Message.Contains("bob")).ToList();
        Assert.NotEmpty(lignes);
        Assert.All(lignes, l => Assert.DoesNotContain('\n', l.Message));
        Assert.All(lignes, l => Assert.DoesNotContain('\r', l.Message));
    }

    [Fact]
    public async Task B3_C5_F2_connexion_reussie_journalisee_en_information()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = HoteAuth.IdentifiantAdmin, motDePasse = HoteAuth.MotDePasseAdmin });

        Assert.Contains(hote.Journal.Lignes, l => l.Niveau == LogLevel.Information && l.Message.Contains("Connexion réussie") && l.Message.Contains("admin"));
        Assert.DoesNotContain(hote.Journal.Lignes, l => l.Message.Contains(HoteAuth.MotDePasseAdmin));
    }

    [Fact]
    public async Task B3_C5_F2_limite_par_ip_et_verrou_par_identifiant_sont_journalises()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString, new() { ["Securite:ConnexionsParMinuteParIp"] = "7" }, ipDistante: "10.4.4.4");
        using var client = hote.ClientCookie();

        for (var i = 0; i < 8; i++) await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = "cible", motDePasse = "x" });

        Assert.Contains(hote.Journal.Lignes, l => l.Niveau == LogLevel.Warning && l.Message.Contains("cible") && l.Message.Contains("verrouill"));
        Assert.Contains(hote.Journal.Lignes, l => l.Niveau == LogLevel.Warning && l.Message.Contains("10.4.4.4") && l.Message.Contains("Limite"));
    }

    [Fact]
    public async Task B3_C5_F2_chaque_action_de_comptes_est_journalisee_sans_mot_de_passe()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientTest("admin");
        var identifiant = Aide.Unique("jrn");
        const string motDePasse = "Journal-Secret-Pass-9";

        var creation = await admin.PostAsJsonAsync("/api/comptes", new { identifiant, motDePasse, role = "membre" });
        var id = (await creation.LireJsonAsync()).GetProperty("id").GetGuid();
        await admin.GetAsync("/api/comptes");
        await admin.PutAsJsonAsync($"/api/comptes/{id}", new { role = "chef_de_projet", personneId = (Guid?)null, actif = true });
        await admin.PostAsJsonAsync($"/api/comptes/{id}/reinitialiser-mot-de-passe", new { nouveau = "Journal-Secret-Pass-10" });

        var lignes = hote.Journal.Lignes.Where(l => l.Categorie.EndsWith("ComptesController", StringComparison.Ordinal)).ToList();
        Assert.Contains(lignes, l => l.Message.Contains("créé") && l.Message.Contains(identifiant));
        Assert.Contains(lignes, l => l.Message.Contains("consult") || l.Message.Contains("list"));
        Assert.Contains(lignes, l => l.Message.Contains("modifié") && l.Message.Contains(id.ToString()));
        Assert.Contains(lignes, l => l.Message.Contains("réinitialis") && l.Message.Contains(id.ToString()));
        Assert.DoesNotContain(hote.Journal.Lignes, l => l.Message.Contains("Journal-Secret-Pass"));
    }
}
