using System.Net;
using System.Text.Json;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Projets;

/// <summary>B1-C6 / B1-C8 : /api/taches (§2.5).</summary>
public sealed class TachesTests(PostgresFixture postgres) : BaseProjetsTests(postgres)
{
    private const string Racine = "/api/taches";

    private static List<Guid> Preds(JsonElement json) =>
        [.. json.GetProperty("predecesseurIds").EnumerateArray().Select(e => Guid.Parse(e.GetString()!))];

    private async Task<List<Guid>> PredsEnBaseAsync(Guid tacheId) =>
        [.. Assert.Single(await RelireAsync<Tache>(t => t.Id == tacheId)).PredecesseurIds];

    // ---------- Lecture ----------
    [Fact]
    public async Task B1_C6_Taches_liste_filtre_par_projetId()
    {
        var ta = await SemerTacheAsync(A.Id);
        var tb = await SemerTacheAsync(B.Id);

        var liste = await Liste(Membre(), $"{Racine}?projetId={A.Id}");

        Assert.True(ContientId(liste, ta.Id));
        Assert.False(ContientId(liste, tb.Id));
    }

    [Fact]
    public async Task B1_C6_Taches_liste_sans_filtre_contient_toutes_les_taches()
    {
        var ta = await SemerTacheAsync(A.Id);
        var tb = await SemerTacheAsync(B.Id);

        var liste = await Liste(Admin(), Racine);

        Assert.True(ContientId(liste, ta.Id));
        Assert.True(ContientId(liste, tb.Id));
    }

    [Fact]
    public async Task B1_C6_Taches_get_par_id_forme_camelCase_avec_predecesseurs()
    {
        var t1 = await SemerTacheAsync(A.Id);
        var t2 = await SemerTacheAsync(A.Id, null, t1.Id);

        var r = await Membre().GetAsync($"{Racine}/{t2.Id}");

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(t2.Nom, json.GetProperty("nom").GetString());
        Assert.Equal(A.Id.ToString(), json.GetProperty("projetId").GetString());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("phaseId").ValueKind);
        Assert.Equal(JsonValueKind.Null, json.GetProperty("personneId").ValueKind);
        Assert.Equal("2026-01-05", json.GetProperty("dateDebut").GetString());
        Assert.Equal("2026-01-10", json.GetProperty("dateFin").GetString());
        Assert.Equal(8m, json.GetProperty("heuresEstimees").GetDecimal());
        Assert.Equal("a_faire", json.GetProperty("statut").GetString());
        Assert.Equal([t1.Id], Preds(json));
    }

    // ---------- Création / modification ----------
    [Fact]
    public async Task B1_C6_Taches_creation_par_le_chef_201_location_corps_avec_predecesseur()
    {
        var t1 = await SemerTacheAsync(A.Id);
        var phase = await SemerPhaseAsync(A.Id);
        var corps = CorpsTache(A.Id, predecesseurs: [t1.Id], phaseId: phase.Id);
        corps["personneId"] = PMembre.Id;

        var r = await Post(Chef(), Racine, corps);

        await AssertCreeAsync(r, Racine);
        var json = await Json(r);
        Assert.Equal([t1.Id], Preds(json));
        Assert.Equal(phase.Id.ToString(), json.GetProperty("phaseId").GetString());
        Assert.Equal(PMembre.Id.ToString(), json.GetProperty("personneId").GetString());
        Assert.Equal(16m, json.GetProperty("heuresEstimees").GetDecimal());
        var id = Guid.Parse(json.GetProperty("id").GetString()!);
        Assert.Equal([t1.Id], await PredsEnBaseAsync(id));
    }

    [Fact]
    public async Task B1_C6_Taches_creation_par_l_admin_sur_n_importe_quel_projet()
    {
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, CorpsTache(B.Id))).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Taches_creation_sur_le_projet_d_un_autre_chef_403()
    {
        await AssertInterditAsync(await Post(Chef(), Racine, CorpsTache(B.Id)));
    }

    [Fact]
    public async Task B1_C6_Taches_creation_par_un_membre_403()
    {
        await AssertInterditAsync(await Post(Membre(), Racine, CorpsTache(A.Id)));
    }

    [Fact]
    public async Task B1_C6_Taches_modification_par_le_chef_200_remplace_les_predecesseurs()
    {
        var t1 = await SemerTacheAsync(A.Id);
        var t2 = await SemerTacheAsync(A.Id);
        var t3 = await SemerTacheAsync(A.Id, null, t1.Id);
        var corps = CorpsTache(A.Id, t3.Id, [t2.Id]);
        corps["statut"] = "en_cours";

        var r = await Put(Chef(), $"{Racine}/{t3.Id}", corps);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await Json(r);
        Assert.Equal("en_cours", json.GetProperty("statut").GetString());
        Assert.Equal([t2.Id], Preds(json));
        Assert.Equal([t2.Id], await PredsEnBaseAsync(t3.Id));
    }

    [Fact]
    public async Task B1_C6_Taches_modification_d_un_autre_projet_ou_par_un_membre_403()
    {
        var tb = await SemerTacheAsync(B.Id);
        var ta = await SemerTacheAsync(A.Id);

        await AssertInterditAsync(await Put(Chef(), $"{Racine}/{tb.Id}", CorpsTache(B.Id, tb.Id)));
        await AssertInterditAsync(await Put(Membre(), $"{Racine}/{ta.Id}", CorpsTache(A.Id, ta.Id)));
    }

    // ---------- Suppression ----------
    [Fact]
    public async Task B1_C6_Taches_suppression_par_le_chef_204()
    {
        var t = await SemerTacheAsync(A.Id);

        Assert.Equal(HttpStatusCode.NoContent, (await Chef().DeleteAsync($"{Racine}/{t.Id}")).StatusCode);
        Assert.Empty(await RelireAsync<Tache>(x => x.Id == t.Id));
    }

    [Fact]
    public async Task B1_C6_Taches_suppression_d_un_autre_projet_ou_par_un_membre_403()
    {
        var tb = await SemerTacheAsync(B.Id);
        var ta = await SemerTacheAsync(A.Id);

        await AssertInterditAsync(await Chef().DeleteAsync($"{Racine}/{tb.Id}"));
        await AssertInterditAsync(await Membre().DeleteAsync($"{Racine}/{ta.Id}"));
    }

    [Fact]
    public async Task B1_C6_Taches_suppression_retire_la_tache_des_predecesseurs_de_ses_successeurs()
    {
        var t1 = await SemerTacheAsync(A.Id);
        var t2 = await SemerTacheAsync(A.Id);
        var succ = await SemerTacheAsync(A.Id, null, t1.Id, t2.Id);

        var r = await Chef().DeleteAsync($"{Racine}/{t1.Id}");

        Assert.Equal(HttpStatusCode.NoContent, r.StatusCode);
        Assert.Equal([t2.Id], await PredsEnBaseAsync(succ.Id));
        var json = await Json(await Chef().GetAsync($"{Racine}/{succ.Id}"));
        Assert.Equal([t2.Id], Preds(json));
    }

    // ---------- Règles ----------
    [Fact]
    public async Task B1_C6_Taches_date_de_fin_avant_debut_400_message_du_cdc()
    {
        var corps = CorpsTache(A.Id);
        corps["dateDebut"] = "2026-02-10";
        corps["dateFin"] = "2026-02-09";

        await AssertValidationAsync(await Post(Admin(), Racine, corps), MessageDates);
    }

    [Fact]
    public async Task B1_C6_Taches_date_de_fin_egale_au_debut_accepte()
    {
        var corps = CorpsTache(A.Id);
        corps["dateDebut"] = "2026-02-10";
        corps["dateFin"] = "2026-02-10";

        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, corps)).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Taches_heures_negatives_400()
    {
        var corps = CorpsTache(A.Id);
        corps["heuresEstimees"] = -0.5;

        await AssertValidationAsync(await Post(Admin(), Racine, corps));
    }

    [Fact]
    public async Task B1_C6_Taches_heures_nulles_acceptees()
    {
        var corps = CorpsTache(A.Id);
        corps["heuresEstimees"] = 0;

        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, corps)).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Taches_nom_vide_400()
    {
        var corps = CorpsTache(A.Id);
        corps["nom"] = "";

        await AssertValidationAsync(await Post(Admin(), Racine, corps));
    }

    [Fact]
    public async Task B1_C6_Taches_predecesseur_d_un_autre_projet_400()
    {
        var etrangere = await SemerTacheAsync(B.Id);

        var r = await Post(Admin(), Racine, CorpsTache(A.Id, predecesseurs: [etrangere.Id]));

        await AssertValidationAsync(r);
    }

    [Fact]
    public async Task B1_C6_Taches_predecesseur_d_un_autre_projet_400_a_la_modification()
    {
        var etrangere = await SemerTacheAsync(B.Id);
        var t = await SemerTacheAsync(A.Id);

        var r = await Put(Admin(), $"{Racine}/{t.Id}", CorpsTache(A.Id, t.Id, [etrangere.Id]));

        await AssertValidationAsync(r);
        Assert.Empty(await PredsEnBaseAsync(t.Id));
    }

    [Fact]
    public async Task B1_C6_Taches_cycle_a_deux_taches_409()
    {
        var t1 = await SemerTacheAsync(A.Id);
        var t2 = await SemerTacheAsync(A.Id, null, t1.Id);

        var r = await Put(Chef(), $"{Racine}/{t1.Id}", CorpsTache(A.Id, t1.Id, [t2.Id]));

        await AssertConflitAsync(r, MessageBoucle);
        Assert.Empty(await PredsEnBaseAsync(t1.Id));
    }

    [Fact]
    public async Task B1_C6_Taches_cycle_a_trois_taches_409()
    {
        var t1 = await SemerTacheAsync(A.Id);
        var t2 = await SemerTacheAsync(A.Id, null, t1.Id);
        var t3 = await SemerTacheAsync(A.Id, null, t2.Id);

        var r = await Put(Chef(), $"{Racine}/{t1.Id}", CorpsTache(A.Id, t1.Id, [t3.Id]));

        await AssertConflitAsync(r, MessageBoucle);
    }

    [Fact]
    public async Task B1_C6_Taches_dependance_sur_elle_meme_409()
    {
        var t = await SemerTacheAsync(A.Id);

        var r = await Put(Chef(), $"{Racine}/{t.Id}", CorpsTache(A.Id, t.Id, [t.Id]));

        await AssertConflitAsync(r, MessageBoucle);
    }

    [Fact]
    public async Task B1_C6_Taches_dependances_en_losange_sans_cycle_acceptees()
    {
        var racine = await SemerTacheAsync(A.Id);
        var gauche = await SemerTacheAsync(A.Id, null, racine.Id);
        var droite = await SemerTacheAsync(A.Id, null, racine.Id);

        var r = await Post(Chef(), Racine, CorpsTache(A.Id, predecesseurs: [gauche.Id, droite.Id]));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }

    // ---------- Conventions (B1-C8) ----------
    [Fact]
    public async Task B1_C8_Taches_id_inconnu_404_problemdetails()
    {
        var t = await SemerTacheAsync(A.Id);

        await Verifier404Async(Racine, t.Id, id => CorpsTache(A.Id, id));
    }

    [Fact]
    public async Task B1_C8_Taches_id_du_corps_different_de_l_url_400()
    {
        var t = await SemerTacheAsync(A.Id);

        await AssertValidationAsync(await Put(Admin(), $"{Racine}/{t.Id}", CorpsTache(A.Id, Guid.NewGuid())));
    }

    [Fact]
    public async Task B1_C8_Taches_sans_connexion_401()
    {
        var t = await SemerTacheAsync(A.Id);

        await Verifier401Async(Racine, t.Id, CorpsTache(A.Id));
    }
}
