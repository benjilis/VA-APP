using System.Net;
using System.Text.Json;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>B1-C5 / B1-C8 : /api/jours-feries (§2.4), filtre <c>?lieuId=</c>, unicité (lieu, date).</summary>
public sealed class JoursFeriesTests(PostgresFixture postgres) : ReferentielBase(postgres)
{
    private const string Route = "/api/jours-feries";
    private const string MessageDoublon = "Un jour férié existe déjà à cette date pour ce lieu.";
    private static readonly string[] Proprietes = ["id", "lieuId", "date", "libelle"];

    private static object CorpsPour(Guid lieuId, string date, string libelle = "Jour férié", Guid? id = null) =>
        new { id, lieuId, date, libelle };

    private async Task<JsonElement> CreerAsync(Guid lieuId, string date, string libelle = "Jour férié")
    {
        using var c = Admin();
        var reponse = await PostAsync(c, Route, CorpsPour(lieuId, date, libelle));
        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        return await LireAsync(reponse);
    }

    // ---------- Nominal ----------

    [Fact]
    public async Task B1_C5_Creer_renvoie_201_Location_et_corps_conforme()
    {
        var lieu = await Graine.LieuAsync(Factory);
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(lieu.Id, "2026-12-25", "Noël"));

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        var corps = await LireAsync(reponse);
        AssertForme(corps, Proprietes);
        Assert.Equal(lieu.Id, Guid.Parse(Chaine(corps, "lieuId")));
        Assert.Equal("2026-12-25", Chaine(corps, "date"));
        Assert.Equal("Noël", Chaine(corps, "libelle"));
        AssertLocation(reponse, Route, IdDe(corps));
    }

    [Fact]
    public async Task B1_C8_Creer_puis_lire_par_id()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var cree = await CreerAsync(lieu.Id, "2026-05-01", "Fête du travail");
        using var c = Admin();

        var reponse = await c.GetAsync($"{Route}/{IdDe(cree)}");

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var lu = await LireAsync(reponse);
        AssertForme(lu, Proprietes);
        Assert.Equal("2026-05-01", Chaine(lu, "date"));
        Assert.Equal("Fête du travail", Chaine(lu, "libelle"));
    }

    [Fact]
    public async Task B1_C5_Lister_sans_filtre_contient_les_jours_de_plusieurs_lieux()
    {
        var l1 = await Graine.LieuAsync(Factory);
        var l2 = await Graine.LieuAsync(Factory);
        var a = await CreerAsync(l1.Id, "2026-01-01");
        var b = await CreerAsync(l2.Id, "2026-01-01");
        using var c = Admin();

        var liste = await LireAsync(await c.GetAsync(Route));

        var ids = liste.EnumerateArray().Select(IdDe).ToList();
        Assert.Contains(IdDe(a), ids);
        Assert.Contains(IdDe(b), ids);
        Assert.All(liste.EnumerateArray(), e => AssertForme(e, Proprietes));
    }

    [Fact]
    public async Task B1_C5_Filtre_lieuId_ne_renvoie_que_les_jours_du_lieu()
    {
        var l1 = await Graine.LieuAsync(Factory);
        var l2 = await Graine.LieuAsync(Factory);
        var a = await CreerAsync(l1.Id, "2026-07-14");
        var b = await CreerAsync(l1.Id, "2026-08-15");
        var autre = await CreerAsync(l2.Id, "2026-07-14");
        using var c = Admin();

        var reponse = await c.GetAsync($"{Route}?lieuId={l1.Id}");

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var liste = await LireAsync(reponse);
        var ids = liste.EnumerateArray().Select(IdDe).ToList();
        Assert.Equal(new[] { IdDe(a), IdDe(b) }.Order(), ids.Order());
        Assert.DoesNotContain(IdDe(autre), ids);
        Assert.All(liste.EnumerateArray(), e => Assert.Equal(l1.Id, Guid.Parse(Chaine(e, "lieuId"))));
    }

    [Fact]
    public async Task B1_C5_Filtre_lieuId_d_un_lieu_sans_jour_ferie_renvoie_une_liste_vide()
    {
        var lieu = await Graine.LieuAsync(Factory);
        using var c = Admin();

        var reponse = await c.GetAsync($"{Route}?lieuId={lieu.Id}");

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        Assert.Equal(0, (await LireAsync(reponse)).GetArrayLength());
    }

    [Fact]
    public async Task B1_C5_Modifier_renvoie_200_et_persiste()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var cree = await CreerAsync(lieu.Id, "2026-11-11", "Armistice");
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(lieu.Id, "2026-11-12", "Armistice (pont)", id));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var relu = await LireAsync(await c.GetAsync($"{Route}/{id}"));
        Assert.Equal("2026-11-12", Chaine(relu, "date"));
        Assert.Equal("Armistice (pont)", Chaine(relu, "libelle"));
    }

    [Fact]
    public async Task B1_C5_Supprimer_renvoie_204_puis_404()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var cree = await CreerAsync(lieu.Id, "2026-04-06");
        var id = IdDe(cree);
        using var c = Admin();

        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync($"{Route}/{id}")).StatusCode);
        await AssertNonTrouveAsync(await c.GetAsync($"{Route}/{id}"));
    }

    // ---------- Unicité (lieu, date) ----------

    [Fact]
    public async Task B1_C5_Doublon_lieu_et_date_409_avec_le_message_du_contrat()
    {
        var lieu = await Graine.LieuAsync(Factory);
        await CreerAsync(lieu.Id, "2026-12-25", "Noël");
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(lieu.Id, "2026-12-25", "Autre libellé"));

        await AssertConflitAsync(reponse, MessageDoublon);
    }

    [Fact]
    public async Task B1_C5_Meme_date_dans_un_autre_lieu_est_accepte()
    {
        var l1 = await Graine.LieuAsync(Factory);
        var l2 = await Graine.LieuAsync(Factory);
        await CreerAsync(l1.Id, "2026-12-25");
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(l2.Id, "2026-12-25"));

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
    }

    [Fact]
    public async Task B1_C5_Modifier_vers_une_date_deja_prise_pour_le_lieu_409()
    {
        var lieu = await Graine.LieuAsync(Factory);
        await CreerAsync(lieu.Id, "2026-03-01");
        var cree = await CreerAsync(lieu.Id, "2026-03-02");
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(lieu.Id, "2026-03-01", "x", id));

        await AssertConflitAsync(reponse, MessageDoublon);
    }

    [Fact]
    public async Task B1_C5_Modifier_sans_changer_lieu_ni_date_n_est_pas_un_doublon()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var cree = await CreerAsync(lieu.Id, "2026-09-09", "avant");
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(lieu.Id, "2026-09-09", "après", id));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
    }

    // ---------- Validation ----------

    [Fact]
    public async Task B1_C5_Lieu_inconnu_400()
    {
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(Guid.NewGuid(), "2026-12-25"));

        await AssertErreurChampAsync(reponse, "lieuId");
    }

    [Fact]
    public async Task B1_C5_Libelle_de_201_caracteres_400()
    {
        var lieu = await Graine.LieuAsync(Factory);
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(lieu.Id, "2026-12-25", new string('l', 201)));

        await AssertErreurChampAsync(reponse, "libelle");
    }

    // ---------- Conventions ----------

    [Fact]
    public async Task B1_C8_Id_inconnu_404_en_ProblemDetails_sur_GET_PUT_DELETE()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var inconnu = Guid.NewGuid();
        using var c = Admin();

        await AssertNonTrouveAsync(await c.GetAsync($"{Route}/{inconnu}"));
        await AssertNonTrouveAsync(await PutAsync(c, $"{Route}/{inconnu}", CorpsPour(lieu.Id, "2026-01-01", "x", inconnu)));
        await AssertNonTrouveAsync(await c.DeleteAsync($"{Route}/{inconnu}"));
    }

    [Fact]
    public async Task B1_C8_Modifier_avec_id_du_corps_different_de_l_url_400()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var cree = await CreerAsync(lieu.Id, "2026-02-02");
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{IdDe(cree)}", CorpsPour(lieu.Id, "2026-02-02", "x", Guid.NewGuid()));

        await AssertProblemeAsync(reponse, HttpStatusCode.BadRequest);
    }

    // ---------- Droits ----------

    [Fact]
    public async Task B1_C5_Lecture_autorisee_pour_admin_chef_et_membre_y_compris_filtree()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var cree = await CreerAsync(lieu.Id, "2026-10-10");

        foreach (var client in new[] { Admin(), Chef(), Membre() })
        {
            using (client)
            {
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(Route)).StatusCode);
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"{Route}?lieuId={lieu.Id}")).StatusCode);
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"{Route}/{IdDe(cree)}")).StatusCode);
            }
        }
    }

    [Fact]
    public async Task B1_C5_Ecriture_refusee_403_au_chef_de_projet_et_au_membre()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var cree = await CreerAsync(lieu.Id, "2026-06-06");
        var id = IdDe(cree);

        foreach (var client in new[] { Chef(), Membre() })
        {
            using (client)
            {
                await AssertInterditAsync(await PostAsync(client, Route, CorpsPour(lieu.Id, "2026-06-07")));
                await AssertInterditAsync(await PutAsync(client, $"{Route}/{id}", CorpsPour(lieu.Id, "2026-06-08", "x", id)));
                await AssertInterditAsync(await client.DeleteAsync($"{Route}/{id}"));
            }
        }

        using var admin = Admin();
        Assert.Equal("2026-06-06", Chaine(await LireAsync(await admin.GetAsync($"{Route}/{id}")), "date"));
    }

    [Fact]
    public async Task B1_C8_Sans_connexion_401_sur_toutes_les_routes()
    {
        var id = Guid.NewGuid();
        using var c = Anonyme();

        AssertNonConnecte(await c.GetAsync(Route));
        AssertNonConnecte(await c.GetAsync($"{Route}/{id}"));
        AssertNonConnecte(await PostAsync(c, Route, CorpsPour(Guid.NewGuid(), "2026-01-01")));
        AssertNonConnecte(await PutAsync(c, $"{Route}/{id}", CorpsPour(Guid.NewGuid(), "2026-01-01", "x", id)));
        AssertNonConnecte(await c.DeleteAsync($"{Route}/{id}"));
    }
}
