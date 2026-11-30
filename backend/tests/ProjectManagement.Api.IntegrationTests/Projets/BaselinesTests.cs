using System.Net;
using System.Text.Json;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Projets;

/// <summary>B1-C6 / B1-C8 : /api/baselines (§2.5).</summary>
public sealed class BaselinesTests(PostgresFixture postgres) : BaseProjetsTests(postgres)
{
    private const string Racine = "/api/baselines";

    [Fact]
    public async Task B1_C6_Baselines_liste_filtre_par_projetId()
    {
        var ba = await SemerBaselineAsync(A.Id);
        var bb = await SemerBaselineAsync(B.Id);

        var liste = await Liste(Membre(), $"{Racine}?projetId={A.Id}");

        Assert.True(ContientId(liste, ba.Id));
        Assert.False(ContientId(liste, bb.Id));
    }

    [Fact]
    public async Task B1_C6_Baselines_get_par_id_restitue_les_formes_json_du_front()
    {
        var b = await SemerBaselineAsync(A.Id);

        var r = await Membre().GetAsync($"{Racine}/{b.Id}");

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(A.Id.ToString(), json.GetProperty("projetId").GetString());
        Assert.Equal("2026-01-05", json.GetProperty("dateCreation").GetString());
        var projet = json.GetProperty("projet");
        Assert.Equal("2026-01-05", projet.GetProperty("dateDebut").GetString());
        Assert.Equal("2026-03-06", projet.GetProperty("dateFin").GetString());
        Assert.Equal(120m, projet.GetProperty("heures").GetDecimal());
        var phase = Assert.Single(json.GetProperty("phases").EnumerateArray());
        Assert.Equal(b.Phases[0].PhaseId.ToString(), phase.GetProperty("phaseId").GetString());
        Assert.Equal("Cadrage", phase.GetProperty("nom").GetString());
        Assert.Equal(40m, phase.GetProperty("heures").GetDecimal());
        var tache = Assert.Single(json.GetProperty("taches").EnumerateArray());
        Assert.Equal(b.Taches[0].TacheId.ToString(), tache.GetProperty("tacheId").GetString());
        Assert.Equal(12.5m, tache.GetProperty("heures").GetDecimal());
    }

    [Fact]
    public async Task B1_C6_Baselines_creation_par_le_chef_201_location_et_contenu_jsonb_conserve()
    {
        var corps = CorpsBaseline(A.Id);

        var r = await Post(Chef(), Racine, corps);

        await AssertCreeAsync(r, Racine);
        var json = await Json(r);
        Assert.Equal(250.5m, json.GetProperty("projet").GetProperty("heures").GetDecimal());
        var id = Guid.Parse(json.GetProperty("id").GetString()!);
        var enBase = Assert.Single(await RelireAsync<Baseline>(b => b.Id == id));
        Assert.Equal(250.5m, enBase.Projet.Heures);
        Assert.Equal(new DateOnly(2026, 6, 30), enBase.Projet.DateFin);
        Assert.Equal("Cadrage", Assert.Single(enBase.Phases).Nom);
        Assert.Equal(12.5m, Assert.Single(enBase.Taches).Heures);
    }

    [Fact]
    public async Task B1_C6_Baselines_creation_par_l_admin_sur_n_importe_quel_projet()
    {
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, CorpsBaseline(B.Id))).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Baselines_creation_avec_listes_vides_acceptee()
    {
        var corps = CorpsBaseline(A.Id);
        corps["phases"] = Array.Empty<object>();
        corps["taches"] = Array.Empty<object>();

        var r = await Post(Chef(), Racine, corps);

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(0, json.GetProperty("phases").GetArrayLength());
        Assert.Equal(0, json.GetProperty("taches").GetArrayLength());
    }

    [Fact]
    public async Task B1_C6_Baselines_creation_sur_le_projet_d_un_autre_chef_403()
    {
        await AssertInterditAsync(await Post(Chef(), Racine, CorpsBaseline(B.Id)));
    }

    [Fact]
    public async Task B1_C6_Baselines_creation_par_un_membre_403()
    {
        await AssertInterditAsync(await Post(Membre(), Racine, CorpsBaseline(A.Id)));
    }

    [Fact]
    public async Task B1_C6_Baselines_un_post_pour_un_projet_qui_en_a_deja_une_la_remplace()
    {
        var ancienne = await SemerBaselineAsync(A.Id);
        var corps = CorpsBaseline(A.Id);
        corps["projet"] = new { dateDebut = "2026-02-02", dateFin = "2026-09-30", heures = 999 };

        var r = await Post(Chef(), Racine, corps);

        Assert.True(r.IsSuccessStatusCode, $"statut {(int)r.StatusCode}");
        var lignes = await RelireAsync<Baseline>(b => b.ProjetId == A.Id);
        var seule = Assert.Single(lignes);
        Assert.Equal(999m, seule.Projet.Heures);
        Assert.Equal(new DateOnly(2026, 9, 30), seule.Projet.DateFin);
        var liste = await Liste(Chef(), $"{Racine}?projetId={A.Id}");
        Assert.Single(liste);
        Assert.NotNull(ancienne);
    }

    [Fact]
    public async Task B1_C6_Baselines_remplacer_la_baseline_d_un_projet_n_affecte_pas_celle_d_un_autre()
    {
        await SemerBaselineAsync(A.Id);
        var autre = await SemerBaselineAsync(B.Id);

        var r = await Post(Chef(), Racine, CorpsBaseline(A.Id));

        Assert.True(r.IsSuccessStatusCode);
        Assert.Single(await RelireAsync<Baseline>(b => b.Id == autre.Id));
        Assert.Single(await RelireAsync<Baseline>(b => b.ProjetId == B.Id));
    }

    [Fact]
    public async Task B1_C6_Baselines_modification_par_le_chef_200()
    {
        var b = await SemerBaselineAsync(A.Id);
        var corps = CorpsBaseline(A.Id, b.Id);
        corps["projet"] = new { dateDebut = "2026-01-05", dateFin = "2026-06-30", heures = 321 };

        var r = await Put(Chef(), $"{Racine}/{b.Id}", corps);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal(321m, (await Json(r)).GetProperty("projet").GetProperty("heures").GetDecimal());
        Assert.Equal(321m, Assert.Single(await RelireAsync<Baseline>(x => x.Id == b.Id)).Projet.Heures);
    }

    [Fact]
    public async Task B1_C6_Baselines_modification_d_un_autre_projet_ou_par_un_membre_403()
    {
        var bb = await SemerBaselineAsync(B.Id);
        var ba = await SemerBaselineAsync(A.Id);

        await AssertInterditAsync(await Put(Chef(), $"{Racine}/{bb.Id}", CorpsBaseline(B.Id, bb.Id)));
        await AssertInterditAsync(await Put(Membre(), $"{Racine}/{ba.Id}", CorpsBaseline(A.Id, ba.Id)));
    }

    [Fact]
    public async Task B1_C6_Baselines_suppression_par_le_chef_204()
    {
        var b = await SemerBaselineAsync(A.Id);

        Assert.Equal(HttpStatusCode.NoContent, (await Chef().DeleteAsync($"{Racine}/{b.Id}")).StatusCode);
        Assert.Empty(await RelireAsync<Baseline>(x => x.Id == b.Id));
    }

    [Fact]
    public async Task B1_C6_Baselines_suppression_d_un_autre_projet_ou_par_un_membre_403()
    {
        var bb = await SemerBaselineAsync(B.Id);
        var ba = await SemerBaselineAsync(A.Id);

        await AssertInterditAsync(await Chef().DeleteAsync($"{Racine}/{bb.Id}"));
        await AssertInterditAsync(await Membre().DeleteAsync($"{Racine}/{ba.Id}"));
    }

    [Fact]
    public async Task B1_C8_Baselines_id_inconnu_404_problemdetails()
    {
        var b = await SemerBaselineAsync(A.Id);

        await Verifier404Async(Racine, b.Id, id => CorpsBaseline(A.Id, id));
    }

    [Fact]
    public async Task B1_C8_Baselines_id_du_corps_different_de_l_url_400()
    {
        var b = await SemerBaselineAsync(A.Id);

        await AssertValidationAsync(await Put(Admin(), $"{Racine}/{b.Id}", CorpsBaseline(A.Id, Guid.NewGuid())));
    }

    [Fact]
    public async Task B1_C8_Baselines_sans_connexion_401()
    {
        var b = await SemerBaselineAsync(A.Id);

        await Verifier401Async(Racine, b.Id, CorpsBaseline(A.Id));
    }

    [Fact]
    public async Task B1_C8_Baselines_dates_serialisees_au_format_aaaa_mm_jj()
    {
        var b = await SemerBaselineAsync(A.Id);

        var json = await Json(await Admin().GetAsync($"{Racine}/{b.Id}"));

        Assert.Equal(JsonValueKind.String, json.GetProperty("dateCreation").ValueKind);
        Assert.Matches(@"^\d{4}-\d{2}-\d{2}$", json.GetProperty("dateCreation").GetString()!);
    }
}
