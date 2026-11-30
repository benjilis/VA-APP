using System.Net;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Projets;

/// <summary>B1-C6 / B1-C8 : /api/phases (§2.5).</summary>
public sealed class PhasesTests(PostgresFixture postgres) : BaseProjetsTests(postgres)
{
    private const string Racine = "/api/phases";

    [Fact]
    public async Task B1_C6_Phases_liste_filtre_par_projetId()
    {
        var pa = await SemerPhaseAsync(A.Id);
        var pb = await SemerPhaseAsync(B.Id);

        var liste = await Liste(Membre(), $"{Racine}?projetId={A.Id}");

        Assert.True(ContientId(liste, pa.Id));
        Assert.False(ContientId(liste, pb.Id));
        Assert.All(liste, e => Assert.Equal(A.Id.ToString(), e.GetProperty("projetId").GetString()));
    }

    [Fact]
    public async Task B1_C6_Phases_liste_sans_filtre_contient_toutes_les_phases()
    {
        var pa = await SemerPhaseAsync(A.Id);
        var pb = await SemerPhaseAsync(B.Id);

        var liste = await Liste(Admin(), Racine);

        Assert.True(ContientId(liste, pa.Id));
        Assert.True(ContientId(liste, pb.Id));
    }

    [Fact]
    public async Task B1_C6_Phases_get_par_id_forme_camelCase()
    {
        var p = await SemerPhaseAsync(A.Id);

        var r = await Membre().GetAsync($"{Racine}/{p.Id}");

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var json = await Json(r);
        Assert.Equal(p.Nom, json.GetProperty("nom").GetString());
        Assert.Equal(A.Id.ToString(), json.GetProperty("projetId").GetString());
        Assert.Equal("2026-01-05", json.GetProperty("dateDebut").GetString());
        Assert.Equal("2026-02-04", json.GetProperty("dateFin").GetString());
        Assert.Equal("#388e3c", json.GetProperty("couleur").GetString());
        Assert.Equal(System.Text.Json.JsonValueKind.Null, json.GetProperty("budgetHeures").ValueKind);
    }

    [Fact]
    public async Task B1_C6_Phases_creation_par_le_chef_du_projet_201_location_corps()
    {
        var corps = CorpsPhase(A.Id);

        var r = await Post(Chef(), Racine, corps);

        await AssertCreeAsync(r, Racine);
        var json = await Json(r);
        Assert.Equal(40.5m, json.GetProperty("budgetHeures").GetDecimal());
        Assert.Equal(A.Id.ToString(), json.GetProperty("projetId").GetString());
        var id = Guid.Parse(json.GetProperty("id").GetString()!);
        Assert.Single(await RelireAsync<Phase>(p => p.Id == id));
    }

    [Fact]
    public async Task B1_C6_Phases_creation_par_l_admin_sur_n_importe_quel_projet()
    {
        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, CorpsPhase(B.Id))).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Phases_creation_sur_le_projet_d_un_autre_chef_403()
    {
        await AssertInterditAsync(await Post(Chef(), Racine, CorpsPhase(B.Id)));
    }

    [Fact]
    public async Task B1_C6_Phases_creation_par_un_membre_403()
    {
        await AssertInterditAsync(await Post(Membre(), Racine, CorpsPhase(A.Id)));
    }

    [Fact]
    public async Task B1_C6_Phases_modification_par_le_chef_200()
    {
        var p = await SemerPhaseAsync(A.Id);
        var corps = CorpsPhase(A.Id, p.Id);
        corps["nom"] = "Phase renommée";

        var r = await Put(Chef(), $"{Racine}/{p.Id}", corps);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.Equal("Phase renommée", (await Json(r)).GetProperty("nom").GetString());
        Assert.Equal("Phase renommée", Assert.Single(await RelireAsync<Phase>(x => x.Id == p.Id)).Nom);
    }

    [Fact]
    public async Task B1_C6_Phases_modification_d_une_phase_d_un_autre_projet_403()
    {
        var p = await SemerPhaseAsync(B.Id);

        await AssertInterditAsync(await Put(Chef(), $"{Racine}/{p.Id}", CorpsPhase(B.Id, p.Id)));
    }

    [Fact]
    public async Task B1_C6_Phases_modification_par_un_membre_403()
    {
        var p = await SemerPhaseAsync(A.Id);

        await AssertInterditAsync(await Put(Membre(), $"{Racine}/{p.Id}", CorpsPhase(A.Id, p.Id)));
    }

    [Fact]
    public async Task B1_C6_Phases_suppression_par_le_chef_204()
    {
        var p = await SemerPhaseAsync(A.Id);

        Assert.Equal(HttpStatusCode.NoContent, (await Chef().DeleteAsync($"{Racine}/{p.Id}")).StatusCode);
        Assert.Empty(await RelireAsync<Phase>(x => x.Id == p.Id));
    }

    [Fact]
    public async Task B1_C6_Phases_suppression_d_un_autre_projet_ou_par_un_membre_403()
    {
        var pb = await SemerPhaseAsync(B.Id);
        var pa = await SemerPhaseAsync(A.Id);

        await AssertInterditAsync(await Chef().DeleteAsync($"{Racine}/{pb.Id}"));
        await AssertInterditAsync(await Membre().DeleteAsync($"{Racine}/{pa.Id}"));
        Assert.Single(await RelireAsync<Phase>(x => x.Id == pb.Id));
        Assert.Single(await RelireAsync<Phase>(x => x.Id == pa.Id));
    }

    [Fact]
    public async Task B1_C6_Phases_date_de_fin_avant_debut_400_message_du_cdc()
    {
        var corps = CorpsPhase(A.Id);
        corps["dateDebut"] = "2026-02-10";
        corps["dateFin"] = "2026-02-09";

        await AssertValidationAsync(await Post(Admin(), Racine, corps), MessageDates);
    }

    [Fact]
    public async Task B1_C6_Phases_date_de_fin_egale_au_debut_accepte()
    {
        var corps = CorpsPhase(A.Id);
        corps["dateDebut"] = "2026-02-10";
        corps["dateFin"] = "2026-02-10";

        Assert.Equal(HttpStatusCode.Created, (await Post(Admin(), Racine, corps)).StatusCode);
    }

    [Fact]
    public async Task B1_C6_Phases_suppression_d_une_phase_utilisee_detache_affectations_et_taches()
    {
        var phase = await SemerPhaseAsync(A.Id);
        var tache = await SemerTacheAsync(A.Id, phase.Id);
        var affectation = new Affectation
        {
            Id = Aide.Id(),
            PersonneId = PMembre.Id,
            ProjetId = A.Id,
            PhaseId = phase.Id,
            DateDebut = Lundi,
            DateFin = Lundi.AddDays(4),
            HeuresParJour = 4m,
            Statut = StatutAffectation.Confirmee,
        };
        await Aide.SauverAsync(F, affectation);

        var r = await Chef().DeleteAsync($"{Racine}/{phase.Id}");

        Assert.Equal(HttpStatusCode.NoContent, r.StatusCode);
        Assert.Empty(await RelireAsync<Phase>(x => x.Id == phase.Id));
        Assert.Null(Assert.Single(await RelireAsync<Tache>(x => x.Id == tache.Id)).PhaseId);
        Assert.Null(Assert.Single(await RelireAsync<Affectation>(x => x.Id == affectation.Id)).PhaseId);
    }

    [Fact]
    public async Task B1_C8_Phases_id_inconnu_404_problemdetails()
    {
        var p = await SemerPhaseAsync(A.Id);

        await Verifier404Async(Racine, p.Id, id => CorpsPhase(A.Id, id));
    }

    [Fact]
    public async Task B1_C8_Phases_id_du_corps_different_de_l_url_400()
    {
        var p = await SemerPhaseAsync(A.Id);

        await AssertValidationAsync(await Put(Admin(), $"{Racine}/{p.Id}", CorpsPhase(A.Id, Guid.NewGuid())));
    }

    [Fact]
    public async Task B1_C8_Phases_sans_connexion_401()
    {
        var p = await SemerPhaseAsync(A.Id);

        await Verifier401Async(Racine, p.Id, CorpsPhase(A.Id));
    }
}
