using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>B0-C4 : chaque entité fait un aller-retour complet sur un vrai PostgreSQL.</summary>
public sealed class AllerRetourTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private string Cs => postgres.ConnectionString;

    [Fact]
    public async Task B0_C4_Competence_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var c = new Competence { Id = Aide.Id(), Nom = Aide.Unique("Réseaux é") };
        await Aide.SauverAsync(f, c);

        var relu = await Aide.LireAsync<Competence>(f, c.Id);
        Assert.Equal(c.Nom, relu.Nom);
    }

    [Fact]
    public async Task B0_C4_Profil_aller_retour_avec_competences()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var c1 = await Graine.CompetenceAsync(f);
        var c2 = await Graine.CompetenceAsync(f);
        var p = new Profil { Id = Aide.Id(), Nom = Aide.Unique("profil"), CompetenceIds = [c1.Id, c2.Id] };
        await Aide.SauverAsync(f, p);

        var relu = await Aide.LireAsync<Profil>(f, p.Id);
        Assert.Equal(p.Nom, relu.Nom);
        Assert.Equal(new[] { c1.Id, c2.Id }.Order(), relu.CompetenceIds.Order());
        Assert.Equal(2L, await Aide.ScalaireAsync(Cs, "select count(*) from profil_competences where profil_id = @id", ("id", p.Id)));
    }

    [Fact]
    public async Task B0_C4_Profil_sans_competence_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var p = await Graine.ProfilAsync(f);
        var relu = await Aide.LireAsync<Profil>(f, p.Id);
        Assert.Empty(relu.CompetenceIds);
    }

    [Fact]
    public async Task B0_C4_Equipe_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var e = await Graine.EquipeAsync(f);
        Assert.Equal(e.Nom, (await Aide.LireAsync<Equipe>(f, e.Id)).Nom);
    }

    [Fact]
    public async Task B0_C4_Lieu_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var l = await Graine.LieuAsync(f);
        Assert.Equal(l.Nom, (await Aide.LireAsync<Lieu>(f, l.Id)).Nom);
    }

    [Fact]
    public async Task B0_C4_JourFerie_aller_retour_DateOnly()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var lieu = await Graine.LieuAsync(f);
        var j = new JourFerie { Id = Aide.Id(), LieuId = lieu.Id, Date = new DateOnly(2026, 12, 31), Libelle = "Saint-Sylvestre" };
        await Aide.SauverAsync(f, j);

        var relu = await Aide.LireAsync<JourFerie>(f, j.Id);
        Assert.Equal(lieu.Id, relu.LieuId);
        Assert.Equal(new DateOnly(2026, 12, 31), relu.Date);
        Assert.Equal("Saint-Sylvestre", relu.Libelle);
        Assert.Equal("2026-12-31", await Aide.ScalaireAsync(Cs, "select to_char(date, 'YYYY-MM-DD') from jours_feries where id = @id", ("id", j.Id)));
    }

    [Fact]
    public async Task B0_C4_Personne_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var c1 = await Graine.CompetenceAsync(f);
        var c2 = await Graine.CompetenceAsync(f);
        var profil = await Graine.ProfilAsync(f, c1.Id);
        var equipe = await Graine.EquipeAsync(f);
        var lieu = await Graine.LieuAsync(f);
        var p = new Personne
        {
            Id = Aide.Id(),
            Nom = "Éloïse Dupont",
            Email = $"{Aide.Unique("eloise")}@exemple.test",
            ProfilId = profil.Id,
            CompetenceIds = [c1.Id, c2.Id],
            EquipeId = equipe.Id,
            LieuId = lieu.Id,
            HeuresParJour = 7.25m,
            TauxHoraire = 85.50m,
            Type = TypePersonne.Freelance,
            Archive = true,
        };
        await Aide.SauverAsync(f, p);

        var relu = await Aide.LireAsync<Personne>(f, p.Id);
        Assert.Equal(p.Nom, relu.Nom);
        Assert.Equal(p.Email, relu.Email);
        Assert.Equal(profil.Id, relu.ProfilId);
        Assert.Equal(new[] { c1.Id, c2.Id }.Order(), relu.CompetenceIds.Order());
        Assert.Equal(equipe.Id, relu.EquipeId);
        Assert.Equal(lieu.Id, relu.LieuId);
        Assert.Equal(7.25m, relu.HeuresParJour);
        Assert.Equal(85.50m, relu.TauxHoraire);
        Assert.Equal(TypePersonne.Freelance, relu.Type);
        Assert.True(relu.Archive);

        Assert.Equal("freelance", await Aide.ScalaireAsync(Cs, "select type from personnes where id = @id", ("id", p.Id)));
        Assert.Equal(2L, await Aide.ScalaireAsync(Cs, "select count(*) from personne_competences where personne_id = @id", ("id", p.Id)));
    }

    [Fact]
    public async Task B0_C4_Personne_nullables_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var profil = await Graine.ProfilAsync(f);
        var p = Graine.NouvellePersonne(profil.Id);
        await Aide.SauverAsync(f, p);

        var relu = await Aide.LireAsync<Personne>(f, p.Id);
        Assert.Null(relu.EquipeId);
        Assert.Null(relu.LieuId);
        Assert.Null(relu.TauxHoraire);
        Assert.Empty(relu.CompetenceIds);
        Assert.Equal(TypePersonne.Salarie, relu.Type);
        Assert.False(relu.Archive);
        Assert.Equal("salarie", await Aide.ScalaireAsync(Cs, "select type from personnes where id = @id", ("id", p.Id)));
    }

    [Fact]
    public async Task B0_C4_Projet_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var chef = await Graine.PersonneAsync(f);
        var p = new Projet
        {
            Id = Aide.Id(),
            Nom = "Refonte « portail »",
            Client = "ACME",
            Couleur = "#ff9800",
            ChefDeProjetId = chef.Id,
            Statut = StatutProjet.Confirme,
            DateDebut = new DateOnly(2026, 2, 2),
            DateFin = new DateOnly(2026, 11, 27),
            TypeBudget = TypeBudget.Montant,
            Budget = 12345.67m,
            Facturable = true,
            Description = "Description longue",
        };
        await Aide.SauverAsync(f, p);

        var relu = await Aide.LireAsync<Projet>(f, p.Id);
        Assert.Equal(p.Nom, relu.Nom);
        Assert.Equal("ACME", relu.Client);
        Assert.Equal("#ff9800", relu.Couleur);
        Assert.Equal(chef.Id, relu.ChefDeProjetId);
        Assert.Equal(StatutProjet.Confirme, relu.Statut);
        Assert.Equal(new DateOnly(2026, 2, 2), relu.DateDebut);
        Assert.Equal(new DateOnly(2026, 11, 27), relu.DateFin);
        Assert.Equal(TypeBudget.Montant, relu.TypeBudget);
        Assert.Equal(12345.67m, relu.Budget);
        Assert.True(relu.Facturable);
        Assert.Equal("Description longue", relu.Description);

        Assert.Equal("confirme", await Aide.ScalaireAsync(Cs, "select statut from projets where id = @id", ("id", p.Id)));
        Assert.Equal("montant", await Aide.ScalaireAsync(Cs, "select type_budget from projets where id = @id", ("id", p.Id)));
    }

    [Theory]
    [InlineData(StatutProjet.Provisoire, "provisoire", TypeBudget.Aucun, "aucun")]
    [InlineData(StatutProjet.Confirme, "confirme", TypeBudget.Heures, "heures")]
    [InlineData(StatutProjet.Termine, "termine", TypeBudget.Montant, "montant")]
    [InlineData(StatutProjet.Archive, "archive", TypeBudget.Aucun, "aucun")]
    public async Task B0_C4_Projet_enumerations_stockees_en_texte_du_front(StatutProjet statut, string texteStatut, TypeBudget type, string texteType)
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var p = Graine.NouveauProjet();
        p.Statut = statut;
        p.TypeBudget = type;
        await Aide.SauverAsync(f, p);

        Assert.Equal(texteStatut, await Aide.ScalaireAsync(Cs, "select statut from projets where id = @id", ("id", p.Id)));
        Assert.Equal(texteType, await Aide.ScalaireAsync(Cs, "select type_budget from projets where id = @id", ("id", p.Id)));
        var relu = await Aide.LireAsync<Projet>(f, p.Id);
        Assert.Equal(statut, relu.Statut);
        Assert.Equal(type, relu.TypeBudget);
    }

    [Fact]
    public async Task B0_C4_Projet_nullables_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var p = await Graine.ProjetAsync(f);
        var relu = await Aide.LireAsync<Projet>(f, p.Id);
        Assert.Null(relu.ChefDeProjetId);
        Assert.Equal(StatutProjet.Provisoire, relu.Statut);
        Assert.Equal(0m, relu.Budget);
        Assert.False(relu.Facturable);
        Assert.Equal("provisoire", await Aide.ScalaireAsync(Cs, "select statut from projets where id = @id", ("id", p.Id)));
    }

    [Fact]
    public async Task B0_C4_Phase_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var avecBudget = new Phase { Id = Aide.Id(), ProjetId = projet.Id, Nom = "Conception", DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 3, 31), Couleur = "#00bcd4", BudgetHeures = 120.5m };
        var sansBudget = new Phase { Id = Aide.Id(), ProjetId = projet.Id, Nom = "Recette", DateDebut = new DateOnly(2026, 4, 1), DateFin = new DateOnly(2026, 4, 30), Couleur = "#4caf50", BudgetHeures = null };
        await Aide.SauverAsync(f, avecBudget, sansBudget);

        var a = await Aide.LireAsync<Phase>(f, avecBudget.Id);
        Assert.Equal(projet.Id, a.ProjetId);
        Assert.Equal("Conception", a.Nom);
        Assert.Equal(new DateOnly(2026, 1, 5), a.DateDebut);
        Assert.Equal(new DateOnly(2026, 3, 31), a.DateFin);
        Assert.Equal("#00bcd4", a.Couleur);
        Assert.Equal(120.5m, a.BudgetHeures);
        Assert.Null((await Aide.LireAsync<Phase>(f, sansBudget.Id)).BudgetHeures);
    }

    [Theory]
    [InlineData(StatutJalon.AVenir, "a_venir")]
    [InlineData(StatutJalon.Atteint, "atteint")]
    [InlineData(StatutJalon.Manque, "manque")]
    public async Task B0_C4_Jalon_aller_retour(StatutJalon statut, string texte)
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var j = new Jalon { Id = Aide.Id(), ProjetId = projet.Id, Nom = "Livraison", Date = new DateOnly(2026, 5, 29), Statut = statut };
        await Aide.SauverAsync(f, j);

        var relu = await Aide.LireAsync<Jalon>(f, j.Id);
        Assert.Equal(projet.Id, relu.ProjetId);
        Assert.Equal("Livraison", relu.Nom);
        Assert.Equal(new DateOnly(2026, 5, 29), relu.Date);
        Assert.Equal(statut, relu.Statut);
        Assert.Equal(texte, await Aide.ScalaireAsync(Cs, "select statut from jalons where id = @id", ("id", j.Id)));
    }

    [Theory]
    [InlineData(StatutTache.AFaire, "a_faire")]
    [InlineData(StatutTache.EnCours, "en_cours")]
    [InlineData(StatutTache.Terminee, "terminee")]
    public async Task B0_C4_Tache_aller_retour_avec_predecesseurs(StatutTache statut, string texte)
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var personne = await Graine.PersonneAsync(f);
        var phase = new Phase { Id = Aide.Id(), ProjetId = projet.Id, Nom = "P", DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 2, 5), Couleur = "#000000", BudgetHeures = null };
        var pred1 = new Tache { Id = Aide.Id(), ProjetId = projet.Id, Nom = "Pred1", DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 1, 9), HeuresEstimees = 8m, Statut = StatutTache.Terminee, PredecesseurIds = [] };
        var pred2 = new Tache { Id = Aide.Id(), ProjetId = projet.Id, Nom = "Pred2", DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 1, 9), HeuresEstimees = 8m, Statut = StatutTache.Terminee, PredecesseurIds = [] };
        await Aide.SauverAsync(f, phase, pred1, pred2);

        var t = new Tache
        {
            Id = Aide.Id(),
            ProjetId = projet.Id,
            PhaseId = phase.Id,
            Nom = "Développer",
            PersonneId = personne.Id,
            DateDebut = new DateOnly(2026, 1, 12),
            DateFin = new DateOnly(2026, 1, 30),
            HeuresEstimees = 40.25m,
            Statut = statut,
            PredecesseurIds = [pred1.Id, pred2.Id],
        };
        await Aide.SauverAsync(f, t);

        var relu = await Aide.LireAsync<Tache>(f, t.Id);
        Assert.Equal(projet.Id, relu.ProjetId);
        Assert.Equal(phase.Id, relu.PhaseId);
        Assert.Equal("Développer", relu.Nom);
        Assert.Equal(personne.Id, relu.PersonneId);
        Assert.Equal(new DateOnly(2026, 1, 12), relu.DateDebut);
        Assert.Equal(new DateOnly(2026, 1, 30), relu.DateFin);
        Assert.Equal(40.25m, relu.HeuresEstimees);
        Assert.Equal(statut, relu.Statut);
        Assert.Equal(new[] { pred1.Id, pred2.Id }.Order(), relu.PredecesseurIds.Order());
        Assert.Equal(texte, await Aide.ScalaireAsync(Cs, "select statut from taches where id = @id", ("id", t.Id)));
        Assert.Equal(2L, await Aide.ScalaireAsync(Cs, "select count(*) from tache_dependances where tache_id = @id", ("id", t.Id)));
    }

    [Fact]
    public async Task B0_C4_Tache_nullables_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var t = new Tache { Id = Aide.Id(), ProjetId = projet.Id, PhaseId = null, Nom = "Libre", PersonneId = null, DateDebut = new DateOnly(2026, 3, 2), DateFin = new DateOnly(2026, 3, 2), HeuresEstimees = 0m, Statut = StatutTache.AFaire, PredecesseurIds = [] };
        await Aide.SauverAsync(f, t);

        var relu = await Aide.LireAsync<Tache>(f, t.Id);
        Assert.Null(relu.PhaseId);
        Assert.Null(relu.PersonneId);
        Assert.Empty(relu.PredecesseurIds);
        Assert.Equal(new DateOnly(2026, 3, 2), relu.DateFin);
    }

    [Fact]
    public async Task B0_C4_Baseline_aller_retour_jsonb()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var phaseId = Aide.Id();
        var tacheId = Aide.Id();
        var b = new Baseline
        {
            Id = Aide.Id(),
            ProjetId = projet.Id,
            DateCreation = new DateOnly(2026, 1, 15),
            Projet = new BaselineProjet { DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 6, 30), Heures = 410.5m },
            Phases = [new BaselinePhase { PhaseId = phaseId, Nom = "Conception", DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 2, 27), Heures = 100m }],
            Taches =
            [
                new BaselineTache { TacheId = tacheId, Nom = "Cadrage", DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 1, 9), Heures = 16.5m },
                new BaselineTache { TacheId = Aide.Id(), Nom = "Maquettes", DateDebut = new DateOnly(2026, 1, 12), DateFin = new DateOnly(2026, 1, 23), Heures = 40m },
            ],
        };
        await Aide.SauverAsync(f, b);

        var relu = await Aide.LireAsync<Baseline>(f, b.Id);
        Assert.Equal(projet.Id, relu.ProjetId);
        Assert.Equal(new DateOnly(2026, 1, 15), relu.DateCreation);
        Assert.Equal(new DateOnly(2026, 1, 5), relu.Projet.DateDebut);
        Assert.Equal(new DateOnly(2026, 6, 30), relu.Projet.DateFin);
        Assert.Equal(410.5m, relu.Projet.Heures);
        var phase = Assert.Single(relu.Phases);
        Assert.Equal(phaseId, phase.PhaseId);
        Assert.Equal("Conception", phase.Nom);
        Assert.Equal(new DateOnly(2026, 1, 5), phase.DateDebut);
        Assert.Equal(new DateOnly(2026, 2, 27), phase.DateFin);
        Assert.Equal(100m, phase.Heures);
        Assert.Equal(2, relu.Taches.Count);
        Assert.Equal(tacheId, relu.Taches[0].TacheId);
        Assert.Equal("Cadrage", relu.Taches[0].Nom);
        Assert.Equal(new DateOnly(2026, 1, 5), relu.Taches[0].DateDebut);
        Assert.Equal(new DateOnly(2026, 1, 9), relu.Taches[0].DateFin);
        Assert.Equal(16.5m, relu.Taches[0].Heures);
        Assert.Equal("Maquettes", relu.Taches[1].Nom);

        Assert.Equal("object", await Aide.ScalaireAsync(Cs, "select jsonb_typeof(projet) from baselines where id = @id", ("id", b.Id)));
        Assert.Equal("array", await Aide.ScalaireAsync(Cs, "select jsonb_typeof(phases) from baselines where id = @id", ("id", b.Id)));
        Assert.Equal(2, await Aide.ScalaireAsync(Cs, "select jsonb_array_length(taches) from baselines where id = @id", ("id", b.Id)));
    }

    [Fact]
    public async Task B0_C4_Baseline_listes_vides_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var b = new Baseline
        {
            Id = Aide.Id(),
            ProjetId = projet.Id,
            DateCreation = new DateOnly(2026, 1, 15),
            Projet = new BaselineProjet { DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 1, 6), Heures = 0m },
            Phases = [],
            Taches = [],
        };
        await Aide.SauverAsync(f, b);
        var relu = await Aide.LireAsync<Baseline>(f, b.Id);
        Assert.Empty(relu.Phases);
        Assert.Empty(relu.Taches);
    }

    [Fact]
    public async Task B0_C4_RapportHebdo_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var r = new RapportHebdo { Id = Aide.Id(), ProjetId = projet.Id, Semaine = new DateOnly(2026, 3, 9), Risques = "Retard fournisseur", Actions = "Relancer" };
        await Aide.SauverAsync(f, r);

        var relu = await Aide.LireAsync<RapportHebdo>(f, r.Id);
        Assert.Equal(projet.Id, relu.ProjetId);
        Assert.Equal(new DateOnly(2026, 3, 9), relu.Semaine);
        Assert.Equal("Retard fournisseur", relu.Risques);
        Assert.Equal("Relancer", relu.Actions);
    }

    [Theory]
    [InlineData(StatutAffectation.Confirmee, "confirmee")]
    [InlineData(StatutAffectation.Provisoire, "provisoire")]
    public async Task B0_C4_Affectation_aller_retour_complete(StatutAffectation statut, string texte)
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var personne = await Graine.PersonneAsync(f);
        var phase = new Phase { Id = Aide.Id(), ProjetId = projet.Id, Nom = "P", DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 2, 5), Couleur = "#000000", BudgetHeures = null };
        var tache = new Tache { Id = Aide.Id(), ProjetId = projet.Id, Nom = "T", DateDebut = new DateOnly(2026, 1, 5), DateFin = new DateOnly(2026, 1, 9), HeuresEstimees = 8m, Statut = StatutTache.AFaire, PredecesseurIds = [] };
        await Aide.SauverAsync(f, phase, tache);
        var a = new Affectation
        {
            Id = Aide.Id(),
            PersonneId = personne.Id,
            ProjetId = projet.Id,
            PhaseId = phase.Id,
            TacheId = tache.Id,
            Libelle = "Renfort",
            DateDebut = new DateOnly(2026, 1, 5),
            DateFin = new DateOnly(2026, 1, 9),
            HeuresParJour = 3.5m,
            Statut = statut,
            Note = "à revoir",
        };
        await Aide.SauverAsync(f, a);

        var relu = await Aide.LireAsync<Affectation>(f, a.Id);
        Assert.Equal(personne.Id, relu.PersonneId);
        Assert.Equal(projet.Id, relu.ProjetId);
        Assert.Equal(phase.Id, relu.PhaseId);
        Assert.Equal(tache.Id, relu.TacheId);
        Assert.Equal("Renfort", relu.Libelle);
        Assert.Equal(new DateOnly(2026, 1, 5), relu.DateDebut);
        Assert.Equal(new DateOnly(2026, 1, 9), relu.DateFin);
        Assert.Equal(3.5m, relu.HeuresParJour);
        Assert.Equal(statut, relu.Statut);
        Assert.Equal("à revoir", relu.Note);
        Assert.Equal(texte, await Aide.ScalaireAsync(Cs, "select statut from affectations where id = @id", ("id", a.Id)));
    }

    [Fact]
    public async Task B0_C4_Affectation_nullables_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var personne = await Graine.PersonneAsync(f);
        var a = new Affectation { Id = Aide.Id(), PersonneId = personne.Id, ProjetId = projet.Id, PhaseId = null, TacheId = null, Libelle = null, DateDebut = new DateOnly(2026, 4, 1), DateFin = new DateOnly(2026, 4, 1), HeuresParJour = 8m, Statut = StatutAffectation.Provisoire, Note = "" };
        await Aide.SauverAsync(f, a);

        var relu = await Aide.LireAsync<Affectation>(f, a.Id);
        Assert.Null(relu.PhaseId);
        Assert.Null(relu.TacheId);
        Assert.Null(relu.Libelle);
        Assert.Equal("", relu.Note);
    }

    [Theory]
    [InlineData(TypeConge.CongesPayes, "conges_payes", StatutConge.EnAttente, "en_attente")]
    [InlineData(TypeConge.Maladie, "maladie", StatutConge.Approuve, "approuve")]
    [InlineData(TypeConge.Autre, "autre", StatutConge.Refuse, "refuse")]
    public async Task B0_C4_Conge_aller_retour(TypeConge type, string texteType, StatutConge statut, string texteStatut)
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var personne = await Graine.PersonneAsync(f);
        var c = new Conge
        {
            Id = Aide.Id(),
            PersonneId = personne.Id,
            Type = type,
            DateDebut = new DateOnly(2026, 8, 3),
            DateFin = new DateOnly(2026, 8, 14),
            HeuresParJour = 4m,
            Statut = statut,
            Note = "vacances",
            MotifRefus = statut == StatutConge.Refuse ? "période chargée" : null,
        };
        await Aide.SauverAsync(f, c);

        var relu = await Aide.LireAsync<Conge>(f, c.Id);
        Assert.Equal(personne.Id, relu.PersonneId);
        Assert.Equal(type, relu.Type);
        Assert.Equal(new DateOnly(2026, 8, 3), relu.DateDebut);
        Assert.Equal(new DateOnly(2026, 8, 14), relu.DateFin);
        Assert.Equal(4m, relu.HeuresParJour);
        Assert.Equal(statut, relu.Statut);
        Assert.Equal("vacances", relu.Note);
        Assert.Equal(c.MotifRefus, relu.MotifRefus);
        Assert.Equal(texteType, await Aide.ScalaireAsync(Cs, "select type from conges where id = @id", ("id", c.Id)));
        Assert.Equal(texteStatut, await Aide.ScalaireAsync(Cs, "select statut from conges where id = @id", ("id", c.Id)));
    }

    [Fact]
    public async Task B0_C4_Conge_journee_entiere_heures_nulles()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var personne = await Graine.PersonneAsync(f);
        var c = new Conge { Id = Aide.Id(), PersonneId = personne.Id, Type = TypeConge.CongesPayes, DateDebut = new DateOnly(2026, 9, 1), DateFin = new DateOnly(2026, 9, 1), HeuresParJour = null, Statut = StatutConge.EnAttente, Note = "", MotifRefus = null };
        await Aide.SauverAsync(f, c);

        var relu = await Aide.LireAsync<Conge>(f, c.Id);
        Assert.Null(relu.HeuresParJour);
        Assert.Null(relu.MotifRefus);
    }

    [Fact]
    public async Task B0_C4_SaisieTemps_aller_retour()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var projet = await Graine.ProjetAsync(f);
        var personne = await Graine.PersonneAsync(f);
        var affectation = new Affectation { Id = Aide.Id(), PersonneId = personne.Id, ProjetId = projet.Id, PhaseId = null, TacheId = null, Libelle = null, DateDebut = new DateOnly(2026, 4, 1), DateFin = new DateOnly(2026, 4, 3), HeuresParJour = 8m, Statut = StatutAffectation.Confirmee, Note = "" };
        await Aide.SauverAsync(f, affectation);
        var avec = new SaisieTemps { Id = Aide.Id(), PersonneId = personne.Id, ProjetId = projet.Id, AffectationId = affectation.Id, Date = new DateOnly(2026, 4, 2), Heures = 6.75m };
        var sans = new SaisieTemps { Id = Aide.Id(), PersonneId = personne.Id, ProjetId = projet.Id, AffectationId = null, Date = new DateOnly(2026, 4, 3), Heures = 1m };
        await Aide.SauverAsync(f, avec, sans);

        var a = await Aide.LireAsync<SaisieTemps>(f, avec.Id);
        Assert.Equal(personne.Id, a.PersonneId);
        Assert.Equal(projet.Id, a.ProjetId);
        Assert.Equal(affectation.Id, a.AffectationId);
        Assert.Equal(new DateOnly(2026, 4, 2), a.Date);
        Assert.Equal(6.75m, a.Heures);
        Assert.Null((await Aide.LireAsync<SaisieTemps>(f, sans.Id)).AffectationId);
    }

    [Fact]
    public async Task B0_C4_ModeleProjet_aller_retour_jsonb()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        var m = new ModeleProjet
        {
            Id = Aide.Id(),
            Nom = Aide.Unique("modele"),
            Description = "Modèle standard",
            DureeJours = 90,
            Phases =
            [
                new ModelePhase { Cle = "p1", Nom = "Conception", Couleur = "#123456", DecalageJours = 0, DureeJours = 30, BudgetHeures = 80.5m },
                new ModelePhase { Cle = "p2", Nom = "Réalisation", Couleur = "#654321", DecalageJours = 30, DureeJours = 60, BudgetHeures = null },
            ],
            Jalons = [new ModeleJalon { Nom = "Go", DecalageJours = 30 }],
            Taches =
            [
                new ModeleTache { Cle = "t1", Nom = "Cadrer", PhaseCle = "p1", DecalageJours = 0, DureeJours = 5, HeuresEstimees = 12.5m, PredecesseurCles = [] },
                new ModeleTache { Cle = "t2", Nom = "Construire", PhaseCle = null, DecalageJours = 5, DureeJours = 20, HeuresEstimees = 60m, PredecesseurCles = ["t1"] },
            ],
        };
        await Aide.SauverAsync(f, m);

        var relu = await Aide.LireAsync<ModeleProjet>(f, m.Id);
        Assert.Equal(m.Nom, relu.Nom);
        Assert.Equal("Modèle standard", relu.Description);
        Assert.Equal(90, relu.DureeJours);
        Assert.Equal(2, relu.Phases.Count);
        Assert.Equal("p1", relu.Phases[0].Cle);
        Assert.Equal("Conception", relu.Phases[0].Nom);
        Assert.Equal("#123456", relu.Phases[0].Couleur);
        Assert.Equal(0, relu.Phases[0].DecalageJours);
        Assert.Equal(30, relu.Phases[0].DureeJours);
        Assert.Equal(80.5m, relu.Phases[0].BudgetHeures);
        Assert.Null(relu.Phases[1].BudgetHeures);
        var jalon = Assert.Single(relu.Jalons);
        Assert.Equal("Go", jalon.Nom);
        Assert.Equal(30, jalon.DecalageJours);
        Assert.Equal(2, relu.Taches.Count);
        Assert.Equal("t1", relu.Taches[0].Cle);
        Assert.Equal("Cadrer", relu.Taches[0].Nom);
        Assert.Equal("p1", relu.Taches[0].PhaseCle);
        Assert.Equal(12.5m, relu.Taches[0].HeuresEstimees);
        Assert.Empty(relu.Taches[0].PredecesseurCles);
        Assert.Null(relu.Taches[1].PhaseCle);
        Assert.Equal(5, relu.Taches[1].DecalageJours);
        Assert.Equal(20, relu.Taches[1].DureeJours);
        Assert.Equal(["t1"], relu.Taches[1].PredecesseurCles);

        Assert.Equal("array", await Aide.ScalaireAsync(Cs, "select jsonb_typeof(phases) from modeles_projet where id = @id", ("id", m.Id)));
        Assert.Equal("array", await Aide.ScalaireAsync(Cs, "select jsonb_typeof(jalons) from modeles_projet where id = @id", ("id", m.Id)));
        Assert.Equal(2, await Aide.ScalaireAsync(Cs, "select jsonb_array_length(taches) from modeles_projet where id = @id", ("id", m.Id)));
    }

    [Fact]
    public async Task B0_C4_Parametres_aller_retour_tableau()
    {
        await using var f = await Aide.DemarrerMigreeAsync(Cs);
        await Aide.RequeteAsync(Cs, "delete from parametres");
        var p = new Parametres { Id = Guid.Parse("00000000-0000-0000-0000-000000000001"), JoursOuvres = [1, 2, 3, 4, 6], HeuresParJourDefaut = 7.5m, TauxUtilisationCible = 85 };
        await Aide.SauverAsync(f, p);

        var relu = await Aide.LireAsync<Parametres>(f, p.Id);
        Assert.Equal(new[] { 1, 2, 3, 4, 6 }, relu.JoursOuvres);
        Assert.Equal(7.5m, relu.HeuresParJourDefaut);
        Assert.Equal(85, relu.TauxUtilisationCible);
        Assert.Equal(5, await Aide.ScalaireAsync(Cs, "select array_length(jours_ouvres, 1) from parametres where id = @id", ("id", p.Id)));
    }
}
