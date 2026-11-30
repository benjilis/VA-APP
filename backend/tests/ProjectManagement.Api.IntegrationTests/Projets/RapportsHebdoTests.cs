using System.Net;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Projets;

/// <summary>B1-C6 / B1-C8 : /api/rapports-hebdo (§2.5).</summary>
public sealed class RapportsHebdoTests(PostgresFixture postgres) : BaseProjetsTests(postgres)
{
    private const string Racine = "/api/rapports-hebdo";
    private static readonly DateOnly Semaine2 = new(2026, 1, 12); // lundi suivant

    // ---------- Lecture ----------
    [Fact]
    public async Task B1_C6_Rapports_liste_filtre_par_projetId()
    {
        var ra = await SemerRapportAsync(A.Id, Lundi);
        var rb = await SemerRapportAsync(B.Id, Lundi);

        var liste = await Liste(Membre(), $"{Racine}?projetId={A.Id}");

        Assert.True(ContientId(liste, ra.Id));
        Assert.False(ContientId(liste, rb.Id));
    }

    [Fact]
    public async Task B1_C6_Rapports_liste_filtre_par_projetId_et_semaine()
    {
        var s1 = await SemerRapportAsync(A.Id, Lundi);
        var s2 = await SemerRapportAsync(A.Id, Semaine2);
        var autre = await SemerRapportAsync(B.Id, Semaine2);

        var liste = await Liste(Membre(), $"{Racine}?projetId={A.Id}&semaine=2026-01-12");

        Assert.True(ContientId(liste, s2.Id));
        Assert.False(ContientId(liste, s1.Id));
        Assert.False(ContientId(liste, autre.Id));
    }

    [Fact]
    public async Task B1_C6_Rapports_liste_filtre_par_semaine_seule()
    {
        var s1 = await SemerRapportAsync(A.Id, Lundi);
        var s2 = await SemerRapportAsync(A.Id, Semaine2);
        var s2b = await SemerRapportAsync(B.Id, Semaine2);

        var liste = await Liste(Admin(), $"{Racine}?semaine=2026-01-12");

        Assert.True(ContientId(liste, s2.Id));
        Assert.True(ContientId(liste, s2b.Id));
        Assert.False(ContientId(liste, s1.Id));
    }

    [Fact]
    public async Task B1_C6_Rapports_get_par_id_forme_camelCase()
    {
        var r1 = await SemerRapportAsync(A.Id, Lundi);

        var r = await Membre().GetAsync($"{Racine}/{r1.Id}");

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(A.Id.ToString(), json.GetProperty("projetId").GetString());
        Assert.Equal("2026-01-05", json.GetProperty("semaine").GetString());
        Assert.Equal("risque initial", json.GetProperty("risques").GetString());
        Assert.Equal("action initiale", json.GetProperty("actions").GetString());
    }

    // ---------- Création / mise à jour ----------
    [Fact]
    public async Task B1_C6_Rapports_creation_par_le_chef_201_location_corps()
    {
        var r = await Post(Chef(), Racine, CorpsRapport(A.Id, "2026-01-12"));

        await AssertCreeAsync(r, Racine);
        var json = await Json(r);
        Assert.Equal("2026-01-12", json.GetProperty("semaine").GetString());
        Assert.Equal("Retard fournisseur", json.GetProperty("risques").GetString());
        var id = Guid.Parse(json.GetProperty("id").GetString()!);
        Assert.Equal(Semaine2, Assert.Single(await RelireAsync<RapportHebdo>(x => x.Id == id)).Semaine);
    }

    [Fact]
    public async Task B1_C6_Rapports_creation_par_l_admin_sur_n_importe_quel_projet()
    {
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, CorpsRapport(B.Id))).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Rapports_creation_sur_le_projet_d_un_autre_chef_403()
    {
        await AssertInterditAsync(await Post(Chef(), Racine, CorpsRapport(B.Id)));
    }

    [Fact]
    public async Task B1_C6_Rapports_creation_par_un_membre_403()
    {
        await AssertInterditAsync(await Post(Membre(), Racine, CorpsRapport(A.Id)));
    }

    [Fact]
    public async Task B1_C6_Rapports_semaine_qui_n_est_pas_un_lundi_400()
    {
        await AssertValidationAsync(await Post(Admin(), Racine, CorpsRapport(A.Id, "2026-01-06")));
        await AssertValidationAsync(await Post(Admin(), Racine, CorpsRapport(A.Id, "2026-01-11"))); // dimanche
    }

    [Fact]
    public async Task B1_C6_Rapports_semaine_non_lundi_400_a_la_modification()
    {
        var r1 = await SemerRapportAsync(A.Id, Lundi);

        await AssertValidationAsync(await Put(Chef(), $"{Racine}/{r1.Id}", CorpsRapport(A.Id, "2026-01-07", r1.Id)));
    }

    [Fact]
    public async Task B1_C6_Rapports_post_sur_un_couple_projet_semaine_existant_met_a_jour_sans_doublon()
    {
        await SemerRapportAsync(A.Id, Lundi);
        var corps = CorpsRapport(A.Id, "2026-01-05");
        corps["risques"] = "Nouveau risque";
        corps["actions"] = "Nouvelle action";

        var r = await Post(Chef(), Racine, corps);

        Assert.True(r.IsSuccessStatusCode, $"statut {(int)r.StatusCode}");
        var json = await Json(r);
        Assert.Equal("Nouveau risque", json.GetProperty("risques").GetString());
        var lignes = await RelireAsync<RapportHebdo>(x => x.ProjetId == A.Id && x.Semaine == Lundi);
        var seule = Assert.Single(lignes);
        Assert.Equal("Nouveau risque", seule.Risques);
        Assert.Equal("Nouvelle action", seule.Actions);
        Assert.Single(await Liste(Chef(), $"{Racine}?projetId={A.Id}&semaine=2026-01-05"));
    }

    [Fact]
    public async Task B1_C6_Rapports_meme_semaine_sur_deux_projets_n_est_pas_un_doublon()
    {
        await SemerRapportAsync(B.Id, Lundi);

        var r = await Post(Admin(), Racine, CorpsRapport(A.Id, "2026-01-05"));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.Single(await RelireAsync<RapportHebdo>(x => x.ProjetId == B.Id));
    }

    [Fact]
    public async Task B1_C6_Rapports_risques_de_2001_caracteres_400_et_2000_acceptes()
    {
        var trop = CorpsRapport(A.Id, "2026-01-12");
        trop["risques"] = new string('r', 2001);
        var limite = CorpsRapport(A.Id, "2026-01-19");
        limite["risques"] = new string('r', 2000);

        await AssertValidationAsync(await Post(Admin(), Racine, trop));
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, limite)).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Rapports_actions_de_2001_caracteres_400_et_2000_acceptes()
    {
        var trop = CorpsRapport(A.Id, "2026-01-12");
        trop["actions"] = new string('a', 2001);
        var limite = CorpsRapport(A.Id, "2026-01-19");
        limite["actions"] = new string('a', 2000);

        await AssertValidationAsync(await Post(Admin(), Racine, trop));
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, limite)).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Rapports_modification_par_le_chef_200()
    {
        var r1 = await SemerRapportAsync(A.Id, Lundi);
        var corps = CorpsRapport(A.Id, "2026-01-05", r1.Id);
        corps["actions"] = "Action modifiée";

        var r = await Put(Chef(), $"{Racine}/{r1.Id}", corps);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal("Action modifiée", (await Json(r)).GetProperty("actions").GetString());
        Assert.Equal("Action modifiée", Assert.Single(await RelireAsync<RapportHebdo>(x => x.Id == r1.Id)).Actions);
    }

    [Fact]
    public async Task B1_C6_Rapports_modification_d_un_autre_projet_ou_par_un_membre_403()
    {
        var rb = await SemerRapportAsync(B.Id, Lundi);
        var ra = await SemerRapportAsync(A.Id, Lundi);

        await AssertInterditAsync(await Put(Chef(), $"{Racine}/{rb.Id}", CorpsRapport(B.Id, "2026-01-05", rb.Id)));
        await AssertInterditAsync(await Put(Membre(), $"{Racine}/{ra.Id}", CorpsRapport(A.Id, "2026-01-05", ra.Id)));
    }

    [Fact]
    public async Task B1_C6_Rapports_suppression_par_le_chef_204()
    {
        var r1 = await SemerRapportAsync(A.Id, Lundi);

        Assert.Equal(HttpStatusCode.NoContent, (await Chef().DeleteAsync($"{Racine}/{r1.Id}")).StatusCode);
        Assert.Empty(await RelireAsync<RapportHebdo>(x => x.Id == r1.Id));
    }

    [Fact]
    public async Task B1_C6_Rapports_suppression_d_un_autre_projet_ou_par_un_membre_403()
    {
        var rb = await SemerRapportAsync(B.Id, Lundi);
        var ra = await SemerRapportAsync(A.Id, Lundi);

        await AssertInterditAsync(await Chef().DeleteAsync($"{Racine}/{rb.Id}"));
        await AssertInterditAsync(await Membre().DeleteAsync($"{Racine}/{ra.Id}"));
    }

    [Fact]
    public async Task B1_C8_Rapports_id_inconnu_404_problemdetails()
    {
        var r1 = await SemerRapportAsync(A.Id, Lundi);

        await Verifier404Async(Racine, r1.Id, id => CorpsRapport(A.Id, "2026-01-05", id));
    }

    [Fact]
    public async Task B1_C8_Rapports_id_du_corps_different_de_l_url_400()
    {
        var r1 = await SemerRapportAsync(A.Id, Lundi);

        await AssertValidationAsync(await Put(Admin(), $"{Racine}/{r1.Id}", CorpsRapport(A.Id, "2026-01-05", Guid.NewGuid())));
    }

    [Fact]
    public async Task B1_C8_Rapports_sans_connexion_401()
    {
        var r1 = await SemerRapportAsync(A.Id, Lundi);

        await Verifier401Async(Racine, r1.Id, CorpsRapport(A.Id));
    }
}
