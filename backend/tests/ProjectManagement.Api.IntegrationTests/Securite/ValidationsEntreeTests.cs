using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Securite;

/// <summary>B3-C5 : E4 (énumérations), M1 (congés), M4 (listes jsonb), F1 (affectation des saisies), F6 (bornes, ids, dates).</summary>
public sealed class ValidationsEntreeTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private const string MessageDate = "Saisissez une date entre 2000 et 2100.";

    private static object CorpsProjet(string statut = "provisoire", string typeBudget = "aucun", decimal budget = 0, string debut = "2026-01-05", string fin = "2026-06-30", Guid? id = null) => new
    {
        id = id ?? Guid.NewGuid(),
        nom = Aide.Unique("projet"),
        client = "C",
        couleur = "#1976d2",
        chefDeProjetId = (Guid?)null,
        statut,
        dateDebut = debut,
        dateFin = fin,
        typeBudget,
        budget,
        facturable = false,
        description = "",
    };

    private static async Task<string> ErreursAsync(HttpResponseMessage reponse) => await reponse.LireTexteAsync();

    // ---------- E4 : énumérations ----------

    [Theory]
    [InlineData("1")]
    [InlineData("99")]
    [InlineData("\"inconnu\"")]
    public async Task B3_C5_E4_statut_projet_entier_ou_inconnu_400(string valeurJson)
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientTest("admin");
        var corps = JsonSerializer.Serialize(CorpsProjet()).Replace("\"provisoire\"", valeurJson);

        var reponse = await admin.PostAsync("/api/projets", new StringContent(corps, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, reponse.StatusCode);
    }

    [Fact]
    public async Task B3_C5_E4_type_budget_entier_400_et_texte_valide_201()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientTest("admin");

        var entier = await admin.PostAsync("/api/projets", new StringContent(
            JsonSerializer.Serialize(CorpsProjet()).Replace("\"aucun\"", "2"), System.Text.Encoding.UTF8, "application/json"));
        var valide = await admin.PostAsJsonAsync("/api/projets", CorpsProjet("confirme", "heures", 120));

        Assert.Equal(HttpStatusCode.BadRequest, entier.StatusCode);
        Assert.Equal(HttpStatusCode.Created, valide.StatusCode);
    }

    // ---------- M1 : congés ----------

    private static object CorpsConge(Guid personneId, Guid id, string debut, string fin, string type = "conges_payes", double? heures = null, string note = "") => new
    {
        id,
        personneId,
        type,
        dateDebut = debut,
        dateFin = fin,
        heuresParJour = heures,
        statut = "en_attente",
        note,
        motifRefus = (string?)null,
    };

    private static async Task<Guid> CreerCongeAsync(HttpClient client, Guid personneId, string debut = "2026-03-09", string fin = "2026-03-11")
    {
        var reponse = await client.PostAsJsonAsync("/api/conges", CorpsConge(personneId, Guid.NewGuid(), debut, fin));
        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        return (await reponse.LireJsonAsync()).GetProperty("id").GetGuid();
    }

    [Theory]
    [InlineData("approuver", "dates")]
    [InlineData("approuver", "type")]
    [InlineData("approuver", "heures")]
    [InlineData("refuser", "dates")]
    [InlineData("refuser", "type")]
    public async Task B3_C5_M1_modifier_un_conge_traite_sans_droit_d_approbation_le_remet_en_attente(string decision, string modification)
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.PersonneAsync();
        using var admin = hote.ClientTest("admin");
        using var membre = hote.ClientTest("membre", personne.Id);
        var id = await CreerCongeAsync(membre, personne.Id);
        var traitement = await admin.PostAsJsonAsync($"/api/conges/{id}/{decision}", new { motif = "Charge trop forte" });
        Assert.Equal(HttpStatusCode.OK, traitement.StatusCode);

        var corps = modification switch
        {
            "dates" => CorpsConge(personne.Id, id, "2026-03-12", "2026-03-13"),
            "type" => CorpsConge(personne.Id, id, "2026-03-09", "2026-03-11", "maladie"),
            _ => CorpsConge(personne.Id, id, "2026-03-09", "2026-03-11", heures: 4),
        };
        var reponse = await membre.PutAsJsonAsync($"/api/conges/{id}", corps);

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var json = await reponse.LireJsonAsync();
        Assert.Equal("en_attente", json.GetProperty("statut").GetString());
        Assert.Equal(JsonValueKind.Null, json.GetProperty("motifRefus").ValueKind);
        var stocke = await hote.Factory.Services.LireAsync<Conge>(id);
        Assert.Equal(StatutConge.EnAttente, stocke.Statut);
        Assert.Null(stocke.MotifRefus);
    }

    [Fact]
    public async Task B3_C5_M1_changer_seulement_la_note_garde_le_statut()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.PersonneAsync();
        using var admin = hote.ClientTest("admin");
        using var membre = hote.ClientTest("membre", personne.Id);
        var id = await CreerCongeAsync(membre, personne.Id);
        await admin.PostAsJsonAsync($"/api/conges/{id}/approuver", new { });

        var reponse = await membre.PutAsJsonAsync($"/api/conges/{id}", CorpsConge(personne.Id, id, "2026-03-09", "2026-03-11", note: "Précision"));

        Assert.Equal("approuve", (await reponse.LireJsonAsync()).GetProperty("statut").GetString());
    }

    [Fact]
    public async Task B3_C5_M1_un_approbateur_qui_modifie_garde_le_statut()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.PersonneAsync();
        using var admin = hote.ClientTest("admin");
        var id = await CreerCongeAsync(admin, personne.Id);
        await admin.PostAsJsonAsync($"/api/conges/{id}/approuver", new { });

        var reponse = await admin.PutAsJsonAsync($"/api/conges/{id}", CorpsConge(personne.Id, id, "2026-03-12", "2026-03-13"));

        Assert.Equal("approuve", (await reponse.LireJsonAsync()).GetProperty("statut").GetString());
    }

    // ---------- M4 : listes jsonb ----------

    private static object Phase(string nom = "P") => new { phaseId = Guid.NewGuid(), nom, dateDebut = "2026-01-05", dateFin = "2026-01-30", heures = 10 };

    private static object TacheBaseline(string nom = "T") => new { tacheId = Guid.NewGuid(), nom, dateDebut = "2026-01-05", dateFin = "2026-01-30", heures = 10 };

    private static object CorpsBaseline(Guid projetId, IEnumerable<object?> phases, IEnumerable<object?> taches) => new
    {
        id = Guid.NewGuid(),
        projetId,
        dateCreation = "2026-01-05",
        projet = new { dateDebut = "2026-01-05", dateFin = "2026-06-30", heures = 100 },
        phases,
        taches,
    };

    [Fact]
    public async Task B3_C5_M4_baseline_valide_201()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var projet = await hote.ProjetAsync();
        using var admin = hote.ClientTest("admin");

        var reponse = await admin.PostAsJsonAsync("/api/baselines", CorpsBaseline(projet.Id, [Phase()], [TacheBaseline()]));

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
    }

    [Fact]
    public async Task B3_C5_M4_baseline_avec_element_null_400_et_non_500()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var projet = await hote.ProjetAsync();
        using var admin = hote.ClientTest("admin");

        var phases = await admin.PostAsJsonAsync("/api/baselines", CorpsBaseline(projet.Id, [null], []));
        var taches = await admin.PostAsJsonAsync("/api/baselines", CorpsBaseline(projet.Id, [], [null]));

        Assert.Equal(HttpStatusCode.BadRequest, phases.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, taches.StatusCode);
    }

    [Fact]
    public async Task B3_C5_M4_baseline_trop_de_phases_ou_de_taches_ou_nom_trop_long_400()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var projet = await hote.ProjetAsync();
        using var admin = hote.ClientTest("admin");

        var phases = await admin.PostAsJsonAsync("/api/baselines", CorpsBaseline(projet.Id, Enumerable.Range(0, 201).Select(_ => Phase()), []));
        var taches = await admin.PostAsJsonAsync("/api/baselines", CorpsBaseline(projet.Id, [], Enumerable.Range(0, 5001).Select(_ => TacheBaseline())));
        var nomPhase = await admin.PostAsJsonAsync("/api/baselines", CorpsBaseline(projet.Id, [Phase(new string('n', 201))], []));
        var nomTache = await admin.PostAsJsonAsync("/api/baselines", CorpsBaseline(projet.Id, [], [TacheBaseline(new string('n', 201))]));
        var limite = await admin.PostAsJsonAsync("/api/baselines", CorpsBaseline(projet.Id, Enumerable.Range(0, 200).Select(_ => Phase()), Enumerable.Range(0, 5000).Select(_ => TacheBaseline())));

        Assert.Equal(HttpStatusCode.BadRequest, phases.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, taches.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, nomPhase.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, nomTache.StatusCode);
        Assert.Equal(HttpStatusCode.Created, limite.StatusCode);
    }

    private static object CorpsModele(IEnumerable<object?> phases, IEnumerable<object?> jalons, IEnumerable<object?> taches, string? nom = null) => new
    {
        id = Guid.NewGuid(),
        nom = nom ?? Aide.Unique("modele"),
        description = "",
        dureeJours = 30,
        phases,
        jalons,
        taches,
    };

    private static object PhaseModele(string nom = "P") => new { cle = "p", nom, couleur = "#fff", decalageJours = 0, dureeJours = 5, budgetHeures = (decimal?)null };

    private static object JalonModele(string nom = "J") => new { nom, decalageJours = 3 };

    private static object TacheModele(string nom = "T") => new { cle = "t", nom, phaseCle = "p", decalageJours = 0, dureeJours = 2, heuresEstimees = 8, predecesseurCles = Array.Empty<string>() };

    [Fact]
    public async Task B3_C5_M4_modele_valide_201_et_bornes_exactes_acceptees()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientTest("admin");

        var simple = await admin.PostAsJsonAsync("/api/modeles", CorpsModele([PhaseModele()], [JalonModele()], [TacheModele()]));
        var limite = await admin.PostAsJsonAsync("/api/modeles", CorpsModele(
            Enumerable.Range(0, 200).Select(_ => PhaseModele()), Enumerable.Range(0, 500).Select(_ => JalonModele()), Enumerable.Range(0, 5000).Select(_ => TacheModele())));

        Assert.Equal(HttpStatusCode.Created, simple.StatusCode);
        Assert.Equal(HttpStatusCode.Created, limite.StatusCode);
    }

    [Fact]
    public async Task B3_C5_M4_modele_element_null_ou_listes_trop_longues_ou_nom_trop_long_400()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var admin = hote.ClientTest("admin");

        var cas = new[]
        {
            CorpsModele([null], [], []),
            CorpsModele([], [null], []),
            CorpsModele([], [], [null]),
            CorpsModele(Enumerable.Range(0, 201).Select(_ => PhaseModele()), [], []),
            CorpsModele([], Enumerable.Range(0, 501).Select(_ => JalonModele()), []),
            CorpsModele([], [], Enumerable.Range(0, 5001).Select(_ => TacheModele())),
            CorpsModele([PhaseModele(new string('n', 201))], [], []),
            CorpsModele([], [JalonModele(new string('n', 201))], []),
            CorpsModele([], [], [TacheModele(new string('n', 201))]),
            CorpsModele([], [], [], new string('n', 201)),
        };

        foreach (var corps in cas)
        {
            var reponse = await admin.PostAsJsonAsync("/api/modeles", corps);
            Assert.Equal(HttpStatusCode.BadRequest, reponse.StatusCode);
        }
    }

    // ---------- F1 : affectation d'une saisie ----------

    private static object CorpsSaisie(Guid personneId, Guid projetId, Guid? affectationId, string date = "2026-03-10", Guid? id = null) => new
    {
        id = id ?? Guid.NewGuid(),
        personneId,
        projetId,
        affectationId,
        date,
        heures = 2,
    };

    [Fact]
    public async Task B3_C5_F1_la_saisie_doit_viser_une_affectation_de_la_meme_personne_et_du_meme_projet()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var moi = await hote.PersonneAsync();
        var autre = await hote.PersonneAsync();
        var projet = await hote.ProjetAsync();
        var autreProjet = await hote.ProjetAsync();
        var affectation = new Affectation
        {
            Id = Guid.NewGuid(),
            PersonneId = moi.Id,
            ProjetId = projet.Id,
            DateDebut = new DateOnly(2026, 3, 9),
            DateFin = new DateOnly(2026, 3, 13),
            HeuresParJour = 4,
            Statut = StatutAffectation.Confirmee,
        };
        await hote.SauverAsync(affectation);
        using var admin = hote.ClientTest("admin");

        var bonne = await admin.PostAsJsonAsync("/api/saisies-temps", CorpsSaisie(moi.Id, projet.Id, affectation.Id));
        var autrePersonne = await admin.PostAsJsonAsync("/api/saisies-temps", CorpsSaisie(autre.Id, projet.Id, affectation.Id));
        var autreProjetRep = await admin.PostAsJsonAsync("/api/saisies-temps", CorpsSaisie(moi.Id, autreProjet.Id, affectation.Id, "2026-03-11"));

        Assert.Equal(HttpStatusCode.Created, bonne.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, autrePersonne.StatusCode);
        Assert.Contains("affectationId", await ErreursAsync(autrePersonne));
        Assert.Equal(HttpStatusCode.BadRequest, autreProjetRep.StatusCode);

        var idSaisie = (await bonne.LireJsonAsync()).GetProperty("id").GetGuid();
        var modif = await admin.PutAsJsonAsync($"/api/saisies-temps/{idSaisie}", CorpsSaisie(autre.Id, projet.Id, affectation.Id, "2026-03-10", idSaisie));
        Assert.Equal(HttpStatusCode.BadRequest, modif.StatusCode);
    }

    // ---------- F6 : bornes des montants ----------

    [Fact]
    public async Task B3_C5_F6_montants_et_heures_au_dela_de_99_999_999_99_400()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var projet = await hote.ProjetAsync();
        using var admin = hote.ClientTest("admin");

        var budget = await admin.PostAsJsonAsync("/api/projets", CorpsProjet("confirme", "montant", 100_000_000m));
        var budgetOk = await admin.PostAsJsonAsync("/api/projets", CorpsProjet("confirme", "montant", 99_999_999.99m));
        var phase = await admin.PostAsJsonAsync("/api/phases", new
        {
            id = Guid.NewGuid(),
            projetId = projet.Id,
            nom = "P",
            dateDebut = "2026-01-05",
            dateFin = "2026-01-30",
            couleur = "#fff",
            budgetHeures = 100_000_000m,
        });
        var tache = await admin.PostAsJsonAsync("/api/taches", new
        {
            id = Guid.NewGuid(),
            projetId = projet.Id,
            phaseId = (Guid?)null,
            nom = "T",
            personneId = (Guid?)null,
            dateDebut = "2026-01-05",
            dateFin = "2026-01-30",
            heuresEstimees = 100_000_000m,
            statut = "a_faire",
            predecesseurIds = Array.Empty<Guid>(),
        });

        Assert.Equal(HttpStatusCode.BadRequest, budget.StatusCode);
        Assert.Equal(HttpStatusCode.Created, budgetOk.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, phase.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tache.StatusCode);
    }

    // ---------- F6 : dates ----------

    [Theory]
    [InlineData("1999-12-31", "2026-01-05")]
    [InlineData("2026-01-05", "2101-01-01")]
    public async Task B3_C5_F6_projet_phase_tache_dates_hors_2000_2100_400_avec_message(string debut, string fin)
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var projet = await hote.ProjetAsync();
        using var admin = hote.ClientTest("admin");

        var p = await admin.PostAsJsonAsync("/api/projets", CorpsProjet(debut: debut, fin: fin));
        var ph = await admin.PostAsJsonAsync("/api/phases", new { id = Guid.NewGuid(), projetId = projet.Id, nom = "P", dateDebut = debut, dateFin = fin, couleur = "#fff", budgetHeures = (decimal?)null });
        var t = await admin.PostAsJsonAsync("/api/taches", new
        {
            id = Guid.NewGuid(),
            projetId = projet.Id,
            phaseId = (Guid?)null,
            nom = "T",
            personneId = (Guid?)null,
            dateDebut = debut,
            dateFin = fin,
            heuresEstimees = 1,
            statut = "a_faire",
            predecesseurIds = Array.Empty<Guid>(),
        });

        foreach (var reponse in new[] { p, ph, t })
        {
            Assert.Equal(HttpStatusCode.BadRequest, reponse.StatusCode);
            Assert.Contains(MessageDate, await reponse.LireTexteAsync());
        }
    }

    [Fact]
    public async Task B3_C5_F6_jalon_conge_affectation_saisie_dates_hors_bornes_400()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.PersonneAsync();
        var projet = await hote.ProjetAsync();
        using var admin = hote.ClientTest("admin");

        var jalon = await admin.PostAsJsonAsync("/api/jalons", new { id = Guid.NewGuid(), projetId = projet.Id, nom = "J", date = "1999-01-01", statut = "a_venir" });
        var conge = await admin.PostAsJsonAsync("/api/conges", CorpsConge(personne.Id, Guid.NewGuid(), "2100-12-30", "2101-01-04"));
        var affectation = await admin.PostAsJsonAsync("/api/affectations", new
        {
            id = Guid.NewGuid(),
            personneId = personne.Id,
            projetId = projet.Id,
            phaseId = (Guid?)null,
            tacheId = (Guid?)null,
            libelle = (string?)null,
            dateDebut = "1999-12-30",
            dateFin = "2000-01-04",
            heuresParJour = 4,
            statut = "confirmee",
            note = "",
        });
        var saisie = await admin.PostAsJsonAsync("/api/saisies-temps", CorpsSaisie(personne.Id, projet.Id, null, "2101-01-04"));

        foreach (var reponse in new[] { jalon, conge, affectation, saisie })
        {
            Assert.Equal(HttpStatusCode.BadRequest, reponse.StatusCode);
            Assert.Contains(MessageDate, await reponse.LireTexteAsync());
        }
    }

    [Fact]
    public async Task B3_C5_F6_dates_aux_bornes_exactes_acceptees()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);

        using var admin = hote.ClientTest("admin");
        var reponse = await admin.PostAsJsonAsync("/api/projets", CorpsProjet(debut: "2000-01-01", fin: "2100-12-31"));

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
    }

    // ---------- F6 : id déjà existant à la création ----------

    [Fact]
    public async Task B3_C5_F6_id_deja_existant_a_la_creation_est_regenere()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        var personne = await hote.PersonneAsync();
        var projet = await hote.ProjetAsync();
        using var admin = hote.ClientTest("admin");

        // Congés
        var conge1 = await admin.PostAsJsonAsync("/api/conges", CorpsConge(personne.Id, Guid.NewGuid(), "2026-03-09", "2026-03-10"));
        var congeId = (await conge1.LireJsonAsync()).GetProperty("id").GetGuid();
        var conge2 = await admin.PostAsJsonAsync("/api/conges", CorpsConge(personne.Id, congeId, "2026-04-06", "2026-04-07"));
        Assert.Equal(HttpStatusCode.Created, conge2.StatusCode);
        Assert.NotEqual(congeId, (await conge2.LireJsonAsync()).GetProperty("id").GetGuid());

        // Affectations
        object Affectation(Guid id) => new
        {
            id,
            personneId = personne.Id,
            projetId = projet.Id,
            phaseId = (Guid?)null,
            tacheId = (Guid?)null,
            libelle = (string?)null,
            dateDebut = "2026-03-09",
            dateFin = "2026-03-13",
            heuresParJour = 4,
            statut = "confirmee",
            note = "",
        };
        var aff1 = await admin.PostAsJsonAsync("/api/affectations", Affectation(Guid.NewGuid()));
        var affId = (await aff1.LireJsonAsync()).GetProperty("id").GetGuid();
        var aff2 = await admin.PostAsJsonAsync("/api/affectations", Affectation(affId));
        Assert.Equal(HttpStatusCode.Created, aff2.StatusCode);
        Assert.NotEqual(affId, (await aff2.LireJsonAsync()).GetProperty("id").GetGuid());

        // Saisies
        var saisie1 = await admin.PostAsJsonAsync("/api/saisies-temps", CorpsSaisie(personne.Id, projet.Id, null, "2026-03-10"));
        var saisieId = (await saisie1.LireJsonAsync()).GetProperty("id").GetGuid();
        var saisie2 = await admin.PostAsJsonAsync("/api/saisies-temps", CorpsSaisie(personne.Id, projet.Id, null, "2026-03-11", saisieId));
        Assert.Equal(HttpStatusCode.Created, saisie2.StatusCode);
        Assert.NotEqual(saisieId, (await saisie2.LireJsonAsync()).GetProperty("id").GetGuid());

        // Personnes
        var profil = new Profil { Id = Aide.Id(), Nom = Aide.Unique("profil"), CompetenceIds = [] };
        await hote.SauverAsync(profil);
        object NouvellePersonne(Guid id) => new
        {
            id,
            nom = Aide.Unique("nom"),
            email = $"{Aide.Unique("e")}@exemple.test",
            profilId = profil.Id,
            competenceIds = Array.Empty<Guid>(),
            equipeId = (Guid?)null,
            lieuId = (Guid?)null,
            heuresParJour = 7.5,
            tauxHoraire = (decimal?)null,
            type = "salarie",
            archive = false,
        };
        var pers = await admin.PostAsJsonAsync("/api/personnes", NouvellePersonne(personne.Id));
        Assert.Equal(HttpStatusCode.Created, pers.StatusCode);
        Assert.NotEqual(personne.Id, (await pers.LireJsonAsync()).GetProperty("id").GetGuid());
    }
}

internal static class LectureAide
{
    public static async Task<T> LireAsync<T>(this IServiceProvider services, Guid id) where T : class
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectManagement.Api.Data.AppDbContext>();
        return await db.Set<T>().FindAsync(id) ?? throw new InvalidOperationException("Introuvable");
    }
}
