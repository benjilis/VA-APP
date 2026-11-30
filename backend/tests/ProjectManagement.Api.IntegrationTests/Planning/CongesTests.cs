using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Planning;

/// <summary>B1-C7 (règles, approbation et droits des congés, §2.6) et B1-C8 (conventions §2.2).</summary>
public sealed class CongesTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private string Cs => postgres.ConnectionString;

    private static object Corps(Guid personneId, string debut = "2026-03-09", string fin = "2026-03-11", double? heures = null, string statut = "en_attente", Guid? id = null) => new
    {
        id = id ?? Guid.NewGuid(),
        personneId,
        type = "conges_payes",
        dateDebut = debut,
        dateFin = fin,
        heuresParJour = heures,
        statut,
        note = "",
        motifRefus = (string?)null,
    };

    private static async Task<List<string>> IdsAsync(HttpClient c, string url) => (await (await c.GetAsync(url)).JsonAsync()).Ids();

    // ---------- Conventions (B1-C8) ----------

    [Fact]
    public async Task B1_C8_Conges_sans_connexion_401()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var anonyme = m.Anonyme();
        var c = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.GetAsync("/api/conges")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.PostAsync("/api/conges", Corps(m.P2.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.PostAsync($"/api/conges/{c.Id}/approuver", new { })).StatusCode);
    }

    [Fact]
    public async Task B1_C8_Conge_creation_201_Location_et_corps_camelCase()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-09", "2026-03-11", 4));

        var json = await r.JsonAsync();
        var id = json.GetProperty("id").GetString()!;
        r.AssertLocation(id);
        Assert.Equal(m.P2.Id.ToString(), json.GetProperty("personneId").GetString());
        Assert.Equal("conges_payes", json.GetProperty("type").GetString());
        Assert.Equal("2026-03-09", json.GetProperty("dateDebut").GetString());
        Assert.Equal("2026-03-11", json.GetProperty("dateFin").GetString());
        Assert.Equal(4, json.GetProperty("heuresParJour").GetDouble());
        Assert.Equal("en_attente", json.GetProperty("statut").GetString());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("motifRefus").ValueKind);
        Assert.Equal("", json.GetProperty("note").GetString());
        Assert.Equal(4m, (await Aide.LireAsync<Conge>(m.F, Guid.Parse(id))).HeuresParJour);
    }

    [Fact]
    public async Task B1_C8_Conge_journee_entiere_heuresParJour_null_conserve()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.Equal(JsonValueKind.Null, (await r.JsonAsync()).GetProperty("heuresParJour").ValueKind);
    }

    [Fact]
    public async Task B1_C8_Conge_lecture_par_id_et_404()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var c = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");

        var r = await admin.GetAsync($"/api/conges/{c.Id}");
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal(c.Id.ToString(), (await r.JsonAsync()).GetProperty("id").GetString());

        await (await admin.GetAsync($"/api/conges/{Guid.NewGuid()}")).AssertProblemeAsync(HttpStatusCode.NotFound);
        var inconnu = Guid.NewGuid();
        await (await admin.PutAsync($"/api/conges/{inconnu}", Corps(m.P2.Id, id: inconnu))).AssertProblemeAsync(HttpStatusCode.NotFound);
        await (await admin.DeleteAsync($"/api/conges/{Guid.NewGuid()}")).AssertProblemeAsync(HttpStatusCode.NotFound);
        await (await admin.PostAsync($"/api/conges/{Guid.NewGuid()}/approuver", new { })).AssertProblemeAsync(HttpStatusCode.NotFound);
        await (await admin.PostAsync($"/api/conges/{Guid.NewGuid()}/refuser", new { motif = "x" })).AssertProblemeAsync(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task B1_C8_Conge_PUT_200_et_id_du_corps_different_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var c = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");

        var ok = await admin.PutAsync($"/api/conges/{c.Id}", Corps(m.P2.Id, "2026-03-09", "2026-03-13", 3, id: c.Id));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal("2026-03-13", (await ok.JsonAsync()).GetProperty("dateFin").GetString());
        Assert.Equal(Dates.D("2026-03-13"), (await Aide.LireAsync<Conge>(m.F, c.Id)).DateFin);

        var ko = await admin.PutAsync($"/api/conges/{c.Id}", Corps(m.P2.Id, id: Guid.NewGuid()));
        await ko.AssertValidationAsync();
    }

    [Fact]
    public async Task B1_C8_Conge_DELETE_204_puis_404()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var c = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/conges/{c.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/conges/{c.Id}")).StatusCode);
    }

    // ---------- Liste, filtres, visibilité (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Conges_filtres_personne_et_statut()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var enAttente = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");
        var approuve = await m.CongeAsync(m.P2, "2026-03-16", "2026-03-17", StatutConge.Approuve);
        var autre = await m.CongeAsync(m.P3, "2026-03-09", "2026-03-10");

        var tous = await IdsAsync(admin, "/api/conges");
        Assert.Contains(enAttente.Id.ToString(), tous);
        Assert.Contains(autre.Id.ToString(), tous);

        var deP2 = await IdsAsync(admin, $"/api/conges?personneId={m.P2.Id}");
        Assert.Equal(2, deP2.Count);
        Assert.DoesNotContain(autre.Id.ToString(), deP2);

        Assert.Equal([approuve.Id.ToString()], await IdsAsync(admin, $"/api/conges?personneId={m.P2.Id}&statut=approuve"));
        Assert.Equal([enAttente.Id.ToString()], await IdsAsync(admin, $"/api/conges?personneId={m.P2.Id}&statut=en_attente"));
    }

    [Fact]
    public async Task B1_C7_Conges_un_membre_ne_voit_que_les_siens_meme_sans_filtre()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var sien = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");
        var autre = await m.CongeAsync(m.P3, "2026-03-09", "2026-03-10");

        var sansFiltre = await IdsAsync(membre, "/api/conges");
        Assert.Contains(sien.Id.ToString(), sansFiltre);
        Assert.DoesNotContain(autre.Id.ToString(), sansFiltre);

        var visantAutrui = await IdsAsync(membre, $"/api/conges?personneId={m.P3.Id}");
        Assert.DoesNotContain(autre.Id.ToString(), visantAutrui);
    }

    [Fact]
    public async Task B1_C7_Conges_chef_et_admin_voient_tout()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var chef = m.Chef();
        using var admin = m.Admin();
        var c2 = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");
        var c3 = await m.CongeAsync(m.P3, "2026-03-09", "2026-03-10");

        foreach (var client in new[] { chef, admin })
        {
            var ids = await IdsAsync(client, "/api/conges");
            Assert.Contains(c2.Id.ToString(), ids);
            Assert.Contains(c3.Id.ToString(), ids);
        }
    }

    // ---------- Création et droits (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Conge_membre_cree_pour_lui_statut_force_en_attente_meme_si_corps_approuve()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();

        var r = await membre.PostAsync("/api/conges", Corps(m.P2.Id, statut: "approuve"));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        var json = await r.JsonAsync();
        Assert.Equal("en_attente", json.GetProperty("statut").GetString());
        Assert.Equal(StatutConge.EnAttente, (await Aide.LireAsync<Conge>(m.F, Guid.Parse(json.GetProperty("id").GetString()!))).Statut);
    }

    [Fact]
    public async Task B1_C7_Conge_statut_force_en_attente_aussi_pour_admin_et_refuse()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, statut: "refuse"));

        Assert.Equal("en_attente", (await r.JsonAsync()).GetProperty("statut").GetString());
    }

    [Fact]
    public async Task B1_C7_Conge_membre_ne_peut_pas_creer_pour_un_autre_403()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();

        await (await membre.PostAsync("/api/conges", Corps(m.P3.Id))).AssertInterditAsync();
    }

    [Fact]
    public async Task B1_C7_Conge_admin_cree_pour_autrui_201()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsync("/api/conges", Corps(m.P3.Id))).StatusCode);
    }

    [Fact]
    public async Task B1_C7_Conge_membre_modifie_et_supprime_les_siens_pas_ceux_d_autrui()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var sien = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");
        var autre = await m.CongeAsync(m.P3, "2026-03-09", "2026-03-10");

        var maj = await membre.PutAsync($"/api/conges/{sien.Id}", Corps(m.P2.Id, "2026-03-09", "2026-03-12", id: sien.Id));
        Assert.Equal(HttpStatusCode.OK, maj.StatusCode);

        await (await membre.PutAsync($"/api/conges/{autre.Id}", Corps(m.P3.Id, "2026-03-09", "2026-03-12", id: autre.Id))).AssertInterditAsync();
        await (await membre.DeleteAsync($"/api/conges/{autre.Id}")).AssertInterditAsync();
        Assert.Equal(Dates.D("2026-03-10"), (await Aide.LireAsync<Conge>(m.F, autre.Id)).DateFin);

        Assert.Equal(HttpStatusCode.NoContent, (await membre.DeleteAsync($"/api/conges/{sien.Id}")).StatusCode);
    }

    [Fact]
    public async Task B1_C7_Conge_membre_ne_peut_pas_rattacher_son_conge_a_un_autre_403()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var sien = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");

        var r = await membre.PutAsync($"/api/conges/{sien.Id}", Corps(m.P3.Id, id: sien.Id));

        await r.AssertInterditAsync();
        Assert.Equal(m.P2.Id, (await Aide.LireAsync<Conge>(m.F, sien.Id)).PersonneId);
    }

    // ---------- Règles métier (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Conge_chevauchement_avec_un_conge_non_refuse_409()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        await m.CongeAsync(m.P2, "2026-03-09", "2026-03-13");

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-12", "2026-03-18"));

        await r.AssertConflitAsync("Un congé existe déjà sur cette période.");
    }

    [Fact]
    public async Task B1_C7_Conge_chevauchement_d_un_seul_jour_en_bordure_409()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        await m.CongeAsync(m.P2, "2026-03-09", "2026-03-13", StatutConge.Approuve);

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-13", "2026-03-13"));

        await r.AssertConflitAsync("Un congé existe déjà sur cette période.");
    }

    [Fact]
    public async Task B1_C7_Conge_un_conge_refuse_ne_bloque_pas()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        await m.CongeAsync(m.P2, "2026-03-09", "2026-03-13", StatutConge.Refuse);

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-09", "2026-03-13"));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }

    [Fact]
    public async Task B1_C7_Conge_periode_adjacente_ou_autre_personne_ne_bloque_pas()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        await m.CongeAsync(m.P2, "2026-03-09", "2026-03-13");

        var adjacente = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-16", "2026-03-17"));
        var autrePersonne = await admin.PostAsync("/api/conges", Corps(m.P3.Id, "2026-03-09", "2026-03-13"));

        Assert.Equal(HttpStatusCode.Created, adjacente.StatusCode);
        Assert.Equal(HttpStatusCode.Created, autrePersonne.StatusCode);
    }

    [Fact]
    public async Task B1_C7_Conge_la_modification_ne_entre_pas_en_conflit_avec_lui_meme_mais_avec_un_autre_oui()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var c = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-11");
        await m.CongeAsync(m.P2, "2026-03-16", "2026-03-18");

        var soiMeme = await admin.PutAsync($"/api/conges/{c.Id}", Corps(m.P2.Id, "2026-03-10", "2026-03-12", id: c.Id));
        Assert.Equal(HttpStatusCode.OK, soiMeme.StatusCode);

        var autre = await admin.PutAsync($"/api/conges/{c.Id}", Corps(m.P2.Id, "2026-03-10", "2026-03-17", id: c.Id));
        await autre.AssertConflitAsync("Un congé existe déjà sur cette période.");
    }

    [Fact]
    public async Task B1_C7_Conge_periode_uniquement_sur_un_week_end_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        // 2026-03-14 samedi, 2026-03-15 dimanche (jours ouvrés lundi-vendredi).
        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-14", "2026-03-15"));

        await r.AssertValidationAsync("Cette période ne contient aucun jour ouvré.");
    }

    [Fact]
    public async Task B1_C7_Conge_periode_a_cheval_sur_un_week_end_acceptee()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        // vendredi 13 -> lundi 16 : contient des jours ouvrés.
        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-13", "2026-03-16"));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }

    [Fact]
    public async Task B1_C7_Conge_fin_avant_debut_400_message_du_CDC()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-11", "2026-03-10"));

        await r.AssertValidationAsync("La date de fin doit être postérieure ou égale à la date de début.");
    }

    [Fact]
    public async Task B1_C7_Conge_heures_par_jour_superieures_a_celles_de_la_personne_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        // La personne travaille 7,5 h/jour.
        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, heures: 8));

        await r.AssertValidationAsync();
    }

    [Fact]
    public async Task B1_C7_Conge_heures_par_jour_egales_a_celles_de_la_personne_acceptees()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, heures: 7.5));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }

    [Fact]
    public async Task B1_C7_Conge_personne_inexistante_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/conges", Corps(Guid.NewGuid()));

        await r.AssertValidationAsync();
    }

    // ---------- Approbation et refus (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Conge_chef_et_admin_approuvent_200()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var chef = m.Chef();
        using var admin = m.Admin();
        var c1 = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");
        var c2 = await m.CongeAsync(m.P3, "2026-03-09", "2026-03-10");

        var r1 = await chef.PostAsync($"/api/conges/{c1.Id}/approuver", new { });
        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);
        Assert.Equal("approuve", (await r1.JsonAsync()).GetProperty("statut").GetString());

        var r2 = await admin.PostAsync($"/api/conges/{c2.Id}/approuver", new { });
        Assert.Equal(HttpStatusCode.OK, r2.StatusCode);
        Assert.Equal("approuve", (await r2.JsonAsync()).GetProperty("statut").GetString());

        Assert.Equal(StatutConge.Approuve, (await Aide.LireAsync<Conge>(m.F, c1.Id)).Statut);
    }

    [Fact]
    public async Task B1_C7_Conge_membre_ne_peut_pas_approuver_ni_refuser_403_meme_son_propre_conge()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var sien = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");

        await (await membre.PostAsync($"/api/conges/{sien.Id}/approuver", new { })).AssertInterditAsync();
        await (await membre.PostAsync($"/api/conges/{sien.Id}/refuser", new { motif = "non" })).AssertInterditAsync();

        Assert.Equal(StatutConge.EnAttente, (await Aide.LireAsync<Conge>(m.F, sien.Id)).Statut);
    }

    [Fact]
    public async Task B1_C7_Conge_refus_avec_motif_enregistre_le_motif()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var chef = m.Chef();
        var c = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");

        var r = await chef.PostAsync($"/api/conges/{c.Id}/refuser", new { motif = "Période de livraison" });

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await r.JsonAsync();
        Assert.Equal("refuse", json.GetProperty("statut").GetString());
        Assert.Equal("Période de livraison", json.GetProperty("motifRefus").GetString());
        var relu = await Aide.LireAsync<Conge>(m.F, c.Id);
        Assert.Equal(StatutConge.Refuse, relu.Statut);
        Assert.Equal("Période de livraison", relu.MotifRefus);
    }

    [Fact]
    public async Task B1_C7_Conge_refus_sans_motif_motifRefus_null()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var c = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-10");

        var r = await admin.PostAsync($"/api/conges/{c.Id}/refuser", new { });

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await r.JsonAsync();
        Assert.Equal("refuse", json.GetProperty("statut").GetString());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("motifRefus").ValueKind);
        Assert.Null((await Aide.LireAsync<Conge>(m.F, c.Id)).MotifRefus);
    }

    [Fact]
    public async Task B1_C7_Conge_un_conge_refuse_libere_la_periode()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var c = await m.CongeAsync(m.P2, "2026-03-09", "2026-03-13");
        await admin.PostAsync($"/api/conges/{c.Id}/refuser", new { motif = "non" });

        var r = await admin.PostAsync("/api/conges", Corps(m.P2.Id, "2026-03-09", "2026-03-13"));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }
}
