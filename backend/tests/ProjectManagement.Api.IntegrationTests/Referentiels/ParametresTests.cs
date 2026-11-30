using System.Net;
using System.Text.Json;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>B1-C5 / B1-C8 : /api/parametres (§2.4), ressource singleton (GET + PUT, pas d'id).</summary>
public sealed class ParametresTests(PostgresFixture postgres) : ReferentielBase(postgres)
{
    private const string Route = "/api/parametres";
    private static readonly string[] Proprietes = ["joursOuvres", "heuresParJourDefaut", "tauxUtilisationCible"];

    private static object CorpsPour(int[]? jours = null, decimal heures = 7m, int taux = 80) =>
        new { joursOuvres = jours ?? [1, 2, 3, 4, 5], heuresParJourDefaut = heures, tauxUtilisationCible = taux };

    /// <summary>Remet la base dans l'état « aucune ligne de paramètres » (les tests de la classe sont séquentiels).</summary>
    private async Task ViderAsync() => await Aide.RequeteAsync(Cs, "DELETE FROM parametres");

    private static int[] Jours(JsonElement e) => [.. e.GetProperty("joursOuvres").EnumerateArray().Select(x => x.GetInt32())];

    // ---------- Nominal ----------

    [Fact]
    public async Task B1_C5_Sans_ligne_GET_renvoie_les_valeurs_par_defaut()
    {
        await ViderAsync();
        using var c = Admin();

        var reponse = await c.GetAsync(Route);

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var corps = await LireAsync(reponse);
        AssertForme(corps, Proprietes);
        Assert.Equal(new[] { 1, 2, 3, 4, 5 }, Jours(corps));
        Assert.Equal(7m, corps.GetProperty("heuresParJourDefaut").GetDecimal());
        Assert.Equal(80, corps.GetProperty("tauxUtilisationCible").GetInt32());
    }

    [Fact]
    public async Task B1_C5_Modifier_renvoie_200_et_GET_relit_les_nouvelles_valeurs()
    {
        await ViderAsync();
        using var c = Admin();

        var reponse = await PutAsync(c, Route, CorpsPour([1, 2, 3, 4], 6.5m, 75));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var corps = await LireAsync(reponse);
        AssertForme(corps, Proprietes);
        Assert.Equal(new[] { 1, 2, 3, 4 }, Jours(corps));
        var relu = await LireAsync(await c.GetAsync(Route));
        Assert.Equal(new[] { 1, 2, 3, 4 }, Jours(relu));
        Assert.Equal(6.5m, relu.GetProperty("heuresParJourDefaut").GetDecimal());
        Assert.Equal(75, relu.GetProperty("tauxUtilisationCible").GetInt32());
    }

    [Fact]
    public async Task B1_C5_Modifier_deux_fois_ne_cree_qu_une_seule_ligne()
    {
        await ViderAsync();
        using var c = Admin();

        Assert.Equal(HttpStatusCode.OK, (await PutAsync(c, Route, CorpsPour(taux: 60))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await PutAsync(c, Route, CorpsPour(taux: 70))).StatusCode);

        Assert.Equal(1L, await Aide.ScalaireAsync(Cs, "SELECT count(*) FROM parametres"));
        Assert.Equal(70, (await LireAsync(await c.GetAsync(Route))).GetProperty("tauxUtilisationCible").GetInt32());
    }

    [Fact]
    public async Task B1_C5_Le_GET_ne_modifie_pas_le_contenu_servi_apres_un_PUT()
    {
        await ViderAsync();
        using var c = Admin();
        await PutAsync(c, Route, CorpsPour([2, 3], 8m, 90));

        var premier = await LireAsync(await c.GetAsync(Route));
        var second = await LireAsync(await c.GetAsync(Route));

        Assert.Equal(premier.ToString(), second.ToString());
        Assert.Equal(new[] { 2, 3 }, Jours(second));
    }

    // ---------- Limites ----------

    [Theory]
    [InlineData(0.5)]
    [InlineData(24)]
    public async Task B1_C5_Heures_par_jour_aux_bornes_acceptees(double heures)
    {
        using var c = Admin();

        Assert.Equal(HttpStatusCode.OK, (await PutAsync(c, Route, CorpsPour(heures: (decimal)heures))).StatusCode);
    }

    [Theory]
    [InlineData(0.4)]
    [InlineData(0)]
    [InlineData(24.1)]
    public async Task B1_C5_Heures_par_jour_hors_bornes_400(double heures)
    {
        using var c = Admin();

        await AssertErreurChampAsync(await PutAsync(c, Route, CorpsPour(heures: (decimal)heures)), "heuresParJourDefaut");
    }

    [Theory]
    [InlineData(1)]
    [InlineData(100)]
    public async Task B1_C5_Taux_d_utilisation_aux_bornes_accepte(int taux)
    {
        using var c = Admin();

        Assert.Equal(HttpStatusCode.OK, (await PutAsync(c, Route, CorpsPour(taux: taux))).StatusCode);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(101)]
    [InlineData(-5)]
    public async Task B1_C5_Taux_d_utilisation_hors_bornes_400(int taux)
    {
        using var c = Admin();

        await AssertErreurChampAsync(await PutAsync(c, Route, CorpsPour(taux: taux)), "tauxUtilisationCible");
    }

    [Fact]
    public async Task B1_C5_Un_seul_jour_ouvre_est_accepte()
    {
        using var c = Admin();

        Assert.Equal(HttpStatusCode.OK, (await PutAsync(c, Route, CorpsPour([7]))).StatusCode);
    }

    // ---------- Erreurs ----------

    [Fact]
    public async Task B1_C5_Aucun_jour_ouvre_400_avec_le_message_du_contrat()
    {
        await ViderAsync();
        using var c = Admin();

        var reponse = await PutAsync(c, Route, CorpsPour([]));

        await AssertErreurChampAsync(reponse, "joursOuvres", "Cochez au moins un jour ouvré.");
        Assert.Equal(new[] { 1, 2, 3, 4, 5 }, Jours(await LireAsync(await c.GetAsync(Route))));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(8)]
    public async Task B1_C5_Jour_ouvre_hors_de_1_a_7_400(int jour)
    {
        using var c = Admin();

        await AssertErreurChampAsync(await PutAsync(c, Route, CorpsPour([1, jour])), "joursOuvres");
    }

    // ---------- Droits ----------

    [Fact]
    public async Task B1_C5_Lecture_autorisee_pour_admin_chef_et_membre()
    {
        foreach (var client in new[] { Admin(), Chef(), Membre() })
        {
            using (client)
            {
                var reponse = await client.GetAsync(Route);
                Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
                AssertForme(await LireAsync(reponse), Proprietes);
            }
        }
    }

    [Fact]
    public async Task B1_C5_Modification_refusee_403_au_chef_de_projet_et_au_membre()
    {
        await ViderAsync();
        using var admin = Admin();
        await PutAsync(admin, Route, CorpsPour(taux: 65));

        foreach (var client in new[] { Chef(), Membre() })
        {
            using (client)
            {
                await AssertInterditAsync(await PutAsync(client, Route, CorpsPour(taux: 99)));
            }
        }

        Assert.Equal(65, (await LireAsync(await admin.GetAsync(Route))).GetProperty("tauxUtilisationCible").GetInt32());
    }

    [Fact]
    public async Task B1_C8_Sans_connexion_401_sur_GET_et_PUT()
    {
        using var c = Anonyme();

        AssertNonConnecte(await c.GetAsync(Route));
        AssertNonConnecte(await PutAsync(c, Route, CorpsPour()));
    }
}
