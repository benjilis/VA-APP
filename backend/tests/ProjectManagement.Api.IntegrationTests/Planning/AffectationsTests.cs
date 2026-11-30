using System.Net;
using System.Text.Json;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Planning;

/// <summary>B1-C7 (règles et droits des affectations, §2.6) et B1-C8 (conventions §2.2).</summary>
public sealed class AffectationsTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private string Cs => postgres.ConnectionString;

    private static object Corps(Guid personneId, Guid projetId, string debut = "2026-03-02", string fin = "2026-03-04", double heures = 4, Guid? id = null) => new
    {
        id = id ?? Guid.NewGuid(),
        personneId,
        projetId,
        phaseId = (Guid?)null,
        tacheId = (Guid?)null,
        libelle = (string?)null,
        dateDebut = debut,
        dateFin = fin,
        heuresParJour = heures,
        statut = "confirmee",
        note = "",
    };

    private static async Task<List<string>> IdsAsync(HttpClient c, string url) => (await (await c.GetAsync(url)).JsonAsync()).Ids();

    // ---------- Conventions (B1-C8) ----------

    [Fact]
    public async Task B1_C8_Affectations_sans_connexion_401()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var anonyme = m.Anonyme();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.GetAsync("/api/affectations")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.PostAsync("/api/affectations", Corps(m.P2.Id, m.A.Id))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonyme.DeleteAsync($"/api/affectations/{Guid.NewGuid()}")).StatusCode);
    }

    [Fact]
    public async Task B1_C8_Affectation_creation_201_Location_et_corps_camelCase()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var corps = Corps(m.P2.Id, m.A.Id, "2026-03-02", "2026-03-06", 3.5);

        var r = await admin.PostAsync("/api/affectations", corps);

        var json = await r.JsonAsync();
        var id = json.GetProperty("id").GetString()!;
        r.AssertLocation(id);
        Assert.Equal(m.P2.Id.ToString(), json.GetProperty("personneId").GetString());
        Assert.Equal(m.A.Id.ToString(), json.GetProperty("projetId").GetString());
        Assert.Equal("2026-03-02", json.GetProperty("dateDebut").GetString());
        Assert.Equal("2026-03-06", json.GetProperty("dateFin").GetString());
        Assert.Equal(3.5, json.GetProperty("heuresParJour").GetDouble());
        Assert.Equal("confirmee", json.GetProperty("statut").GetString());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("phaseId").ValueKind);
        Assert.Equal("", json.GetProperty("note").GetString());
        var relu = await Aide.LireAsync<Affectation>(m.F, Guid.Parse(id));
        Assert.Equal(m.P2.Id, relu.PersonneId);
    }

    [Fact]
    public async Task B1_C8_Affectation_lecture_par_id_et_404()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var a = await m.AffectationAsync(m.A, m.P2);

        var r = await admin.GetAsync($"/api/affectations/{a.Id}");
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal(a.Id.ToString(), (await r.JsonAsync()).GetProperty("id").GetString());

        await (await admin.GetAsync($"/api/affectations/{Guid.NewGuid()}")).AssertProblemeAsync(HttpStatusCode.NotFound);
        var inconnu = Guid.NewGuid();
        await (await admin.PutAsync($"/api/affectations/{inconnu}", Corps(m.P2.Id, m.A.Id, id: inconnu))).AssertProblemeAsync(HttpStatusCode.NotFound);
        await (await admin.DeleteAsync($"/api/affectations/{Guid.NewGuid()}")).AssertProblemeAsync(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task B1_C8_Affectation_PUT_200_et_id_du_corps_different_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var a = await m.AffectationAsync(m.A, m.P2);

        var ok = await admin.PutAsync($"/api/affectations/{a.Id}", Corps(m.P2.Id, m.A.Id, "2026-03-03", "2026-03-10", 6, a.Id));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        var json = await ok.JsonAsync();
        Assert.Equal("2026-03-10", json.GetProperty("dateFin").GetString());
        Assert.Equal(6, json.GetProperty("heuresParJour").GetDouble());
        Assert.Equal(Dates.D("2026-03-10"), (await Aide.LireAsync<Affectation>(m.F, a.Id)).DateFin);

        var ko = await admin.PutAsync($"/api/affectations/{a.Id}", Corps(m.P2.Id, m.A.Id, id: Guid.NewGuid()));
        await ko.AssertValidationAsync();
    }

    [Fact]
    public async Task B1_C8_Affectation_DELETE_204_puis_404()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var a = await m.AffectationAsync(m.A, m.P2);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/affectations/{a.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/affectations/{a.Id}")).StatusCode);
    }

    // ---------- Liste et filtres (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Affectations_liste_et_filtres_personne_et_projet()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var a2A = await m.AffectationAsync(m.A, m.P2);
        var a2B = await m.AffectationAsync(m.B, m.P2);
        var a3A = await m.AffectationAsync(m.A, m.P3);

        var toutes = await IdsAsync(admin, "/api/affectations");
        Assert.Contains(a2A.Id.ToString(), toutes);
        Assert.Contains(a3A.Id.ToString(), toutes);

        var parPersonne = await IdsAsync(admin, $"/api/affectations?personneId={m.P2.Id}");
        Assert.Equal(2, parPersonne.Count);
        Assert.Contains(a2A.Id.ToString(), parPersonne);
        Assert.Contains(a2B.Id.ToString(), parPersonne);

        var parProjet = await IdsAsync(admin, $"/api/affectations?projetId={m.A.Id}");
        Assert.Equal(2, parProjet.Count);
        Assert.DoesNotContain(a2B.Id.ToString(), parProjet);

        var croise = await IdsAsync(admin, $"/api/affectations?personneId={m.P2.Id}&projetId={m.A.Id}");
        Assert.Equal([a2A.Id.ToString()], croise);
    }

    [Fact]
    public async Task B1_C7_Affectations_filtre_periode_par_chevauchement()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var x = await m.AffectationAsync(m.A, m.P2, "2026-03-03", "2026-03-06");
        var y = await m.AffectationAsync(m.A, m.P2, "2026-03-10", "2026-03-13");
        var racine = $"/api/affectations?projetId={m.A.Id}";

        // Chevauche X seulement (X finit le 6, Y commence le 10).
        Assert.Equal([x.Id.ToString()], await IdsAsync(admin, $"{racine}&debut=2026-03-05&fin=2026-03-09"));
        // Bornes incluses : la fin de X est le début de la fenêtre.
        Assert.Equal([x.Id.ToString()], await IdsAsync(admin, $"{racine}&debut=2026-03-06&fin=2026-03-09"));
        // Fenêtre strictement entre les deux : aucune.
        Assert.Empty(await IdsAsync(admin, $"{racine}&debut=2026-03-07&fin=2026-03-09"));
        // Fenêtre englobante : les deux.
        Assert.Equal(2, (await IdsAsync(admin, $"{racine}&debut=2026-03-01&fin=2026-03-31")).Count);
        // Fenêtre contenue dans X.
        Assert.Equal([x.Id.ToString()], await IdsAsync(admin, $"{racine}&debut=2026-03-04&fin=2026-03-04"));
        // Début seul : ce qui finit à partir de cette date.
        Assert.Equal([y.Id.ToString()], await IdsAsync(admin, $"{racine}&debut=2026-03-08"));
    }

    [Fact]
    public async Task B1_C7_Affectations_lecture_ouverte_au_membre()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var a = await m.AffectationAsync(m.A, m.P3);

        var r = await membre.GetAsync($"/api/affectations?projetId={m.A.Id}");

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Contains(a.Id.ToString(), (await r.JsonAsync()).Ids());
        Assert.Equal(HttpStatusCode.OK, (await membre.GetAsync($"/api/affectations/{a.Id}")).StatusCode);
    }

    // ---------- Validations (B1-C7) ----------

    [Theory]
    [InlineData(0.1)]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(25)]
    [InlineData(1.3)]
    [InlineData(24.25)]
    public async Task B1_C7_Affectation_heures_hors_bornes_ou_hors_pas_400(double heures)
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/affectations", Corps(m.P2.Id, m.A.Id, heures: heures));

        await r.AssertValidationAsync("Saisissez une valeur entre 0,25 et 24 heures.");
    }

    [Theory]
    [InlineData(0.25)]
    [InlineData(24)]
    [InlineData(1.25)]
    [InlineData(7.5)]
    public async Task B1_C7_Affectation_heures_valides_acceptees(double heures)
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/affectations", Corps(m.P2.Id, m.A.Id, heures: heures));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        Assert.Equal(heures, (await r.JsonAsync()).GetProperty("heuresParJour").GetDouble());
    }

    [Fact]
    public async Task B1_C7_Affectation_heures_invalides_en_PUT_400_sans_modification()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var a = await m.AffectationAsync(m.A, m.P2);

        var r = await admin.PutAsync($"/api/affectations/{a.Id}", Corps(m.P2.Id, m.A.Id, heures: 25, id: a.Id));

        await r.AssertValidationAsync("Saisissez une valeur entre 0,25 et 24 heures.");
        Assert.Equal(4m, (await Aide.LireAsync<Affectation>(m.F, a.Id)).HeuresParJour);
    }

    [Fact]
    public async Task B1_C7_Affectation_fin_avant_debut_400_message_du_CDC()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/affectations", Corps(m.P2.Id, m.A.Id, "2026-03-10", "2026-03-09"));

        await r.AssertValidationAsync("La date de fin doit être postérieure ou égale à la date de début.");
    }

    [Fact]
    public async Task B1_C7_Affectation_debut_egal_fin_acceptee()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/affectations", Corps(m.P2.Id, m.A.Id, "2026-03-10", "2026-03-10"));

        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
    }

    [Fact]
    public async Task B1_C7_Affectation_personne_inexistante_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/affectations", Corps(Guid.NewGuid(), m.A.Id));

        await r.AssertValidationAsync();
    }

    [Fact]
    public async Task B1_C7_Affectation_projet_inexistant_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/affectations", Corps(m.P2.Id, Guid.NewGuid()));

        await r.AssertValidationAsync();
    }

    [Fact]
    public async Task B1_C7_Affectation_sur_projet_archive_400()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();

        var r = await admin.PostAsync("/api/affectations", Corps(m.P2.Id, m.C.Id));

        await r.AssertValidationAsync();
    }

    // ---------- Droits (B1-C7) ----------

    [Fact]
    public async Task B1_C7_Affectation_chef_cree_modifie_supprime_sur_son_projet()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var chef = m.Chef();

        var creation = await chef.PostAsync("/api/affectations", Corps(m.P2.Id, m.A.Id));
        Assert.Equal(HttpStatusCode.Created, creation.StatusCode);
        var id = Guid.Parse((await creation.JsonAsync()).GetProperty("id").GetString()!);

        var maj = await chef.PutAsync($"/api/affectations/{id}", Corps(m.P2.Id, m.A.Id, "2026-03-02", "2026-03-20", 5, id));
        Assert.Equal(HttpStatusCode.OK, maj.StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await chef.DeleteAsync($"/api/affectations/{id}")).StatusCode);
    }

    [Fact]
    public async Task B1_C7_Affectation_chef_refuse_sur_projet_d_un_autre_chef_403()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var chef = m.Chef();
        var surB = await m.AffectationAsync(m.B, m.P2);

        await (await chef.PostAsync("/api/affectations", Corps(m.P2.Id, m.B.Id))).AssertInterditAsync();
        await (await chef.PutAsync($"/api/affectations/{surB.Id}", Corps(m.P2.Id, m.B.Id, "2026-03-02", "2026-03-20", 5, surB.Id))).AssertInterditAsync();
        await (await chef.DeleteAsync($"/api/affectations/{surB.Id}")).AssertInterditAsync();

        Assert.Equal(Dates.D("2026-03-04"), (await Aide.LireAsync<Affectation>(m.F, surB.Id)).DateFin);
    }

    [Fact]
    public async Task B1_C7_Affectation_chef_ne_peut_pas_deplacer_de_son_projet_vers_un_autre_403()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var chef = m.Chef();
        var surA = await m.AffectationAsync(m.A, m.P2);

        var r = await chef.PutAsync($"/api/affectations/{surA.Id}", Corps(m.P2.Id, m.B.Id, id: surA.Id));

        await r.AssertInterditAsync();
        Assert.Equal(m.A.Id, (await Aide.LireAsync<Affectation>(m.F, surA.Id)).ProjetId);
    }

    [Fact]
    public async Task B1_C7_Affectation_chef_ne_peut_pas_rapatrier_une_affectation_d_un_autre_projet_403()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var chef = m.Chef();
        var surB = await m.AffectationAsync(m.B, m.P2);

        var r = await chef.PutAsync($"/api/affectations/{surB.Id}", Corps(m.P2.Id, m.A.Id, id: surB.Id));

        await r.AssertInterditAsync();
        Assert.Equal(m.B.Id, (await Aide.LireAsync<Affectation>(m.F, surB.Id)).ProjetId);
    }

    [Fact]
    public async Task B1_C7_Affectation_membre_ne_peut_rien_ecrire_403()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var membre = m.Membre();
        var a = await m.AffectationAsync(m.A, m.P2);

        await (await membre.PostAsync("/api/affectations", Corps(m.P2.Id, m.A.Id))).AssertInterditAsync();
        await (await membre.PutAsync($"/api/affectations/{a.Id}", Corps(m.P2.Id, m.A.Id, id: a.Id))).AssertInterditAsync();
        await (await membre.DeleteAsync($"/api/affectations/{a.Id}")).AssertInterditAsync();

        Assert.Equal(Dates.D("2026-03-04"), (await Aide.LireAsync<Affectation>(m.F, a.Id)).DateFin);
    }

    [Fact]
    public async Task B1_C7_Affectation_admin_peut_tout_y_compris_deplacer()
    {
        await using var m = await Monde.CreerAsync(Cs);
        using var admin = m.Admin();
        var surA = await m.AffectationAsync(m.A, m.P2);

        var deplace = await admin.PutAsync($"/api/affectations/{surA.Id}", Corps(m.P2.Id, m.B.Id, id: surA.Id));

        Assert.Equal(HttpStatusCode.OK, deplace.StatusCode);
        Assert.Equal(m.B.Id, (await Aide.LireAsync<Affectation>(m.F, surA.Id)).ProjetId);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/affectations/{surA.Id}")).StatusCode);
    }
}
