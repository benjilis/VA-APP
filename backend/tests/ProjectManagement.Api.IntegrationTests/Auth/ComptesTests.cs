using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace ProjectManagement.Api.IntegrationTests.Auth;

/// <summary>B1-C4 (gestion des comptes, Admin seulement) et B1-C8 (conventions) pour /api/comptes.</summary>
public sealed class ComptesTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private const string MessageDoublon = "Cet identifiant est déjà utilisé.";
    private const string MessageDernierAdmin = "Il doit rester au moins un administrateur actif.";

    private static string[] NomsInterdits => ["hash", "motdepasse"];

    // doitChangerMotDePasse est exigé par le contrat : seul nom autorisé contenant « motdepasse ».
    private static bool EstInterdit(string nom) =>
        !nom.Equals("doitChangerMotDePasse", StringComparison.Ordinal)
        && NomsInterdits.Any(n => nom.Contains(n, StringComparison.OrdinalIgnoreCase));

    [Fact]
    public async Task B1_C4_liste_admin_200_sans_aucun_champ_de_hash_ni_de_mot_de_passe()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        await hote.CreerCompteAsync();
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.GetAsync("/api/comptes");

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var corps = await reponse.Content.ReadAsStringAsync();
        using var json = JsonDocument.Parse(corps);
        Assert.Equal(JsonValueKind.Array, json.RootElement.ValueKind);
        Assert.True(json.RootElement.GetArrayLength() >= 2);
        foreach (var compte in json.RootElement.EnumerateArray())
        {
            foreach (var propriete in compte.EnumerateObject())
            {
                Assert.False(EstInterdit(propriete.Name), propriete.Name);
            }

            Assert.True(compte.TryGetProperty("id", out _));
            Assert.True(compte.TryGetProperty("identifiant", out _));
            Assert.True(compte.TryGetProperty("role", out _));
            Assert.True(compte.TryGetProperty("actif", out _));
            Assert.True(compte.TryGetProperty("doitChangerMotDePasse", out _));
        }

        var hash = (string?)await Aide.ScalaireAsync(hote.ConnectionString, "SELECT hash_mot_de_passe FROM comptes WHERE identifiant = @i", ("i", "admin"));
        Assert.DoesNotContain(hash!, corps);
        Assert.DoesNotContain(HoteAuth.MotDePasseAdmin, corps);
    }

    [Fact]
    public async Task B1_C4_creation_201_location_corps_sans_hash_puis_le_compte_peut_se_connecter()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.CreerPersonneAsync();
        var identifiant = Aide.Unique("nouveau");
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PostAsJsonAsync("/api/comptes", new { identifiant, motDePasse = HoteAuth.MotDePasseValide, role = "chef_de_projet", personneId = personne.Id });

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        Assert.Equal("application/json", reponse.Content.Headers.ContentType?.MediaType);
        using var json = await Json.LireAsync(reponse);
        var id = json.RootElement.GetProperty("id").GetGuid();
        Assert.Equal(identifiant, json.RootElement.GetProperty("identifiant").GetString());
        Assert.Equal("chef_de_projet", json.RootElement.GetProperty("role").GetString());
        Assert.Equal(personne.Id, json.RootElement.GetProperty("personneId").GetGuid());
        Assert.True(json.RootElement.GetProperty("actif").GetBoolean());
        Assert.DoesNotContain(json.RootElement.EnumerateObject(), p => EstInterdit(p.Name));
        Assert.NotNull(reponse.Headers.Location);
        Assert.Contains(id.ToString(), reponse.Headers.Location!.ToString());

        var stocke = hote.LireCompte(id);
        Assert.Equal(identifiant, stocke.Identifiant);
        Assert.NotEqual(HoteAuth.MotDePasseValide, stocke.HashMotDePasse);

        using var client = hote.ClientCookie();
        var connexion = await AuthAide.ConnecterAsync(client, identifiant, HoteAuth.MotDePasseValide);
        Assert.Equal(HttpStatusCode.OK, connexion.StatusCode);
        using var jsonConnexion = await Json.LireAsync(connexion);
        Assert.Equal("chef_de_projet", jsonConnexion.RootElement.GetProperty("role").GetString());
    }

    [Fact]
    public async Task B1_C4_creation_sans_personne_liee_est_acceptee()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PostAsJsonAsync("/api/comptes", new { identifiant = Aide.Unique("sans"), motDePasse = HoteAuth.MotDePasseValide, role = "membre" });

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        using var json = await Json.LireAsync(reponse);
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("personneId").ValueKind);
    }

    [Fact]
    public async Task B1_C4_creation_mot_de_passe_de_11_caracteres_400_problem_json()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientAdminTest();
        var identifiant = Aide.Unique("court");

        var reponse = await admin.PostAsJsonAsync("/api/comptes", new { identifiant, motDePasse = new string('a', 11), role = "membre" });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.BadRequest);
        using var json = await Json.LireAsync(reponse);
        Assert.True(json.RootElement.TryGetProperty("errors", out _));
        Assert.Equal(0L, await Aide.ScalaireAsync(hote.ConnectionString, "SELECT count(*) FROM comptes WHERE identifiant = @i", ("i", identifiant)));
    }

    [Fact]
    public async Task B1_C4_creation_mot_de_passe_de_12_caracteres_est_la_limite_acceptee()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PostAsJsonAsync("/api/comptes", new { identifiant = Aide.Unique("douze"), motDePasse = new string('a', 12), role = "membre" });

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
    }

    [Fact]
    public async Task B1_C4_creation_identifiant_vide_400()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PostAsJsonAsync("/api/comptes", new { identifiant = "", motDePasse = HoteAuth.MotDePasseValide, role = "membre" });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task B1_C4_identifiant_en_double_casse_ignoree_409_message()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, _) = await hote.CreerCompteAsync(identifiant: "Dupont-" + Guid.NewGuid().ToString("N"));
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PostAsJsonAsync("/api/comptes", new { identifiant = identifiant.ToUpperInvariant(), motDePasse = HoteAuth.MotDePasseValide, role = "membre" });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.Conflict);
        await AuthAide.AssertMessageAsync(reponse, MessageDoublon);
    }

    [Fact]
    public async Task B1_C4_modification_du_role_de_la_personne_et_de_l_activation()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.CreerPersonneAsync();
        var (id, identifiant, _) = await hote.CreerCompteAsync("membre");
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PutAsJsonAsync($"/api/comptes/{id}", new { role = "chef_de_projet", personneId = personne.Id, actif = false });

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        using (var json = await Json.LireAsync(reponse))
        {
            Assert.Equal(id, json.RootElement.GetProperty("id").GetGuid());
            Assert.Equal(identifiant, json.RootElement.GetProperty("identifiant").GetString());
            Assert.Equal("chef_de_projet", json.RootElement.GetProperty("role").GetString());
            Assert.Equal(personne.Id, json.RootElement.GetProperty("personneId").GetGuid());
            Assert.False(json.RootElement.GetProperty("actif").GetBoolean());
        }

        var stocke = hote.LireCompte(id);
        Assert.Equal("chef_de_projet", stocke.Role);
        Assert.Equal(personne.Id, stocke.PersonneId);
        Assert.False(stocke.Actif);

        // Réactivation et détachement de la personne.
        var retour = await admin.PutAsJsonAsync($"/api/comptes/{id}", new { role = "membre", personneId = (Guid?)null, actif = true });
        Assert.Equal(HttpStatusCode.OK, retour.StatusCode);
        var apres = hote.LireCompte(id);
        Assert.Equal("membre", apres.Role);
        Assert.Null(apres.PersonneId);
        Assert.True(apres.Actif);
    }

    [Fact]
    public async Task B1_C4_modification_d_un_compte_inconnu_404_problem_json()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PutAsJsonAsync($"/api/comptes/{Guid.NewGuid()}", new { role = "membre", personneId = (Guid?)null, actif = true });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task B1_C4_desactiver_le_dernier_admin_actif_409_message()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var idAdmin = hote.LireCompte("admin").Id;
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PutAsJsonAsync($"/api/comptes/{idAdmin}", new { role = "admin", personneId = (Guid?)null, actif = false });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.Conflict);
        await AuthAide.AssertMessageAsync(reponse, MessageDernierAdmin);
        Assert.True(hote.LireCompte(idAdmin).Actif);
    }

    [Fact]
    public async Task B1_C4_retrograder_le_dernier_admin_actif_409_message()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var idAdmin = hote.LireCompte("admin").Id;
        using var admin = hote.ClientAdminTest();

        var reponse = await admin.PutAsJsonAsync($"/api/comptes/{idAdmin}", new { role = "membre", personneId = (Guid?)null, actif = true });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.Conflict);
        await AuthAide.AssertMessageAsync(reponse, MessageDernierAdmin);
        Assert.Equal("admin", hote.LireCompte(idAdmin).Role);
    }

    [Fact]
    public async Task B1_C4_un_admin_inactif_ne_compte_pas_comme_admin_actif()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (idSecond, _, _) = await hote.CreerCompteAsync("admin");
        var idDefaut = hote.LireCompte("admin").Id;
        using var admin = hote.ClientAdminTest();
        // Le second admin est désactivé : il reste le compte par défaut seul actif.
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/api/comptes/{idSecond}", new { role = "admin", personneId = (Guid?)null, actif = false })).StatusCode);

        var reponse = await admin.PutAsJsonAsync($"/api/comptes/{idDefaut}", new { role = "membre", personneId = (Guid?)null, actif = true });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.Conflict);
        await AuthAide.AssertMessageAsync(reponse, MessageDernierAdmin);
    }

    [Fact]
    public async Task B1_C4_avec_un_second_admin_actif_on_peut_retrograder_ou_desactiver_le_premier()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        await hote.CreerCompteAsync("admin");
        var idDefaut = hote.LireCompte("admin").Id;
        using var admin = hote.ClientAdminTest();

        var retrograde = await admin.PutAsJsonAsync($"/api/comptes/{idDefaut}", new { role = "membre", personneId = (Guid?)null, actif = true });
        Assert.Equal(HttpStatusCode.OK, retrograde.StatusCode);
        Assert.Equal("membre", hote.LireCompte(idDefaut).Role);
    }

    [Fact]
    public async Task B1_C4_reinitialisation_204_le_compte_doit_changer_son_mot_de_passe_a_la_connexion_suivante()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (id, identifiant, ancien) = await hote.CreerCompteAsync("membre");
        using var admin = hote.ClientAdminTest();
        const string nouveau = "Reinitialise-Par-Admin-1";

        var reponse = await admin.PostAsJsonAsync($"/api/comptes/{id}/reinitialiser-mot-de-passe", new { nouveau });

        Assert.Equal(HttpStatusCode.NoContent, reponse.StatusCode);
        Assert.True(hote.LireCompte(id).DoitChangerMotDePasse);
        using var client = hote.ClientCookie();
        Assert.Equal(HttpStatusCode.Unauthorized, (await AuthAide.ConnecterAsync(client, identifiant, ancien)).StatusCode);
        var connexion = await AuthAide.ConnecterAsync(client, identifiant, nouveau);
        Assert.Equal(HttpStatusCode.OK, connexion.StatusCode);
        using (var json = await Json.LireAsync(connexion))
        {
            Assert.True(json.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean());
        }

        var bloque = await client.GetAsync("/api/auth/moi");
        Assert.Equal(HttpStatusCode.OK, bloque.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/comptes")).StatusCode);
    }

    [Fact]
    public async Task B1_C4_reinitialisation_mot_de_passe_trop_court_400_et_compte_inconnu_404()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (id, _, _) = await hote.CreerCompteAsync();
        using var admin = hote.ClientAdminTest();

        var court = await admin.PostAsJsonAsync($"/api/comptes/{id}/reinitialiser-mot-de-passe", new { nouveau = new string('a', 11) });
        var inconnu = await admin.PostAsJsonAsync($"/api/comptes/{Guid.NewGuid()}/reinitialiser-mot-de-passe", new { nouveau = HoteAuth.MotDePasseValide });

        AuthAide.AssertProblemJson(court, HttpStatusCode.BadRequest);
        AuthAide.AssertProblemJson(inconnu, HttpStatusCode.NotFound);
    }

    [Theory]
    [InlineData("chef_de_projet")]
    [InlineData("membre")]
    public async Task B1_C4_chef_de_projet_et_membre_403_sur_toutes_les_routes_comptes(string role)
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (id, _, _) = await hote.CreerCompteAsync();
        using var client = hote.ClientTest(role, Guid.NewGuid());

        var reponses = new[]
        {
            await client.GetAsync("/api/comptes"),
            await client.PostAsJsonAsync("/api/comptes", new { identifiant = Aide.Unique("x"), motDePasse = HoteAuth.MotDePasseValide, role = "membre" }),
            await client.PutAsJsonAsync($"/api/comptes/{id}", new { role = "admin", personneId = (Guid?)null, actif = true }),
            await client.PostAsJsonAsync($"/api/comptes/{id}/reinitialiser-mot-de-passe", new { nouveau = HoteAuth.MotDePasseValide }),
        };

        foreach (var reponse in reponses)
        {
            AuthAide.AssertProblemJson(reponse, HttpStatusCode.Forbidden);
        }

        // Rien n'a été modifié.
        Assert.Equal("membre", hote.LireCompte(id).Role);
    }

    [Fact]
    public async Task B1_C4_connexion_reelle_d_un_chef_de_projet_403_sur_comptes()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, mdp) = await hote.CreerCompteAsync("chef_de_projet");
        using var client = await hote.ClientConnecteAsync(identifiant, mdp);

        AuthAide.AssertProblemJson(await client.GetAsync("/api/comptes"), HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task B1_C4_connexion_reelle_d_un_admin_200_sur_comptes()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, mdp) = await hote.CreerCompteAsync("admin");
        using var client = await hote.ClientConnecteAsync(identifiant, mdp);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/comptes")).StatusCode);
    }

    [Fact]
    public async Task B1_C4_sans_connexion_401_sur_toutes_les_routes_comptes()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientAnonyme();
        var id = Guid.NewGuid();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/comptes")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/comptes", new { identifiant = "x", motDePasse = HoteAuth.MotDePasseValide, role = "membre" })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync($"/api/comptes/{id}", new { role = "membre", personneId = (Guid?)null, actif = true })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync($"/api/comptes/{id}/reinitialiser-mot-de-passe", new { nouveau = HoteAuth.MotDePasseValide })).StatusCode);
    }

    [Fact]
    public async Task B1_C8_comptes_json_en_camelCase()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientAdminTest();

        using var json = await Json.LireAsync(await admin.GetAsync("/api/comptes"));

        var premier = json.RootElement.EnumerateArray().First();
        foreach (var propriete in premier.EnumerateObject())
        {
            Assert.True(char.IsLower(propriete.Name[0]), $"Propriété non camelCase : {propriete.Name}");
            Assert.DoesNotContain('_', propriete.Name);
        }

        Assert.Equal("admin", premier.GetProperty("role").GetString());
    }
}
