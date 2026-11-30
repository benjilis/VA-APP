using System.Net;
using System.Text.Json;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>
/// Tests communs aux référentiels « à nom » (compétences, profils, équipes, lieux) : CRUD, conventions §2.2, droits §2.4.
/// Les classes dérivées fournissent la route, la forme JSON et le message de doublon (null = pas de règle d'unicité).
/// </summary>
public abstract class ReferentielNomBase(PostgresFixture postgres) : ReferentielBase(postgres)
{
    protected abstract string Route { get; }

    /// <summary>Propriétés JSON exactes de la ressource (camelCase, modèle du front).</summary>
    protected abstract string[] Proprietes { get; }

    protected abstract string? MessageDoublon { get; }

    /// <summary>Corps complet pour le nom donné ; <paramref name="id"/> renseigné pour un PUT.</summary>
    protected abstract object CorpsPour(string nom, Guid? id = null);

    protected async Task<JsonElement> CreerAsync(string? nom = null)
    {
        using var c = Admin();
        var reponse = await PostAsync(c, Route, CorpsPour(nom ?? Aide.Unique("nom")));
        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        return await LireAsync(reponse);
    }

    // ---------- Nominal ----------

    [Fact]
    public async Task B1_C5_Creer_renvoie_201_Location_et_corps_conforme()
    {
        using var c = Admin();
        var nom = Aide.Unique("nom");

        var reponse = await PostAsync(c, Route, CorpsPour(nom));

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        var corps = await LireAsync(reponse);
        AssertForme(corps, Proprietes);
        Assert.Equal(nom, Chaine(corps, "nom"));
        AssertLocation(reponse, Route, IdDe(corps));
    }

    [Fact]
    public async Task B1_C8_Creer_puis_lire_par_id_renvoie_la_meme_ressource()
    {
        var cree = await CreerAsync();
        using var c = Admin();

        var reponse = await c.GetAsync($"{Route}/{IdDe(cree)}");

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var lu = await LireAsync(reponse);
        AssertForme(lu, Proprietes);
        Assert.Equal(IdDe(cree), IdDe(lu));
        Assert.Equal(Chaine(cree, "nom"), Chaine(lu, "nom"));
    }

    [Fact]
    public async Task B1_C5_Lister_contient_les_ressources_creees()
    {
        var a = await CreerAsync();
        var b = await CreerAsync();
        using var c = Admin();

        var reponse = await c.GetAsync(Route);

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var liste = await LireAsync(reponse);
        var ids = liste.EnumerateArray().Select(IdDe).ToList();
        Assert.Contains(IdDe(a), ids);
        Assert.Contains(IdDe(b), ids);
        Assert.All(liste.EnumerateArray(), e => AssertForme(e, Proprietes));
    }

    [Fact]
    public async Task B1_C5_Modifier_renvoie_200_et_persiste()
    {
        var cree = await CreerAsync();
        var id = IdDe(cree);
        var nouveau = Aide.Unique("renomme");
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(nouveau, id));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var corps = await LireAsync(reponse);
        Assert.Equal(nouveau, Chaine(corps, "nom"));
        var relu = await LireAsync(await c.GetAsync($"{Route}/{id}"));
        Assert.Equal(nouveau, Chaine(relu, "nom"));
    }

    [Fact]
    public async Task B1_C5_Supprimer_renvoie_204_puis_404()
    {
        var cree = await CreerAsync();
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await c.DeleteAsync($"{Route}/{id}");

        Assert.Equal(HttpStatusCode.NoContent, reponse.StatusCode);
        await AssertNonTrouveAsync(await c.GetAsync($"{Route}/{id}"));
    }

    // ---------- Limites ----------

    [Fact]
    public async Task B1_C5_Nom_de_200_caracteres_accepte()
    {
        using var c = Admin();
        var nom = new string('n', 190) + Guid.NewGuid().ToString("N")[..10];

        var reponse = await PostAsync(c, Route, CorpsPour(nom));

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
    }

    [Fact]
    public async Task B1_C5_Nom_de_201_caracteres_rejete_en_400()
    {
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(new string('n', 201)));

        await AssertErreurChampAsync(reponse, "nom");
    }

    [Fact]
    public async Task B1_C5_Modifier_sans_changer_le_nom_n_est_pas_un_doublon()
    {
        var cree = await CreerAsync();
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(Chaine(cree, "nom"), id));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
    }

    // ---------- Erreurs de validation et de convention ----------

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task B1_C5_Nom_obligatoire_400_avec_errors(string nom)
    {
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(nom));

        await AssertErreurChampAsync(reponse, "nom");
    }

    [Fact]
    public async Task B1_C5_Modifier_avec_nom_vide_400()
    {
        var cree = await CreerAsync();
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour("", id));

        await AssertErreurChampAsync(reponse, "nom");
    }

    [Fact]
    public async Task B1_C8_Id_inconnu_404_en_ProblemDetails_sur_GET_PUT_DELETE()
    {
        var inconnu = Guid.NewGuid();
        using var c = Admin();

        await AssertNonTrouveAsync(await c.GetAsync($"{Route}/{inconnu}"));
        await AssertNonTrouveAsync(await PutAsync(c, $"{Route}/{inconnu}", CorpsPour(Aide.Unique("x"), inconnu)));
        await AssertNonTrouveAsync(await c.DeleteAsync($"{Route}/{inconnu}"));
    }

    [Fact]
    public async Task B1_C8_Modifier_avec_id_du_corps_different_de_l_url_400()
    {
        var cree = await CreerAsync();
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{IdDe(cree)}", CorpsPour(Aide.Unique("x"), Guid.NewGuid()));

        await AssertProblemeAsync(reponse, HttpStatusCode.BadRequest);
    }

    // ---------- Unicité ----------

    [Fact]
    public async Task B1_C5_Doublon_sans_casse_ni_accents_409_avec_le_message_du_contrat()
    {
        if (MessageDoublon is null) return; // pas de règle d'unicité pour cette ressource
        var graine = Guid.NewGuid().ToString("N");
        using var c = Admin();
        Assert.Equal(HttpStatusCode.Created, (await PostAsync(c, Route, CorpsPour($"Développement {graine}"))).StatusCode);

        await AssertConflitAsync(await PostAsync(c, Route, CorpsPour($"Développement {graine}")), MessageDoublon);
        await AssertConflitAsync(await PostAsync(c, Route, CorpsPour($"DÉVELOPPEMENT {graine}")), MessageDoublon);
        await AssertConflitAsync(await PostAsync(c, Route, CorpsPour($"developpement {graine}")), MessageDoublon);
    }

    [Fact]
    public async Task B1_C5_Modifier_vers_le_nom_d_une_autre_ressource_409()
    {
        if (MessageDoublon is null) return;
        var autre = await CreerAsync();
        var cree = await CreerAsync();
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(Chaine(autre, "nom").ToUpperInvariant(), id));

        await AssertConflitAsync(reponse, MessageDoublon);
    }

    // ---------- Droits ----------

    [Fact]
    public async Task B1_C5_Lecture_autorisee_pour_admin_chef_et_membre()
    {
        var cree = await CreerAsync();
        var id = IdDe(cree);

        foreach (var client in new[] { Admin(), Chef(), Membre() })
        {
            using (client)
            {
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(Route)).StatusCode);
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"{Route}/{id}")).StatusCode);
            }
        }
    }

    [Fact]
    public async Task B1_C5_Ecriture_refusee_403_au_chef_de_projet_et_au_membre()
    {
        var cree = await CreerAsync();
        var id = IdDe(cree);

        foreach (var client in new[] { Chef(), Membre() })
        {
            using (client)
            {
                await AssertInterditAsync(await PostAsync(client, Route, CorpsPour(Aide.Unique("x"))));
                await AssertInterditAsync(await PutAsync(client, $"{Route}/{id}", CorpsPour(Aide.Unique("x"), id)));
                await AssertInterditAsync(await client.DeleteAsync($"{Route}/{id}"));
            }
        }

        using var admin = Admin();
        var relu = await LireAsync(await admin.GetAsync($"{Route}/{id}"));
        Assert.Equal(Chaine(cree, "nom"), Chaine(relu, "nom"));
    }

    [Fact]
    public async Task B1_C8_Sans_connexion_401_sur_toutes_les_routes()
    {
        var id = Guid.NewGuid();
        using var c = Anonyme();

        AssertNonConnecte(await c.GetAsync(Route));
        AssertNonConnecte(await c.GetAsync($"{Route}/{id}"));
        AssertNonConnecte(await PostAsync(c, Route, CorpsPour(Aide.Unique("x"))));
        AssertNonConnecte(await PutAsync(c, $"{Route}/{id}", CorpsPour(Aide.Unique("x"), id)));
        AssertNonConnecte(await c.DeleteAsync($"{Route}/{id}"));
    }
}
