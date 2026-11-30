using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace ProjectManagement.Api.IntegrationTests.Auth;

/// <summary>B1-C1 (connexion, déconnexion, moi, mot de passe), B1-C3 (limitation des tentatives) et B1-C8 (conventions) pour /api/auth.</summary>
public sealed class ConnexionTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private const string MessageEchec = "Identifiant ou mot de passe incorrect.";
    private const string MessageObligatoire = "Changement de mot de passe obligatoire.";
    private const string MessageActuelFaux = "Mot de passe actuel incorrect.";
    private const string MessageTropCourt = "Le mot de passe doit contenir au moins 12 caractères.";
    private const string MessageTrop = "Trop de tentatives. Réessayez dans quelques minutes.";

    [Fact]
    public async Task B1_C1_connexion_ok_200_forme_attendue_et_cookie_HttpOnly_SameSite_Strict()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.CreerPersonneAsync();
        var (id, identifiant, mdp) = await hote.CreerCompteAsync("chef_de_projet", personne.Id);
        using var client = hote.ClientCookie();

        var reponse = await AuthAide.ConnecterAsync(client, identifiant, mdp);

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        Assert.Equal("application/json", reponse.Content.Headers.ContentType?.MediaType);
        using var json = await Json.LireAsync(reponse);
        var racine = json.RootElement;
        Assert.Equal(id, racine.GetProperty("id").GetGuid());
        Assert.Equal(identifiant, racine.GetProperty("identifiant").GetString());
        Assert.Equal("chef_de_projet", racine.GetProperty("role").GetString());
        Assert.Equal(personne.Id, racine.GetProperty("personneId").GetGuid());
        Assert.False(racine.GetProperty("doitChangerMotDePasse").GetBoolean());

        var cookie = AuthAide.CookieSession(reponse);
        Assert.NotNull(cookie);
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task B1_C1_connexion_de_l_admin_par_defaut_indique_doitChangerMotDePasse()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        var reponse = await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin);

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        using var json = await Json.LireAsync(reponse);
        Assert.Equal("admin", json.RootElement.GetProperty("role").GetString());
        Assert.True(json.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean());
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("personneId").ValueKind);
    }

    [Fact]
    public async Task B1_C1_mauvais_mot_de_passe_401_message_et_problem_json_sans_cookie()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, _) = await hote.CreerCompteAsync();
        using var client = hote.ClientCookie();

        var reponse = await AuthAide.ConnecterAsync(client, identifiant, "Mauvais-MotDePasse-000");

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.Unauthorized);
        await AuthAide.AssertMessageAsync(reponse, MessageEchec);
        Assert.Null(AuthAide.CookieSession(reponse));
    }

    [Fact]
    public async Task B1_C1_identifiant_inconnu_401_meme_message()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        var reponse = await AuthAide.ConnecterAsync(client, Aide.Unique("inconnu"), HoteAuth.MotDePasseValide);

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.Unauthorized);
        await AuthAide.AssertMessageAsync(reponse, MessageEchec);
    }

    [Fact]
    public async Task B1_C1_compte_inactif_401_meme_message_meme_avec_le_bon_mot_de_passe()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (id, identifiant, mdp) = await hote.CreerCompteAsync();
        using (var admin = hote.ClientAdminTest())
        {
            var maj = await admin.PutAsJsonAsync($"/api/comptes/{id}", new { role = "membre", personneId = (Guid?)null, actif = false });
            Assert.Equal(HttpStatusCode.OK, maj.StatusCode);
        }

        using var client = hote.ClientCookie();
        var reponse = await AuthAide.ConnecterAsync(client, identifiant, mdp);

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.Unauthorized);
        await AuthAide.AssertMessageAsync(reponse, MessageEchec);
    }

    [Fact]
    public async Task B1_C1_identifiant_insensible_a_la_casse()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, mdp) = await hote.CreerCompteAsync(identifiant: "Marie-" + Guid.NewGuid().ToString("N"));
        using var client = hote.ClientCookie();

        var reponse = await AuthAide.ConnecterAsync(client, identifiant.ToUpperInvariant(), mdp);

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
    }

    [Fact]
    public async Task B1_C1_moi_sans_cookie_401_problem_json()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        var reponse = await client.GetAsync("/api/auth/moi");

        Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
    }

    [Fact]
    public async Task B1_C1_moi_avec_cookie_200_meme_forme_que_la_connexion()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (id, identifiant, mdp) = await hote.CreerCompteAsync("membre");
        using var client = await hote.ClientConnecteAsync(identifiant, mdp);

        var reponse = await client.GetAsync("/api/auth/moi");

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        using var json = await Json.LireAsync(reponse);
        Assert.Equal(id, json.RootElement.GetProperty("id").GetGuid());
        Assert.Equal(identifiant, json.RootElement.GetProperty("identifiant").GetString());
        Assert.Equal("membre", json.RootElement.GetProperty("role").GetString());
        Assert.False(json.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean());
        Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("personneId").ValueKind);
    }

    [Fact]
    public async Task B1_C1_deconnexion_204_puis_moi_401()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, mdp) = await hote.CreerCompteAsync();
        using var client = await hote.ClientConnecteAsync(identifiant, mdp);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/moi")).StatusCode);

        var deconnexion = await client.PostAsync("/api/auth/deconnexion", null);

        Assert.Equal(HttpStatusCode.NoContent, deconnexion.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/moi")).StatusCode);
    }

    [Fact]
    public async Task B1_C1_changement_obligatoire_bloque_les_endpoints_proteges_en_403()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();
        Assert.Equal(HttpStatusCode.OK, (await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin)).StatusCode);

        var reponse = await client.GetAsync("/api/comptes");

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.Forbidden);
        await AuthAide.AssertMessageAsync(reponse, MessageObligatoire);
    }

    [Fact]
    public async Task B1_C1_changement_obligatoire_laisse_moi_deconnexion_et_health_accessibles()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();
        Assert.Equal(HttpStatusCode.OK, (await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin)).StatusCode);

        var moi = await client.GetAsync("/api/auth/moi");
        var sante = await client.GetAsync("/api/health");

        Assert.Equal(HttpStatusCode.OK, moi.StatusCode);
        using (var json = await Json.LireAsync(moi))
        {
            Assert.True(json.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean());
        }

        Assert.Equal(HttpStatusCode.OK, sante.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/deconnexion", null)).StatusCode);
    }

    [Fact]
    public async Task B1_C1_mot_de_passe_actuel_faux_400_message()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();
        await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin);

        var reponse = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = "Pas-Le-Bon-MotDePasse-1", nouveau = HoteAuth.MotDePasseValide });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.BadRequest);
        await AuthAide.AssertMessageAsync(reponse, MessageActuelFaux);
    }

    [Fact]
    public async Task B1_C1_nouveau_mot_de_passe_de_11_caracteres_400_message()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();
        await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin);
        var onze = new string('a', 11);

        var reponse = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = HoteAuth.MotDePasseAdmin, nouveau = onze });

        AuthAide.AssertProblemJson(reponse, HttpStatusCode.BadRequest);
        await AuthAide.AssertMessageAsync(reponse, MessageTropCourt);
    }

    [Fact]
    public async Task B1_C1_nouveau_mot_de_passe_de_12_caracteres_exactement_est_accepte()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();
        await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin);

        var reponse = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = HoteAuth.MotDePasseAdmin, nouveau = new string('b', 12) });

        Assert.Equal(HttpStatusCode.NoContent, reponse.StatusCode);
    }

    [Fact]
    public async Task B1_C1_changement_reussi_204_debloque_l_acces_et_remet_doitChanger_a_faux()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();
        await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/comptes")).StatusCode);

        var changement = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = HoteAuth.MotDePasseAdmin, nouveau = "Nouveau-MotDePasse-789" });

        Assert.Equal(HttpStatusCode.NoContent, changement.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/comptes")).StatusCode);
        using (var json = await Json.LireAsync(await client.GetAsync("/api/auth/moi")))
        {
            Assert.False(json.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean());
        }

        Assert.False(hote.LireCompte("admin").DoitChangerMotDePasse);

        // Le nouveau mot de passe sert à la connexion suivante, l'ancien est refusé.
        using var autre = hote.ClientCookie();
        Assert.Equal(HttpStatusCode.Unauthorized, (await AuthAide.ConnecterAsync(autre, "admin", HoteAuth.MotDePasseAdmin)).StatusCode);
        var nouveau = await AuthAide.ConnecterAsync(autre, "admin", "Nouveau-MotDePasse-789");
        Assert.Equal(HttpStatusCode.OK, nouveau.StatusCode);
        using var jsonConnexion = await Json.LireAsync(nouveau);
        Assert.False(jsonConnexion.RootElement.GetProperty("doitChangerMotDePasse").GetBoolean());
    }

    [Fact]
    public async Task B1_C1_changement_de_mot_de_passe_sans_connexion_401()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientAnonyme();

        var reponse = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = HoteAuth.MotDePasseAdmin, nouveau = HoteAuth.MotDePasseValide });

        Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
    }

    [Fact]
    public async Task B1_C1_endpoint_protege_sans_connexion_401()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientAnonyme();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/comptes")).StatusCode);
    }

    [Fact]
    public async Task B1_C3_apres_5_echecs_la_6e_tentative_meme_correcte_est_bloquee_429()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, mdp) = await hote.CreerCompteAsync();
        using var client = hote.ClientCookie();
        for (var i = 1; i <= 5; i++)
        {
            var echec = await AuthAide.ConnecterAsync(client, identifiant, "Mauvais-MotDePasse-" + i);
            Assert.Equal(HttpStatusCode.Unauthorized, echec.StatusCode);
        }

        var sixieme = await AuthAide.ConnecterAsync(client, identifiant, mdp);

        AuthAide.AssertProblemJson(sixieme, HttpStatusCode.TooManyRequests);
        await AuthAide.AssertMessageAsync(sixieme, MessageTrop);
        Assert.Null(AuthAide.CookieSession(sixieme));
    }

    [Fact]
    public async Task B1_C3_4_echecs_ne_bloquent_pas_la_connexion_correcte()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, mdp) = await hote.CreerCompteAsync();
        using var client = hote.ClientCookie();
        for (var i = 1; i <= 4; i++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await AuthAide.ConnecterAsync(client, identifiant, "Mauvais-MotDePasse-" + i)).StatusCode);
        }

        Assert.Equal(HttpStatusCode.OK, (await AuthAide.ConnecterAsync(client, identifiant, mdp)).StatusCode);
    }

    [Fact]
    public async Task B1_C3_le_blocage_d_un_identifiant_n_affecte_pas_un_autre()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var (_, bloque, _) = await hote.CreerCompteAsync();
        var (_, libre, mdpLibre) = await hote.CreerCompteAsync();
        using var client = hote.ClientCookie();
        for (var i = 1; i <= 6; i++)
        {
            await AuthAide.ConnecterAsync(client, bloque, "Mauvais-MotDePasse-" + i);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await AuthAide.ConnecterAsync(client, bloque, "Mauvais-MotDePasse-7")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await AuthAide.ConnecterAsync(client, libre, mdpLibre)).StatusCode);
    }

    [Fact]
    public async Task B1_C3_le_blocage_s_applique_aussi_a_un_identifiant_inconnu()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        var inconnu = Aide.Unique("fantome");
        using var client = hote.ClientCookie();
        for (var i = 1; i <= 5; i++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await AuthAide.ConnecterAsync(client, inconnu, "Mauvais-MotDePasse-" + i)).StatusCode);
        }

        Assert.Equal(HttpStatusCode.TooManyRequests, (await AuthAide.ConnecterAsync(client, inconnu, "Mauvais-MotDePasse-6")).StatusCode);
    }

    [Fact]
    public async Task B1_C8_reponses_d_auth_en_camelCase_et_erreurs_en_problem_json()
    {
        await using var hote = await HoteAuth.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        var ok = await AuthAide.ConnecterAsync(client, "admin", HoteAuth.MotDePasseAdmin);
        using (var json = await Json.LireAsync(ok))
        {
            var noms = json.RootElement.EnumerateObject().Select(p => p.Name).Order().ToArray();
            Assert.Equal(new[] { "doitChangerMotDePasse", "id", "identifiant", "personneId", "role" }, noms);
        }

        AuthAide.AssertProblemJson(await client.GetAsync("/api/comptes"), HttpStatusCode.Forbidden);
        AuthAide.AssertProblemJson(await AuthAide.ConnecterAsync(hote.ClientAnonyme(), "admin", "Mauvais-MotDePasse-1"), HttpStatusCode.Unauthorized);
    }
}
