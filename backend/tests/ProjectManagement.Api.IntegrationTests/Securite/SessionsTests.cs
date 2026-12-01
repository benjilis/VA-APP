using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ProjectManagement.Api.Data;

namespace ProjectManagement.Api.IntegrationTests.Securite;

/// <summary>B3-C5 / E1 : invalidation des sessions (SecurityStamp) et durée absolue de 12 h.</summary>
public sealed class SessionsTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private static async Task AssertSessionValideAsync(HttpClient client) =>
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/auth/moi")).StatusCode);

    private static async Task AssertSessionRejeteeAsync(HttpClient client)
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/moi")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/projets")).StatusCode);
    }

    [Fact]
    public async Task B3_C5_E1_desactiver_le_compte_invalide_la_session_ouverte()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (id, _, client) = await hote.CompteConnecteAsync();
        await AssertSessionValideAsync(client);

        using var admin = hote.ClientTest("admin");
        var reponse = await admin.PutAsJsonAsync($"/api/comptes/{id}", new { role = "membre", personneId = (Guid?)null, actif = false });
        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);

        await AssertSessionRejeteeAsync(client);
    }

    [Fact]
    public async Task B3_C5_E1_changer_le_role_invalide_la_session_et_la_reconnexion_donne_le_nouveau_role()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (id, identifiant, client) = await hote.CompteConnecteAsync();
        var avant = hote.LireCompte(id).SecurityStamp;

        using var admin = hote.ClientTest("admin");
        var reponse = await admin.PutAsJsonAsync($"/api/comptes/{id}", new { role = "admin", personneId = (Guid?)null, actif = true });
        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);

        Assert.NotEqual(avant, hote.LireCompte(id).SecurityStamp);
        await AssertSessionRejeteeAsync(client);
        var nouveau = hote.ClientCookie();
        var connexion = await nouveau.PostAsJsonAsync("/api/auth/connexion", new { identifiant, motDePasse = HoteSecurite.MotDePasse });
        Assert.Equal("admin", (await connexion.LireJsonAsync()).GetProperty("role").GetString());
    }

    [Fact]
    public async Task B3_C5_E1_changer_la_personne_liee_invalide_la_session()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.PersonneAsync();
        var (id, _, client) = await hote.CompteConnecteAsync();

        using var admin = hote.ClientTest("admin");
        var reponse = await admin.PutAsJsonAsync($"/api/comptes/{id}", new { role = "membre", personneId = personne.Id, actif = true });
        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);

        await AssertSessionRejeteeAsync(client);
    }

    [Fact]
    public async Task B3_C5_E1_modification_sans_changement_de_droits_garde_le_stamp_et_la_session()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (id, _, client) = await hote.CompteConnecteAsync();
        var avant = hote.LireCompte(id).SecurityStamp;

        using var admin = hote.ClientTest("admin");
        await admin.PutAsJsonAsync($"/api/comptes/{id}", new { role = "membre", personneId = (Guid?)null, actif = true });

        Assert.Equal(avant, hote.LireCompte(id).SecurityStamp);
        await AssertSessionValideAsync(client);
    }

    [Fact]
    public async Task B3_C5_E1_reinitialisation_du_mot_de_passe_par_l_admin_invalide_les_sessions()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (id, _, client) = await hote.CompteConnecteAsync();

        using var admin = hote.ClientTest("admin");
        var reponse = await admin.PostAsJsonAsync($"/api/comptes/{id}/reinitialiser-mot-de-passe", new { nouveau = "Nouveau-MotDePasse-789" });
        Assert.Equal(HttpStatusCode.NoContent, reponse.StatusCode);

        await AssertSessionRejeteeAsync(client);
    }

    [Fact]
    public async Task B3_C5_E1_changement_de_mot_de_passe_par_l_utilisateur_garde_sa_session_et_coupe_les_autres()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (_, identifiant, client) = await hote.CompteConnecteAsync();
        var autreAppareil = hote.ClientCookie();
        await autreAppareil.PostAsJsonAsync("/api/auth/connexion", new { identifiant, motDePasse = HoteSecurite.MotDePasse });
        await AssertSessionValideAsync(autreAppareil);

        var changement = await client.PostAsJsonAsync("/api/auth/mot-de-passe", new { actuel = HoteSecurite.MotDePasse, nouveau = "Tout-Autre-MotDePasse-1" });
        Assert.Equal(HttpStatusCode.NoContent, changement.StatusCode);

        await AssertSessionValideAsync(client);
        await AssertSessionRejeteeAsync(autreAppareil);
    }

    [Fact]
    public async Task B3_C5_E1_compte_supprime_en_base_invalide_la_session()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (id, _, client) = await hote.CompteConnecteAsync();

        using (var scope = hote.Factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Comptes.Remove(db.Comptes.Single(c => c.Id == id));
            await db.SaveChangesAsync();
        }

        await AssertSessionRejeteeAsync(client);
    }

    [Fact]
    public async Task B3_C5_E1_un_stamp_different_en_base_refuse_le_cookie()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (id, _, client) = await hote.CompteConnecteAsync();
        await using (var connexion = new Npgsql.NpgsqlConnection(hote.Factory.Services.GetRequiredService<IConfiguration>()["ConnectionStrings:Default"]))
        {
            await connexion.OpenAsync();
            await using var commande = new Npgsql.NpgsqlCommand("UPDATE comptes SET security_stamp = gen_random_uuid() WHERE id = @i", connexion);
            commande.Parameters.AddWithValue("i", id);
            await commande.ExecuteNonQueryAsync();
        }

        await AssertSessionRejeteeAsync(client);
    }

    [Fact]
    public async Task B3_C5_E1_la_session_expire_apres_12_heures_meme_si_elle_est_renouvelee()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var (_, _, client) = await hote.CompteConnecteAsync();

        // Chaque requête renouvelle le cookie glissant (8 h) : 5 h + 5 h = 10 h, encore valide.
        hote.Horloge.Avancer(TimeSpan.FromHours(5));
        await AssertSessionValideAsync(client);
        hote.Horloge.Avancer(TimeSpan.FromHours(5));
        await AssertSessionValideAsync(client);

        // 13 h après la connexion : le cookie glissant serait encore valide, la durée absolue de 12 h refuse.
        hote.Horloge.Avancer(TimeSpan.FromHours(3));
        await AssertSessionRejeteeAsync(client);
    }
}
