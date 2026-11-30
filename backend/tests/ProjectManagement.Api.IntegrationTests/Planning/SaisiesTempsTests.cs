using System.Net;
using System.Text.Json;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Planning;

/// <summary>B1-C7 (règles et droits des saisies de temps, §2.6) et B1-C8 (conventions §2.2).</summary>
public sealed class SaisiesTempsTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private const string Url = "/api/saisies-temps";
    private const string MessageTotal = "Le total d'une journée ne peut pas dépasser 24 heures.";

    private string Cs => postgres.ConnectionString;

    private static object Corps(Guid personneId, Guid projetId, string date = "2026-03-09", double heures = 4, Guid? affectationId = null, Guid? id = null) => new
    {
        id = id ?? Guid.NewGuid(),
        personneId,
        projetId,
        affectationId,
        date,
        heures,
    };

    private static async Task<List<string>> IdsAsync(HttpClient c, string url) => (await (await c.GetAsync(url)).JsonAsync()).Ids();

    // ---------- Conventions (B1-C8) ----------

    [Fact]
    public async Task B1_C8_Saisies_sans_connexion_401()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var anonyme = m.Anonyme();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.GetAsync(Url)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.PostAsync(Url, Corps(m.P2.Id, m.A.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.DeleteAsync($"{Url}/{Guid.NewGuid()}")).StatusCode);
    }

    [Fact]
    public async Task B1_C8_Saisie_creation_201_Location_et_corps_camelCase()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var aff = await m.AffectationAsync(m.A, m.P2);

        var r = await admin.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 3.75, aff.Id));

        var json = await r.JsonAsync();
        var id = json.GetProperty("id").GetString()!;
        r.AssertLocation(id);
        Assert.Equal(m.P2.Id.ToString(), json.GetProperty("personneId").GetString());
        Assert.Equal(m.A.Id.ToString(), json.GetProperty("projetId").GetString());
        Assert.Equal(aff.Id.ToString(), json.GetProperty("affectationId").GetString());
        Assert.Equal("2026-03-09", json.GetProperty("date").GetString());
        Assert.Equal(3.75, json.GetProperty("heures").GetDouble());
        Assert.Equal(3.75m, (await Aide.LireAsync<SaisieTemps>(m.F, Guid.Parse(id))).Heures);
    }

    [Fact]
    public async Task B1_C8_Saisie_sans_affectation_affectationId_null()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync(Url, Corps(m.P2.Id, m.A.Id));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.Equal(JsonValueKind.Null, (await r.JsonAsync()).GetProperty("affectationId").ValueKind);
    }

    [Fact]
    public async Task B1_C8_Saisie_lecture_par_id_et_404()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var s = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 4);

        var r = await admin.GetAsync($"{Url}/{s.Id}");
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal(s.Id.ToString(), (await r.JsonAsync()).GetProperty("id").GetString());

        await (await admin.GetAsync($"{Url}/{Guid.NewGuid()}")).AssertProblemeAsync(HttpStatusCode.NotFound);
        var inconnu = Guid.NewGuid();
        await (await admin.PutAsync($"{Url}/{inconnu}", Corps(m.P2.Id, m.A.Id, id: inconnu))).AssertProblemeAsync(HttpStatusCode.NotFound);
        await (await admin.DeleteAsync($"{Url}/{Guid.NewGuid()}")).AssertProblemeAsync(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task B1_C8_Saisie_PUT_200_et_id_du_corps_different_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var s = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 4);

        var ok = await admin.PutAsync($"{Url}/{s.Id}", Corps(m.P2.Id, m.A.Id, "2026-03-09", 6, id: s.Id));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal(6, (await ok.JsonAsync()).GetProperty("heures").GetDouble());
        Assert.Equal(6m, (await Aide.LireAsync<SaisieTemps>(m.F, s.Id)).Heures);

        var ko = await admin.PutAsync($"{Url}/{s.Id}", Corps(m.P2.Id, m.A.Id, id: Guid.NewGuid()));
        await ko.AssertValidationAsync();
    }

    [Fact]
    public async Task B1_C8_Saisie_DELETE_204_puis_404()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var s = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 4);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"{Url}/{s.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"{Url}/{s.Id}")).StatusCode);
    }

    // ---------- Liste, filtres, visibilité (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Saisies_filtres_personne_et_periode()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var d9 = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 4);
        var d12 = await m.SaisieAsync(m.P2, m.A, "2026-03-12", 4);
        var d20 = await m.SaisieAsync(m.P2, m.A, "2026-03-20", 4);
        var autre = await m.SaisieAsync(m.P3, m.A, "2026-03-12", 4);

        var tout = await IdsAsync(admin, Url);
        Assert.Contains(autre.Id.ToString(), tout);

        var deP2 = await IdsAsync(admin, $"{Url}?personneId={m.P2.Id}");
        Assert.Equal(3, deP2.Count);
        Assert.DoesNotContain(autre.Id.ToString(), deP2);

        var fenetre = await IdsAsync(admin, $"{Url}?personneId={m.P2.Id}&debut=2026-03-10&fin=2026-03-15");
        Assert.Equal([d12.Id.ToString()], fenetre);

        // Bornes incluses.
        var bornes = await IdsAsync(admin, $"{Url}?personneId={m.P2.Id}&debut=2026-03-09&fin=2026-03-12");
        Assert.Equal(2, bornes.Count);
        Assert.Contains(d9.Id.ToString(), bornes);
        Assert.DoesNotContain(d20.Id.ToString(), bornes);
    }

    [Fact]
    public async Task B1_C7_Saisies_un_membre_ne_voit_que_les_siennes_meme_sans_filtre()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var sienne = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 4);
        var autre = await m.SaisieAsync(m.P3, m.A, "2026-03-09", 4);

        var sansFiltre = await IdsAsync(membre, Url);
        Assert.Contains(sienne.Id.ToString(), sansFiltre);
        Assert.DoesNotContain(autre.Id.ToString(), sansFiltre);

        Assert.DoesNotContain(autre.Id.ToString(), await IdsAsync(membre, $"{Url}?personneId={m.P3.Id}"));
    }

    [Fact]
    public async Task B1_C7_Saisies_chef_et_admin_voient_tout()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var chef = m.Chef();
        using var admin = m.Admin();
        var s2 = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 4);
        var s3 = await m.SaisieAsync(m.P3, m.A, "2026-03-09", 4);

        foreach (var client in new[] { chef, admin })
        {
            var ids = await IdsAsync(client, Url);
            Assert.Contains(s2.Id.ToString(), ids);
            Assert.Contains(s3.Id.ToString(), ids);
        }
    }

    // ---------- Droits (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Saisie_membre_saisit_pour_lui_201()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();

        var r = await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }

    [Fact]
    public async Task B1_C7_Saisie_membre_ne_peut_pas_saisir_pour_un_autre_403()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var autre = await m.SaisieAsync(m.P3, m.A, "2026-03-10", 4);

        await (await membre.PostAsync(Url, Corps(m.P3.Id, m.A.Id))).AssertInterditAsync();
        await (await membre.PutAsync($"{Url}/{autre.Id}", Corps(m.P3.Id, m.A.Id, "2026-03-10", 5, id: autre.Id))).AssertInterditAsync();
        await (await membre.DeleteAsync($"{Url}/{autre.Id}")).AssertInterditAsync();

        Assert.Equal(4m, (await Aide.LireAsync<SaisieTemps>(m.F, autre.Id)).Heures);
    }

    [Fact]
    public async Task B1_C7_Saisie_membre_modifie_et_supprime_les_siennes()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var s = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 4);

        Assert.Equal(HttpStatusCode.OK, (await membre.PutAsync($"{Url}/{s.Id}", Corps(m.P2.Id, m.A.Id, "2026-03-09", 5, id: s.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await membre.DeleteAsync($"{Url}/{s.Id}")).StatusCode);
    }

    [Fact]
    public async Task B1_C7_Saisie_admin_saisit_pour_autrui_mais_pas_un_chef()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        using var chef = m.Chef();

        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsync(Url, Corps(m.P3.Id, m.A.Id))).StatusCode);
        await (await chef.PostAsync(Url, Corps(m.P3.Id, m.A.Id, "2026-03-10"))).AssertInterditAsync();
    }

    // ---------- Validations (B1-C7) ----------

    [Theory]
    [InlineData(-1)]
    [InlineData(25)]
    [InlineData(0.3)]
    [InlineData(24.25)]
    public async Task B1_C7_Saisie_heures_hors_bornes_ou_hors_pas_400(double heures)
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();

        var r = await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, heures: heures));

        await r.AssertValidationAsync();
        Assert.Empty(await IdsAsync(membre, $"{Url}?personneId={m.P2.Id}"));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(24)]
    [InlineData(0.25)]
    [InlineData(7.75)]
    public async Task B1_C7_Saisie_heures_valides_acceptees(double heures)
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();

        var r = await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, heures: heures));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.Equal(heures, (await r.JsonAsync()).GetProperty("heures").GetDouble());
    }

    [Fact]
    public async Task B1_C7_Saisie_heures_invalides_en_PUT_400_sans_modification()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var s = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 4);

        var r = await membre.PutAsync($"{Url}/{s.Id}", Corps(m.P2.Id, m.A.Id, "2026-03-09", 25, id: s.Id));

        await r.AssertValidationAsync();
        Assert.Equal(4m, (await Aide.LireAsync<SaisieTemps>(m.F, s.Id)).Heures);
    }

    [Fact]
    public async Task B1_C7_Saisie_personne_ou_projet_inexistant_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        await (await admin.PostAsync(Url, Corps(Guid.NewGuid(), m.A.Id))).AssertValidationAsync();
        await (await admin.PostAsync(Url, Corps(m.P2.Id, Guid.NewGuid()))).AssertValidationAsync();
    }

    // ---------- Total journalier (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Saisie_total_d_une_journee_superieur_a_24h_409()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        await m.SaisieAsync(m.P2, m.A, "2026-03-09", 20);

        var r = await membre.PostAsync(Url, Corps(m.P2.Id, m.B.Id, "2026-03-09", 5));

        await r.AssertConflitAsync(MessageTotal);
        Assert.Single(await IdsAsync(membre, $"{Url}?personneId={m.P2.Id}"));
    }

    [Fact]
    public async Task B1_C7_Saisie_total_d_une_journee_egal_a_24h_accepte()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        await m.SaisieAsync(m.P2, m.A, "2026-03-09", 20);

        var r = await membre.PostAsync(Url, Corps(m.P2.Id, m.B.Id, "2026-03-09", 4));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }

    [Fact]
    public async Task B1_C7_Saisie_total_compte_aussi_les_saisies_sur_affectation_et_ignore_les_autres_jours_et_personnes()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var aff = await m.AffectationAsync(m.A, m.P2);
        await m.SaisieAsync(m.P2, m.A, "2026-03-09", 20, aff.Id);
        await m.SaisieAsync(m.P3, m.A, "2026-03-10", 24);
        await m.SaisieAsync(m.P2, m.A, "2026-03-11", 24);

        Assert.Equal(HttpStatusCode.Created, (await membre.PostAsync(Url, Corps(m.P2.Id, m.B.Id, "2026-03-10", 24))).StatusCode);
        await (await membre.PostAsync(Url, Corps(m.P2.Id, m.B.Id, "2026-03-09", 4.25))).AssertConflitAsync(MessageTotal);
    }

    [Fact]
    public async Task B1_C7_Saisie_total_en_PUT_depassant_24h_409_mais_la_modification_d_une_saisie_ne_se_compte_pas_deux_fois()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var principale = await m.SaisieAsync(m.P2, m.A, "2026-03-09", 20);
        var annexe = await m.SaisieAsync(m.P2, m.B, "2026-03-09", 2);

        // 20 -> 22 : total 24, accepté (l'ancienne valeur n'est pas comptée en plus).
        var ok = await membre.PutAsync($"{Url}/{principale.Id}", Corps(m.P2.Id, m.A.Id, "2026-03-09", 22, id: principale.Id));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);

        // 22 -> 23 : total 25, refusé.
        var ko = await membre.PutAsync($"{Url}/{principale.Id}", Corps(m.P2.Id, m.A.Id, "2026-03-09", 23, id: principale.Id));
        await ko.AssertConflitAsync(MessageTotal);
        Assert.Equal(22m, (await Aide.LireAsync<SaisieTemps>(m.F, principale.Id)).Heures);
        Assert.Equal(2m, (await Aide.LireAsync<SaisieTemps>(m.F, annexe.Id)).Heures);
    }

    // ---------- Unicité : POST sur doublon = mise à jour (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Saisie_POST_sur_doublon_meme_projet_sans_affectation_met_a_jour()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();

        var premiere = await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 3));
        Assert.Equal(HttpStatusCode.Created, premiere.StatusCode);
        var id = (await premiere.JsonAsync()).GetProperty("id").GetString();

        var seconde = await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 5));

        Assert.True(seconde.StatusCode is HttpStatusCode.OK or HttpStatusCode.Created);
        var json = await seconde.JsonAsync();
        Assert.Equal(id, json.GetProperty("id").GetString());
        Assert.Equal(5, json.GetProperty("heures").GetDouble());
        var liste = await (await membre.GetAsync($"{Url}?personneId={m.P2.Id}")).JsonAsync();
        Assert.Equal(1, liste.GetArrayLength());
        Assert.Equal(5, liste[0].GetProperty("heures").GetDouble());
    }

    [Fact]
    public async Task B1_C7_Saisie_POST_sur_doublon_meme_affectation_met_a_jour()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var aff = await m.AffectationAsync(m.A, m.P2);

        var premiere = await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 3, aff.Id));
        var id = (await premiere.JsonAsync()).GetProperty("id").GetString();
        var seconde = await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 6, aff.Id));

        Assert.True(seconde.StatusCode is HttpStatusCode.OK or HttpStatusCode.Created);
        Assert.Equal(id, (await seconde.JsonAsync()).GetProperty("id").GetString());
        var liste = await (await membre.GetAsync($"{Url}?personneId={m.P2.Id}")).JsonAsync();
        Assert.Equal(1, liste.GetArrayLength());
        Assert.Equal(6, liste[0].GetProperty("heures").GetDouble());
    }

    [Fact]
    public async Task B1_C7_Saisie_POST_sur_doublon_ne_compte_pas_l_ancienne_valeur_dans_le_total()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 20));

        var r = await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 24));

        Assert.True(r.StatusCode is HttpStatusCode.OK or HttpStatusCode.Created);
    }

    [Fact]
    public async Task B1_C7_Saisie_cles_differentes_ne_sont_pas_des_doublons()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var aff = await m.AffectationAsync(m.A, m.P2);

        Assert.Equal(HttpStatusCode.Created, (await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 2))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-09", 2, aff.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await membre.PostAsync(Url, Corps(m.P2.Id, m.B.Id, "2026-03-09", 2))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await membre.PostAsync(Url, Corps(m.P2.Id, m.A.Id, "2026-03-10", 2))).StatusCode);

        var liste = await (await membre.GetAsync($"{Url}?personneId={m.P2.Id}")).JsonAsync();
        Assert.Equal(4, liste.GetArrayLength());
    }
}
