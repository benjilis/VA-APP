using System.Net;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Projets;

/// <summary>B1-C6 / B1-C8 : /api/projets (§2.5).</summary>
public sealed class ProjetsTests(PostgresFixture postgres) : BaseProjetsTests(postgres)
{
    private const string Racine = "/api/projets";
    private const string MessageNom = "Un projet porte déjà ce nom.";

    private async Task<Projet> SemerAsync(Action<Projet>? modifier = null)
    {
        var p = Graine.NouveauProjet();
        modifier?.Invoke(p);
        await Aide.SauverAsync(F, p);
        return p;
    }

    // ---------- Lecture ----------
    [Fact]
    public async Task B1_C6_Projets_liste_contient_les_projets_et_forme_camelCase()
    {
        var liste = await Liste(Admin(), Racine);

        Assert.True(ContientId(liste, A.Id));
        Assert.True(ContientId(liste, B.Id));
        var a = liste.Single(e => e.GetProperty("id").GetString() == A.Id.ToString());
        Assert.Equal(A.Nom, a.GetProperty("nom").GetString());
        Assert.Equal("Client", a.GetProperty("client").GetString());
        Assert.Equal(P1.Id.ToString(), a.GetProperty("chefDeProjetId").GetString());
        Assert.Equal("provisoire", a.GetProperty("statut").GetString());
        Assert.Equal("2026-01-05", a.GetProperty("dateDebut").GetString());
        Assert.Equal("2026-06-30", a.GetProperty("dateFin").GetString());
        Assert.Equal("aucun", a.GetProperty("typeBudget").GetString());
        Assert.Equal(0m, a.GetProperty("budget").GetDecimal());
        Assert.False(a.GetProperty("facturable").GetBoolean());
        Assert.Equal(string.Empty, a.GetProperty("description").GetString());
        Assert.Equal("#1976d2", a.GetProperty("couleur").GetString());
    }

    [Fact]
    public async Task B1_C6_Projets_liste_filtre_par_statut()
    {
        var termine = await SemerAsync(p => p.Statut = StatutProjet.Termine);

        var liste = await Liste(Admin(), $"{Racine}?statut=termine");

        Assert.True(ContientId(liste, termine.Id));
        Assert.False(ContientId(liste, A.Id));
        Assert.All(liste, e => Assert.Equal("termine", e.GetProperty("statut").GetString()));
    }

    [Fact]
    public async Task B1_C6_Projets_liste_filtre_statut_sans_resultat_est_vide()
    {
        var liste = await Liste(Admin(), $"{Racine}?statut=archive");

        Assert.DoesNotContain(liste, e => e.GetProperty("id").GetString() == A.Id.ToString());
    }

    [Fact]
    public async Task B1_C6_Projets_get_par_id()
    {
        var r = await Membre().GetAsync($"{Racine}/{A.Id}");

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal(A.Id.ToString(), (await Json(r)).GetProperty("id").GetString());
    }

    // ---------- Création ----------
    [Fact]
    public async Task B1_C6_Projets_creation_admin_201_location_et_corps_camelCase()
    {
        var corps = CorpsProjet(chef: P2.Id);

        var r = await Post(Admin(), Racine, corps);

        await AssertCreeAsync(r, Racine);
        var json = await Json(r);
        Assert.Equal(corps["nom"], json.GetProperty("nom").GetString());
        Assert.Equal("heures", json.GetProperty("typeBudget").GetString());
        Assert.Equal(100m, json.GetProperty("budget").GetDecimal());
        Assert.True(json.GetProperty("facturable").GetBoolean());
        Assert.Equal(P2.Id.ToString(), json.GetProperty("chefDeProjetId").GetString());
        var id = Guid.Parse(json.GetProperty("id").GetString()!);
        Assert.Single(await RelireAsync<Projet>(p => p.Id == id));
    }

    [Fact]
    public async Task B1_C6_Projets_creation_par_un_chef_le_rend_chef_meme_si_le_corps_en_indique_un_autre()
    {
        var r = await Post(Chef(), Racine, CorpsProjet(chef: P2.Id));

        await AssertCreeAsync(r, Racine);
        Assert.Equal(P1.Id.ToString(), (await Json(r)).GetProperty("chefDeProjetId").GetString());
    }

    [Fact]
    public async Task B1_C6_Projets_creation_par_un_chef_le_rend_chef_meme_si_le_corps_indique_null()
    {
        var r = await Post(Chef(), Racine, CorpsProjet(chef: null));

        await AssertCreeAsync(r, Racine);
        var json = await Json(r);
        Assert.Equal(P1.Id.ToString(), json.GetProperty("chefDeProjetId").GetString());
        var id = Guid.Parse(json.GetProperty("id").GetString()!);
        Assert.Equal(P1.Id, Assert.Single(await RelireAsync<Projet>(p => p.Id == id)).ChefDeProjetId);
    }

    [Fact]
    public async Task B1_C6_Projets_creation_refusee_403_pour_un_membre()
    {
        await AssertInterditAsync(await Post(Membre(), Racine, CorpsProjet()));
    }

    // ---------- Modification / suppression et droits ----------
    [Fact]
    public async Task B1_C6_Projets_modification_par_le_chef_du_projet_200()
    {
        var corps = CorpsProjet(id: A.Id, chef: P1.Id);
        corps["description"] = "Modifiée";

        var r = await Put(Chef(), $"{Racine}/{A.Id}", corps);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal("Modifiée", (await Json(r)).GetProperty("description").GetString());
        Assert.Equal("Modifiée", Assert.Single(await RelireAsync<Projet>(p => p.Id == A.Id)).Description);
    }

    [Fact]
    public async Task B1_C6_Projets_modification_d_un_projet_d_un_autre_chef_403()
    {
        var r = await Put(Chef(), $"{Racine}/{B.Id}", CorpsProjet(id: B.Id, chef: P2.Id));

        await AssertInterditAsync(r);
        Assert.Equal(string.Empty, Assert.Single(await RelireAsync<Projet>(p => p.Id == B.Id)).Description);
    }

    [Fact]
    public async Task B1_C6_Projets_modification_par_un_membre_403()
    {
        await AssertInterditAsync(await Put(Membre(), $"{Racine}/{A.Id}", CorpsProjet(id: A.Id, chef: P1.Id)));
    }

    [Fact]
    public async Task B1_C6_Projets_modification_par_l_admin_de_n_importe_quel_projet_200()
    {
        var r = await Put(Admin(), $"{Racine}/{B.Id}", CorpsProjet(id: B.Id, chef: P2.Id));

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
    }

    [Fact]
    public async Task B1_C6_Projets_suppression_par_le_chef_du_projet_204()
    {
        var p = await SemerAsync(x => x.ChefDeProjetId = P1.Id);

        var r = await Chef().DeleteAsync($"{Racine}/{p.Id}");

        Assert.Equal(HttpStatusCode.NoContent, r.StatusCode);
        Assert.Empty(await RelireAsync<Projet>(x => x.Id == p.Id));
    }

    [Fact]
    public async Task B1_C6_Projets_suppression_d_un_projet_d_un_autre_chef_403()
    {
        await AssertInterditAsync(await Chef().DeleteAsync($"{Racine}/{B.Id}"));
        Assert.Single(await RelireAsync<Projet>(x => x.Id == B.Id));
    }

    [Fact]
    public async Task B1_C6_Projets_suppression_par_un_membre_403()
    {
        await AssertInterditAsync(await Membre().DeleteAsync($"{Racine}/{A.Id}"));
    }

    [Fact]
    public async Task B1_C6_Projets_suppression_par_l_admin_204()
    {
        var p = await SemerAsync();

        Assert.Equal(HttpStatusCode.NoContent, (await Admin().DeleteAsync($"{Racine}/{p.Id}")).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Projets_suppression_refusee_409_si_le_projet_a_des_phases()
    {
        await SemerPhaseAsync(A.Id);

        await AssertConflitAsync(await Admin().DeleteAsync($"{Racine}/{A.Id}"), MessageUtilise);
    }

    // ---------- Règles ----------
    [Fact]
    public async Task B1_C6_Projets_nom_en_double_parmi_les_non_archives_409()
    {
        var r = await Post(Admin(), Racine, CorpsProjet(nom: A.Nom));

        await AssertConflitAsync(r, MessageNom);
    }

    [Fact]
    public async Task B1_C6_Projets_nom_identique_a_un_projet_archive_accepte()
    {
        var archive = await SemerAsync(p => p.Statut = StatutProjet.Archive);

        var r = await Post(Admin(), Racine, CorpsProjet(nom: archive.Nom));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }

    [Fact]
    public async Task B1_C6_Projets_modification_vers_le_nom_d_un_autre_projet_409()
    {
        await AssertConflitAsync(await Put(Admin(), $"{Racine}/{A.Id}", CorpsProjet(id: A.Id, nom: B.Nom, chef: P1.Id)), MessageNom);
    }

    [Fact]
    public async Task B1_C6_Projets_modification_en_gardant_son_propre_nom_200()
    {
        var r = await Put(Admin(), $"{Racine}/{A.Id}", CorpsProjet(id: A.Id, nom: A.Nom, chef: P1.Id));

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
    }

    [Fact]
    public async Task B1_C6_Projets_date_de_fin_avant_debut_400_message_du_cdc()
    {
        var corps = CorpsProjet();
        corps["dateDebut"] = "2026-03-10";
        corps["dateFin"] = "2026-03-09";

        await AssertValidationAsync(await Post(Admin(), Racine, corps), MessageDates);
    }

    [Fact]
    public async Task B1_C6_Projets_date_de_fin_egale_au_debut_accepte()
    {
        var corps = CorpsProjet();
        corps["dateDebut"] = "2026-03-10";
        corps["dateFin"] = "2026-03-10";

        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, corps)).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Projets_modification_avec_fin_avant_debut_400()
    {
        var corps = CorpsProjet(id: A.Id, chef: P1.Id);
        corps["dateDebut"] = "2026-03-10";
        corps["dateFin"] = "2026-03-09";

        await AssertValidationAsync(await Put(Admin(), $"{Racine}/{A.Id}", corps), MessageDates);
    }

    [Fact]
    public async Task B1_C6_Projets_budget_negatif_400()
    {
        var corps = CorpsProjet();
        corps["budget"] = -1;

        await AssertValidationAsync(await Post(Admin(), Racine, corps));
    }

    [Fact]
    public async Task B1_C6_Projets_budget_zero_accepte()
    {
        var corps = CorpsProjet();
        corps["budget"] = 0;

        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, corps)).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Projets_type_aucun_enregistre_un_budget_a_zero()
    {
        var corps = CorpsProjet();
        corps["typeBudget"] = "aucun";
        corps["budget"] = 500;

        var r = await Post(Admin(), Racine, corps);

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(0m, json.GetProperty("budget").GetDecimal());
        var id = Guid.Parse(json.GetProperty("id").GetString()!);
        Assert.Equal(0m, Assert.Single(await RelireAsync<Projet>(p => p.Id == id)).Budget);
    }

    [Fact]
    public async Task B1_C6_Projets_type_aucun_a_la_modification_remet_le_budget_a_zero()
    {
        var corps = CorpsProjet(id: A.Id, chef: P1.Id);
        corps["typeBudget"] = "aucun";
        corps["budget"] = 700;

        var r = await Put(Admin(), $"{Racine}/{A.Id}", corps);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal(0m, (await Json(r)).GetProperty("budget").GetDecimal());
    }

    [Fact]
    public async Task B1_C6_Projets_nom_vide_400()
    {
        var corps = CorpsProjet();
        corps["nom"] = "";

        await AssertValidationAsync(await Post(Admin(), Racine, corps));
    }

    [Fact]
    public async Task B1_C6_Projets_nom_de_201_caracteres_400_et_200_caracteres_accepte()
    {
        var long201 = CorpsProjet(nom: new string('n', 201));
        var long200 = CorpsProjet(nom: new string('m', 200));

        await AssertValidationAsync(await Post(Admin(), Racine, long201));
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, long200)).StatusCode);
    }

    // ---------- Montants masqués (F24-C4) ----------
    [Fact]
    public async Task B1_C6_Projets_budget_montant_masque_pour_un_membre_visible_pour_chef_et_admin()
    {
        var p = await SemerAsync(x =>
        {
            x.ChefDeProjetId = P1.Id;
            x.TypeBudget = TypeBudget.Montant;
            x.Budget = 12345.67m;
        });

        var membre = await Json(await Membre().GetAsync($"{Racine}/{p.Id}"));
        var chef = await Json(await Chef().GetAsync($"{Racine}/{p.Id}"));
        var admin = await Json(await Admin().GetAsync($"{Racine}/{p.Id}"));

        Assert.Equal(System.Text.Json.JsonValueKind.Null, membre.GetProperty("budget").ValueKind);
        Assert.Equal(12345.67m, chef.GetProperty("budget").GetDecimal());
        Assert.Equal(12345.67m, admin.GetProperty("budget").GetDecimal());
    }

    [Fact]
    public async Task B1_C6_Projets_budget_montant_masque_aussi_dans_la_liste_pour_un_membre()
    {
        var p = await SemerAsync(x =>
        {
            x.TypeBudget = TypeBudget.Montant;
            x.Budget = 999m;
        });

        var liste = await Liste(Membre(), Racine);

        var e = liste.Single(x => x.GetProperty("id").GetString() == p.Id.ToString());
        Assert.Equal(System.Text.Json.JsonValueKind.Null, e.GetProperty("budget").ValueKind);
    }

    [Fact]
    public async Task B1_C6_Projets_budget_heures_visible_pour_un_membre()
    {
        var p = await SemerAsync(x =>
        {
            x.TypeBudget = TypeBudget.Heures;
            x.Budget = 80m;
        });

        var json = await Json(await Membre().GetAsync($"{Racine}/{p.Id}"));

        Assert.Equal(80m, json.GetProperty("budget").GetDecimal());
    }

    // ---------- Conventions (B1-C8) ----------
    [Fact]
    public async Task B1_C8_Projets_id_inconnu_404_problemdetails()
    {
        await Verifier404Async(Racine, A.Id, id => CorpsProjet(id: id));
    }

    [Fact]
    public async Task B1_C8_Projets_id_du_corps_different_de_l_url_400()
    {
        var r = await Put(Admin(), $"{Racine}/{A.Id}", CorpsProjet(id: Guid.NewGuid(), chef: P1.Id));

        await AssertValidationAsync(r);
    }

    [Fact]
    public async Task B1_C8_Projets_sans_connexion_401()
    {
        await Verifier401Async(Racine, A.Id, CorpsProjet());
    }

    [Fact]
    public async Task B1_C8_Projets_corps_invalide_400_problemdetails()
    {
        var r = await Admin().PostAsync(Racine, new StringContent("{ pas du json", System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.Equal(ProblemJson, r.Content.Headers.ContentType?.MediaType);
    }
}
