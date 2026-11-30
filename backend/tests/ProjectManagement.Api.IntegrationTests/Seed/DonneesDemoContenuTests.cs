using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Domain;
using ProjectManagement.Api.IntegrationTests.Auth;

namespace ProjectManagement.Api.IntegrationTests.Seed;

/// <summary>B3-C1 : contenu du jeu chargé sur base vierge (un seul hôte, base partagée en lecture seule par les tests).</summary>
public sealed class DonneesDemoContenuTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>, IAsyncLifetime
{
    private HoteAuth _hote = null!;

    public async Task InitializeAsync()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        _hote = await AideSeed.DemarrerAsync(cs, "Testing", "true");
    }

    public async Task DisposeAsync() => await _hote.DisposeAsync();

    [Fact]
    public async Task B3_C1_les_comptes_de_chaque_table_correspondent_au_jeu_du_front()
    {
        var c = await AideSeed.ComptesAsync(_hote);
        Assert.Equal(AttendusDemo.Competences, c["competences"]);
        Assert.Equal(AttendusDemo.Profils, c["profils"]);
        Assert.Equal(AttendusDemo.Equipes, c["equipes"]);
        Assert.Equal(AttendusDemo.Lieux, c["lieux"]);
        Assert.Equal(AttendusDemo.JoursFeries, c["joursFeries"]);
        Assert.Equal(AttendusDemo.Personnes, c["personnes"]);
        Assert.Equal(AttendusDemo.Projets, c["projets"]);
        Assert.Equal(AttendusDemo.Phases, c["phases"]);
        Assert.Equal(AttendusDemo.Jalons, c["jalons"]);
        Assert.Equal(AttendusDemo.Taches, c["taches"]);
        Assert.Equal(AttendusDemo.Baselines, c["baselines"]);
        Assert.Equal(AttendusDemo.RapportsHebdo, c["rapportsHebdo"]);
        Assert.Equal(AttendusDemo.Affectations, c["affectations"]);
        Assert.Equal(AttendusDemo.Conges, c["conges"]);
        Assert.Equal(AttendusDemo.SaisiesTemps, c["saisiesTemps"]);
        Assert.Equal(AttendusDemo.Modeles, c["modeles"]);
        Assert.Equal(1, c["parametres"]);
    }

    [Fact]
    public async Task B3_C1_les_personnes_et_projets_portent_les_noms_du_front()
    {
        var (personnes, projets) = await AideSeed.AvecDbAsync(_hote, async db =>
            (await db.Personnes.Select(p => p.Nom).ToListAsync(), await db.Projets.Select(p => p.Nom).ToListAsync()));
        foreach (var nom in new[] { "Alice Admin", "Camille Lefèvre", "Bob Membre", "Inès Moreau", "Maëlle Roux", "Thomas Vandenberghe" })
        {
            Assert.Contains(nom, personnes);
        }

        Assert.Contains("Refonte du site e-commerce Delorme", projets);
        Assert.Contains("Application mobile de suivi de livraisons", projets);
        Assert.Contains("Plateforme interne de veille technologique", projets);
    }

    [Fact]
    public async Task B3_C1_camille_Lefevre_est_cheffe_de_projet_d_au_moins_un_projet()
    {
        var (camille, chefs) = await AideSeed.AvecDbAsync(_hote, async db =>
            (await db.Personnes.SingleAsync(p => p.Nom == "Camille Lefèvre"),
             await db.Projets.Select(p => p.ChefDeProjetId).ToListAsync()));
        Assert.Contains(camille.Id, chefs);
        Assert.Equal(3, chefs.Count(id => id == camille.Id)); // p2, p3, p5 dans le jeu du front
        Assert.All(chefs, id => Assert.NotNull(id));
    }

    [Fact]
    public async Task B3_C1_tous_les_liens_sont_coherents()
    {
        await AideSeed.AvecDbAsync(_hote, async db =>
        {
            var personnes = (await db.Personnes.ToListAsync()).Select(p => p.Id).ToHashSet();
            var projets = await db.Projets.ToListAsync();
            var projetIds = projets.Select(p => p.Id).ToHashSet();
            var phases = await db.Phases.ToListAsync();
            var taches = await db.Taches.ToListAsync();
            var affectations = await db.Affectations.ToListAsync();

            Assert.All(projets, p => Assert.Contains(p.ChefDeProjetId!.Value, personnes));
            Assert.All(phases, ph => Assert.Contains(ph.ProjetId, projetIds));
            Assert.All(await db.Jalons.ToListAsync(), j => Assert.Contains(j.ProjetId, projetIds));
            foreach (var t in taches)
            {
                Assert.Contains(t.ProjetId, projetIds);
                Assert.Equal(t.ProjetId, phases.Single(ph => ph.Id == t.PhaseId).ProjetId);
                Assert.Contains(t.PersonneId!.Value, personnes);
                Assert.All(t.PredecesseurIds, pid => Assert.Contains(taches, x => x.Id == pid && x.ProjetId == t.ProjetId));
            }

            Assert.Contains(taches, t => t.PredecesseurIds.Count > 0);
            foreach (var a in affectations)
            {
                Assert.Contains(a.PersonneId, personnes);
                Assert.Contains(a.ProjetId, projetIds);
                Assert.True(a.DateDebut <= a.DateFin);
                if (a.PhaseId is { } phaseId) Assert.Equal(a.ProjetId, phases.Single(ph => ph.Id == phaseId).ProjetId);
                if (a.TacheId is { } tacheId) Assert.Equal(a.ProjetId, taches.Single(t => t.Id == tacheId).ProjetId);
            }

            var affectationIds = affectations.ToDictionary(a => a.Id);
            foreach (var s in await db.SaisiesTemps.ToListAsync())
            {
                Assert.Contains(s.PersonneId, personnes);
                var a = affectationIds[s.AffectationId!.Value];
                Assert.Equal(a.PersonneId, s.PersonneId);
                Assert.Equal(a.ProjetId, s.ProjetId);
            }

            Assert.All(await db.Conges.ToListAsync(), c => Assert.Contains(c.PersonneId, personnes));
            Assert.All(await db.RapportsHebdo.ToListAsync(), r => Assert.Contains(r.ProjetId, projetIds));
            Assert.All(await db.Baselines.ToListAsync(), b => Assert.Contains(b.ProjetId, projetIds));
            var lieux = (await db.Lieux.ToListAsync()).Select(l => l.Id).ToHashSet();
            Assert.All(await db.JoursFeries.ToListAsync(), j => Assert.Contains(j.LieuId, lieux));
            return 0;
        });
    }

    [Fact]
    public async Task B3_C1_les_parametres_sont_les_valeurs_par_defaut_en_une_seule_ligne()
    {
        var p = await AideSeed.AvecDbAsync(_hote, db => db.Parametres.SingleAsync());
        Assert.Equal(Parametres.IdUnique, p.Id);
        Assert.Equal([1, 2, 3, 4, 5], p.JoursOuvres);
        Assert.Equal(7m, p.HeuresParJourDefaut);
        Assert.Equal(80, p.TauxUtilisationCible);
    }

    [Fact]
    public async Task B3_C1_dates_relatives_au_jour_une_affectation_couvre_la_semaine_courante()
    {
        // Le serveur peut raisonner en date locale ou UTC : la semaine courante doit être couverte dans les deux cas.
        var affectations = await AideSeed.AvecDbAsync(_hote, db => db.Affectations.ToListAsync());
        foreach (var jour in new[] { DateOnly.FromDateTime(DateTime.Now), DateOnly.FromDateTime(DateTime.UtcNow) })
        {
            var lundi = jour.AddDays(-(((int)jour.DayOfWeek + 6) % 7));
            foreach (var decalage in new[] { -7, 0, 7 })
            {
                var debut = lundi.AddDays(decalage);
                var fin = debut.AddDays(6);
                Assert.Contains(affectations, a => a.DateDebut <= fin && a.DateFin >= debut);
            }

            var confirmees = affectations.Where(a => a.Statut == StatutAffectation.Confirmee);
            Assert.Contains(confirmees, a => a.DateDebut <= lundi && a.DateFin >= lundi.AddDays(4));
        }

        var projets = await AideSeed.AvecDbAsync(_hote, db => db.Projets.ToListAsync());
        var p1 = projets.Single(p => p.Nom == "Refonte du site e-commerce Delorme");
        Assert.Equal(DayOfWeek.Monday, p1.DateDebut.DayOfWeek);
        Assert.Equal(DayOfWeek.Friday, p1.DateFin.DayOfWeek);
        var ecart = DateOnly.FromDateTime(DateTime.UtcNow).DayNumber - p1.DateDebut.DayNumber;
        Assert.InRange(ecart, 8 * 7 - 1, 8 * 7 + 7); // début = lundi de la semaine -8
    }

    [Fact]
    public async Task B3_C1_les_saisies_de_temps_couvrent_les_deux_semaines_ecoulees()
    {
        var saisies = await AideSeed.AvecDbAsync(_hote, db => db.SaisiesTemps.ToListAsync());
        var aujourdhui = DateOnly.FromDateTime(DateTime.UtcNow);
        Assert.All(saisies, s =>
        {
            Assert.InRange(s.Date, aujourdhui.AddDays(-20), aujourdhui.AddDays(-1));
            Assert.NotEqual(DayOfWeek.Saturday, s.Date.DayOfWeek);
            Assert.NotEqual(DayOfWeek.Sunday, s.Date.DayOfWeek);
            Assert.True(s.Heures > 0);
        });
    }

    [Fact]
    public async Task B3_C1_conges_de_chaque_statut_et_feries_belges()
    {
        var (conges, feries, lieux) = await AideSeed.AvecDbAsync(_hote, async db =>
            (await db.Conges.ToListAsync(), await db.JoursFeries.ToListAsync(), await db.Lieux.ToListAsync()));
        Assert.Contains(conges, c => c.Statut == StatutConge.Approuve);
        Assert.Contains(conges, c => c.Statut == StatutConge.EnAttente);
        Assert.Contains(conges, c => c.Statut == StatutConge.Refuse && !string.IsNullOrEmpty(c.MotifRefus));
        var belgique = lieux.Single(l => l.Nom == "Belgique").Id;
        Assert.Contains(feries, f => f.LieuId == belgique && f.Libelle == "Fête nationale belge");
    }

    [Fact]
    public async Task B3_C1_aucun_compte_de_demo_sans_mot_de_passe_configure()
    {
        var comptes = await AideSeed.AvecDbAsync(_hote, db => db.Comptes.Select(c => c.Identifiant).ToListAsync());
        Assert.DoesNotContain("camille", comptes);
        Assert.DoesNotContain("bob", comptes);
    }

    [Fact]
    public async Task B3_C1_l_API_liste_les_projets_du_jeu_pour_un_admin()
    {
        using var admin = _hote.ClientAdminTest();
        var reponse = await admin.GetAsync("/api/projets");
        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        using var json = JsonDocument.Parse(await reponse.Content.ReadAsStringAsync());
        Assert.Equal(AttendusDemo.Projets, json.RootElement.GetArrayLength());
        var noms = json.RootElement.EnumerateArray().Select(e => e.GetProperty("nom").GetString()).ToList();
        Assert.Contains("Migration du SI RH", noms);
        Assert.Contains("API de paiement", noms);
        Assert.Contains("Portail client B2B", noms);
    }
}
