using System.Net;
using System.Text.Json;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Projets;

/// <summary>B1-C6 / B1-C8 : /api/modeles (§2.5).</summary>
public sealed class ModelesTests(PostgresFixture postgres) : BaseProjetsTests(postgres)
{
    private const string Racine = "/api/modeles";
    private const string MessageNom = "Un modèle porte déjà ce nom.";

    [Fact]
    public async Task B1_C6_Modeles_liste_visible_par_tous_les_connectes()
    {
        var m = await SemerModeleAsync();

        Assert.True(ContientId(await Liste(Membre(), Racine), m.Id));
        Assert.True(ContientId(await Liste(Chef(), Racine), m.Id));
        Assert.True(ContientId(await Liste(Admin(), Racine), m.Id));
    }

    [Fact]
    public async Task B1_C6_Modeles_get_par_id_forme_camelCase()
    {
        var m = await SemerModeleAsync();

        var r = await Membre().GetAsync($"{Racine}/{m.Id}");

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(m.Nom, json.GetProperty("nom").GetString());
        Assert.Equal("desc", json.GetProperty("description").GetString());
        Assert.Equal(30, json.GetProperty("dureeJours").GetInt32());
        Assert.Equal(JsonValueKind.Array, json.GetProperty("phases").ValueKind);
        Assert.Equal(JsonValueKind.Array, json.GetProperty("jalons").ValueKind);
        Assert.Equal(JsonValueKind.Array, json.GetProperty("taches").ValueKind);
    }

    [Fact]
    public async Task B1_C6_Modeles_creation_par_l_admin_201_location_corps()
    {
        var corps = CorpsModele();

        var r = await Post(Admin(), Racine, corps);

        await AssertCreeAsync(r, Racine);
        Assert.Equal(corps["nom"], (await Json(r)).GetProperty("nom").GetString());
    }

    [Fact]
    public async Task B1_C6_Modeles_creation_par_un_chef_201()
    {
        Assert.Equal(HttpStatusCode.Created, (await Post(Chef(), Racine, CorpsModele())).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Modeles_ecriture_par_un_membre_403()
    {
        var m = await SemerModeleAsync();

        await AssertInterditAsync(await Post(Membre(), Racine, CorpsModele()));
        await AssertInterditAsync(await Put(Membre(), $"{Racine}/{m.Id}", CorpsModele(m.Nom, m.Id)));
        await AssertInterditAsync(await Membre().DeleteAsync($"{Racine}/{m.Id}"));
        Assert.Single(await RelireAsync<ModeleProjet>(x => x.Id == m.Id));
    }

    [Fact]
    public async Task B1_C6_Modeles_modification_et_suppression_par_un_chef()
    {
        var m = await SemerModeleAsync();
        var corps = CorpsModele(m.Nom, m.Id);
        corps["description"] = "Modifiée";

        var put = await Put(Chef(), $"{Racine}/{m.Id}", corps);

        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        Assert.Equal("Modifiée", Assert.Single(await RelireAsync<ModeleProjet>(x => x.Id == m.Id)).Description);
        Assert.Equal(HttpStatusCode.NoContent, (await Chef().DeleteAsync($"{Racine}/{m.Id}")).StatusCode);
        Assert.Empty(await RelireAsync<ModeleProjet>(x => x.Id == m.Id));
    }

    [Fact]
    public async Task B1_C6_Modeles_modification_et_suppression_par_l_admin()
    {
        var m = await SemerModeleAsync();

        Assert.Equal(HttpStatusCode.OK, (await Put(Admin(), $"{Racine}/{m.Id}", CorpsModele(m.Nom, m.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Admin().DeleteAsync($"{Racine}/{m.Id}")).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Modeles_nom_en_double_409()
    {
        var m = await SemerModeleAsync();

        await AssertConflitAsync(await Post(Admin(), Racine, CorpsModele(m.Nom)), MessageNom);
    }

    [Fact]
    public async Task B1_C6_Modeles_modification_vers_le_nom_d_un_autre_modele_409()
    {
        var m1 = await SemerModeleAsync();
        var m2 = await SemerModeleAsync();

        await AssertConflitAsync(await Put(Admin(), $"{Racine}/{m2.Id}", CorpsModele(m1.Nom, m2.Id)), MessageNom);
    }

    [Fact]
    public async Task B1_C6_Modeles_modification_en_gardant_son_propre_nom_200()
    {
        var m = await SemerModeleAsync();

        Assert.Equal(HttpStatusCode.OK, (await Put(Admin(), $"{Racine}/{m.Id}", CorpsModele(m.Nom, m.Id))).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Modeles_nom_de_201_caracteres_400_et_200_acceptes()
    {
        await AssertValidationAsync(await Post(Admin(), Racine, CorpsModele(new string('n', 201))));
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, CorpsModele(new string('m', 200)))).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Modeles_nom_vide_400()
    {
        await AssertValidationAsync(await Post(Admin(), Racine, CorpsModele(string.Empty)));
    }

    [Fact]
    public async Task B1_C6_Modeles_jsonb_restitue_a_l_identique()
    {
        var corps = CorpsModele();

        var reponse = await Post(Admin(), Racine, corps);
        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        var cree = await Json(reponse);
        var id = cree.GetProperty("id").GetString();
        var relu = await Json(await Membre().GetAsync($"{Racine}/{id}"));

        var phase = Assert.Single(relu.GetProperty("phases").EnumerateArray());
        Assert.Equal("ph1", phase.GetProperty("cle").GetString());
        Assert.Equal("Cadrage", phase.GetProperty("nom").GetString());
        Assert.Equal("#1976d2", phase.GetProperty("couleur").GetString());
        Assert.Equal(0, phase.GetProperty("decalageJours").GetInt32());
        Assert.Equal(10, phase.GetProperty("dureeJours").GetInt32());
        Assert.Equal(20.5m, phase.GetProperty("budgetHeures").GetDecimal());
        var jalon = Assert.Single(relu.GetProperty("jalons").EnumerateArray());
        Assert.Equal("Go", jalon.GetProperty("nom").GetString());
        Assert.Equal(10, jalon.GetProperty("decalageJours").GetInt32());
        var tache = Assert.Single(relu.GetProperty("taches").EnumerateArray());
        Assert.Equal("t1", tache.GetProperty("cle").GetString());
        Assert.Equal("ph1", tache.GetProperty("phaseCle").GetString());
        Assert.Equal(3, tache.GetProperty("dureeJours").GetInt32());
        Assert.Equal(12.5m, tache.GetProperty("heuresEstimees").GetDecimal());
        Assert.Equal(0, tache.GetProperty("predecesseurCles").GetArrayLength());
        Assert.Equal(45, relu.GetProperty("dureeJours").GetInt32());
        Assert.Equal("Modèle de test", relu.GetProperty("description").GetString());
    }

    [Fact]
    public async Task B1_C6_Modeles_jsonb_listes_vides_et_champs_nuls_conserves()
    {
        var corps = CorpsModele();
        corps["jalons"] = Array.Empty<object>();
        corps["phases"] = new[] { new { cle = "p", nom = "P", couleur = "#000000", decalageJours = 0, dureeJours = 1, budgetHeures = (decimal?)null } };
        corps["taches"] = new[] { new { cle = "t", nom = "T", phaseCle = (string?)null, decalageJours = 0, dureeJours = 1, heuresEstimees = 1m, predecesseurCles = new[] { "x", "y" } } };

        var reponse = await Post(Admin(), Racine, corps);
        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        var cree = await Json(reponse);
        var id = Guid.Parse(cree.GetProperty("id").GetString()!);

        var enBase = Assert.Single(await RelireAsync<ModeleProjet>(x => x.Id == id));
        Assert.Empty(enBase.Jalons);
        Assert.Null(Assert.Single(enBase.Phases).BudgetHeures);
        var tache = Assert.Single(enBase.Taches);
        Assert.Null(tache.PhaseCle);
        Assert.Equal(["x", "y"], tache.PredecesseurCles);
    }

    [Fact]
    public async Task B1_C8_Modeles_id_inconnu_404_problemdetails()
    {
        var m = await SemerModeleAsync();

        await Verifier404Async(Racine, m.Id, id => CorpsModele(id: id));
    }

    [Fact]
    public async Task B1_C8_Modeles_id_du_corps_different_de_l_url_400()
    {
        var m = await SemerModeleAsync();

        await AssertValidationAsync(await Put(Admin(), $"{Racine}/{m.Id}", CorpsModele(m.Nom, Guid.NewGuid())));
    }

    [Fact]
    public async Task B1_C8_Modeles_sans_connexion_401()
    {
        var m = await SemerModeleAsync();

        await Verifier401Async(Racine, m.Id, CorpsModele());
    }
}
