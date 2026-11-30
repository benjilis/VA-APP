using System.Net;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Projets;

/// <summary>B1-C6 / B1-C8 : /api/jalons (§2.5).</summary>
public sealed class JalonsTests(PostgresFixture postgres) : BaseProjetsTests(postgres)
{
    private const string Racine = "/api/jalons";

    [Fact]
    public async Task B1_C6_Jalons_liste_filtre_par_projetId()
    {
        var ja = await SemerJalonAsync(A.Id);
        var jb = await SemerJalonAsync(B.Id);

        var liste = await Liste(Membre(), $"{Racine}?projetId={A.Id}");

        Assert.True(ContientId(liste, ja.Id));
        Assert.False(ContientId(liste, jb.Id));
    }

    [Fact]
    public async Task B1_C6_Jalons_liste_sans_filtre_contient_tous_les_jalons()
    {
        var ja = await SemerJalonAsync(A.Id);
        var jb = await SemerJalonAsync(B.Id);

        var liste = await Liste(Admin(), Racine);

        Assert.True(ContientId(liste, ja.Id));
        Assert.True(ContientId(liste, jb.Id));
    }

    [Fact]
    public async Task B1_C6_Jalons_get_par_id_forme_camelCase()
    {
        var j = await SemerJalonAsync(A.Id);

        var r = await Membre().GetAsync($"{Racine}/{j.Id}");

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(j.Nom, json.GetProperty("nom").GetString());
        Assert.Equal("2026-01-15", json.GetProperty("date").GetString());
        Assert.Equal("a_venir", json.GetProperty("statut").GetString());
        Assert.Equal(A.Id.ToString(), json.GetProperty("projetId").GetString());
    }

    [Fact]
    public async Task B1_C6_Jalons_creation_par_le_chef_201_location_corps()
    {
        var corps = CorpsJalon(A.Id);
        corps["statut"] = "atteint";

        var r = await Post(Chef(), Racine, corps);

        await AssertCreeAsync(r, Racine);
        var json = await Json(r);
        Assert.Equal("atteint", json.GetProperty("statut").GetString());
        Assert.Equal("2026-02-02", json.GetProperty("date").GetString());
        var id = Guid.Parse(json.GetProperty("id").GetString()!);
        Assert.Equal(StatutJalon.Atteint, Assert.Single(await RelireAsync<Jalon>(x => x.Id == id)).Statut);
    }

    [Fact]
    public async Task B1_C6_Jalons_creation_par_l_admin_sur_n_importe_quel_projet()
    {
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, CorpsJalon(B.Id))).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Jalons_creation_sur_le_projet_d_un_autre_chef_403()
    {
        await AssertInterditAsync(await Post(Chef(), Racine, CorpsJalon(B.Id)));
    }

    [Fact]
    public async Task B1_C6_Jalons_creation_par_un_membre_403()
    {
        await AssertInterditAsync(await Post(Membre(), Racine, CorpsJalon(A.Id)));
    }

    [Fact]
    public async Task B1_C6_Jalons_nom_vide_400()
    {
        var corps = CorpsJalon(A.Id);
        corps["nom"] = "";

        await AssertValidationAsync(await Post(Admin(), Racine, corps));
    }

    [Fact]
    public async Task B1_C6_Jalons_date_absente_400()
    {
        var corps = CorpsJalon(A.Id);
        corps["date"] = null;

        await AssertValidationAsync(await Post(Admin(), Racine, corps));
    }

    [Fact]
    public async Task B1_C6_Jalons_modification_par_le_chef_200()
    {
        var j = await SemerJalonAsync(A.Id);
        var corps = CorpsJalon(A.Id, j.Id);
        corps["statut"] = "manque";

        var r = await Put(Chef(), $"{Racine}/{j.Id}", corps);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal("manque", (await Json(r)).GetProperty("statut").GetString());
        Assert.Equal(StatutJalon.Manque, Assert.Single(await RelireAsync<Jalon>(x => x.Id == j.Id)).Statut);
    }

    [Fact]
    public async Task B1_C6_Jalons_modification_d_un_autre_projet_ou_par_un_membre_403()
    {
        var jb = await SemerJalonAsync(B.Id);
        var ja = await SemerJalonAsync(A.Id);

        await AssertInterditAsync(await Put(Chef(), $"{Racine}/{jb.Id}", CorpsJalon(B.Id, jb.Id)));
        await AssertInterditAsync(await Put(Membre(), $"{Racine}/{ja.Id}", CorpsJalon(A.Id, ja.Id)));
    }

    [Fact]
    public async Task B1_C6_Jalons_suppression_par_le_chef_204()
    {
        var j = await SemerJalonAsync(A.Id);

        Assert.Equal(HttpStatusCode.NoContent, (await Chef().DeleteAsync($"{Racine}/{j.Id}")).StatusCode);
        Assert.Empty(await RelireAsync<Jalon>(x => x.Id == j.Id));
    }

    [Fact]
    public async Task B1_C6_Jalons_suppression_d_un_autre_projet_ou_par_un_membre_403()
    {
        var jb = await SemerJalonAsync(B.Id);
        var ja = await SemerJalonAsync(A.Id);

        await AssertInterditAsync(await Chef().DeleteAsync($"{Racine}/{jb.Id}"));
        await AssertInterditAsync(await Membre().DeleteAsync($"{Racine}/{ja.Id}"));
    }

    [Fact]
    public async Task B1_C8_Jalons_id_inconnu_404_problemdetails()
    {
        var j = await SemerJalonAsync(A.Id);

        await Verifier404Async(Racine, j.Id, id => CorpsJalon(A.Id, id));
    }

    [Fact]
    public async Task B1_C8_Jalons_id_du_corps_different_de_l_url_400()
    {
        var j = await SemerJalonAsync(A.Id);

        await AssertValidationAsync(await Put(Admin(), $"{Racine}/{j.Id}", CorpsJalon(A.Id, Guid.NewGuid())));
    }

    [Fact]
    public async Task B1_C8_Jalons_sans_connexion_401()
    {
        var j = await SemerJalonAsync(A.Id);

        await Verifier401Async(Racine, j.Id, CorpsJalon(A.Id));
    }
}
