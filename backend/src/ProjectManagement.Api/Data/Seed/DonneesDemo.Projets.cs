using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Seed;

public static partial class DonneesDemo
{
    private const string Cobalt = "#2F5FD0";
    private const string Sarcelle = "#0B7A75";
    private const string Ocre = "#996300";
    private const string Prune = "#B8337A";
    private const string Brique = "#C2410C";
    private const string Lavande = "#B9A0F0";

    private sealed record DefProjet(string Cle, string Nom, string Client, string Couleur, string Chef, StatutProjet Statut,
        int Debut, int Fin, TypeBudget TypeBudget, decimal Budget, bool Facturable, string Description);

    private static readonly DefProjet[] ProjetsSeed =
    [
        new("p1", "Refonte du site e-commerce Delorme", "Maison Delorme", Cobalt, "alice", StatutProjet.Confirme, -8, 9, TypeBudget.Heures, 1400, true, "Refonte complète de la boutique en ligne : catalogue, panier, tunnel de commande et paiement, avec un nouveau design system."),
        new("p2", "Application mobile de suivi de livraisons", "Transports Lambert", Sarcelle, "camille", StatutProjet.Confirme, -4, 12, TypeBudget.Montant, 96000, true, "Application iOS et Android permettant aux clients de suivre leurs livraisons en temps réel."),
        new("p3", "Migration du SI RH", "Groupe Valmont", Ocre, "camille", StatutProjet.Confirme, -10, 4, TypeBudget.Heures, 900, true, "Migration de l'ancien logiciel de paie et de gestion RH vers la nouvelle plateforme, avec reprise des données historiques."),
        new("p4", "Portail client B2B", "Établissements Hervé", Prune, "alice", StatutProjet.Confirme, -1, 14, TypeBudget.Montant, 185000, true, "Portail de commande et de suivi de compte pour les clients professionnels."),
        new("p5", "API de paiement", "Pay'Ouest", Brique, "camille", StatutProjet.Confirme, -3, 5, TypeBudget.Heures, 600, true, "API d'autorisation et de rapprochement de paiements, avec webhooks et tests de charge."),
        new("p6", "Plateforme interne de veille technologique", "Interne", Lavande, "alice", StatutProjet.Provisoire, 2, 9, TypeBudget.Aucun, 0, false, "Outil interne de partage de veille technique entre les équipes, en attente d'arbitrage."),
    ];

    // Phases : projet, nom, semaine de début, semaine de fin, budget en heures.
    private static readonly (string P, string Nom, int A, int B, decimal? Heures)[] PhasesSeed =
    [
        ("p1", "Cadrage", -8, -6, 120), ("p1", "Conception", -5, -3, 260), ("p1", "Développement", -2, 5, 800), ("p1", "Recette", 6, 9, 220),
        ("p2", "Cadrage", -4, -3, null), ("p2", "Conception", -2, -1, null), ("p2", "Développement", 0, 9, null), ("p2", "Recette", 10, 12, null),
        ("p3", "Cadrage", -10, -9, 80), ("p3", "Conception", -8, -6, 180), ("p3", "Développement", -5, 0, 460), ("p3", "Recette", 1, 4, 180),
        ("p4", "Cadrage", -1, 1, null), ("p4", "Conception", 2, 4, null), ("p4", "Développement", 5, 11, null), ("p4", "Recette", 12, 14, null),
        ("p5", "Conception", -3, -2, 100), ("p5", "Développement", -1, 3, 380), ("p5", "Recette", 4, 5, 120),
        ("p6", "Cadrage", 2, 3, null), ("p6", "Conception", 4, 6, null), ("p6", "Développement", 7, 9, null),
    ];

    // Tâches : clé, projet, phase, nom, personne, semaine de début, semaine de fin, heures, statut, prédécesseurs.
    private sealed record DefTache(string Cle, string P, string Phase, string Nom, string Pers, int A, int B, decimal Heures, StatutTache Statut, string[] Preds);

    private static readonly DefTache[] TachesSeed =
    [
        new("t1a", "p1", "Cadrage", "Atelier de cadrage et backlog", "alice", -8, -8, 28, StatutTache.Terminee, []),
        new("t1b", "p1", "Conception", "Maquettes du parcours d'achat", "ines", -5, -3, 70, StatutTache.Terminee, ["t1a"]),
        new("t1c", "p1", "Développement", "Catalogue et fiches produit", "ines", -2, 3, 120, StatutTache.EnCours, ["t1b"]),
        new("t1d", "p1", "Développement", "API panier et commandes", "mathieu", -2, 3, 110, StatutTache.EnCours, ["t1b"]),
        new("t1e", "p1", "Développement", "Tunnel de commande et paiement", "yanis", 2, 5, 90, StatutTache.AFaire, ["t1c", "t1d"]),
        new("t1f", "p1", "Recette", "Recette utilisateur", "camille", 6, 8, 60, StatutTache.AFaire, ["t1e"]),
        new("t2a", "p2", "Conception", "Prototype cliquable", "nadia", -2, -1, 40, StatutTache.Terminee, []),
        new("t2b", "p2", "Développement", "API de suivi des livraisons", "sofia", 0, 5, 140, StatutTache.EnCours, ["t2a"]),
        new("t2c", "p2", "Développement", "Écrans de suivi", "julien", 1, 6, 160, StatutTache.AFaire, ["t2a"]),
        new("t2d", "p2", "Développement", "Notifications et mode hors ligne", "julien", 7, 9, 80, StatutTache.AFaire, ["t2b", "t2c"]),
        new("t3a", "p3", "Conception", "Cartographie des données RH", "thomas", -8, -6, 60, StatutTache.Terminee, []),
        new("t3b", "p3", "Développement", "Reprise de données", "sofia", -5, 0, 150, StatutTache.EnCours, ["t3a"]),
        new("t3c", "p3", "Développement", "Interfaces avec la paie", "julien", -4, 0, 130, StatutTache.EnCours, ["t3a"]),
        new("t3d", "p3", "Recette", "Recette et bascule", "camille", 1, 4, 70, StatutTache.AFaire, ["t3b", "t3c"]),
        new("t4a", "p4", "Cadrage", "Atelier de cadrage du portail", "alice", -1, 0, 24, StatutTache.EnCours, []),
        new("t4b", "p4", "Conception", "Parcours client et maquettes", "hugo", 2, 4, 80, StatutTache.AFaire, ["t4a"]),
        new("t4c", "p4", "Développement", "Socle d'authentification", "maelle", 5, 7, 90, StatutTache.AFaire, ["t4b"]),
        new("t5a", "p5", "Conception", "Contrat d'interface", "yanis", -3, -2, 30, StatutTache.Terminee, []),
        new("t5b", "p5", "Développement", "Service d'autorisation de paiement", "maelle", -1, 2, 120, StatutTache.EnCours, ["t5a"]),
        new("t5c", "p5", "Développement", "Webhooks et rapprochement", "thomas", 0, 3, 100, StatutTache.EnCours, ["t5a"]),
        new("t5d", "p5", "Recette", "Tests de charge et de sécurité", "sofia", 4, 5, 50, StatutTache.AFaire, ["t5b", "t5c"]),
        new("t6a", "p6", "Cadrage", "Cadrage de la plateforme", "alice", 2, 3, 20, StatutTache.AFaire, []),
        new("t6b", "p6", "Conception", "Prototype de veille", "hugo", 4, 6, 60, StatutTache.AFaire, ["t6a"]),
    ];

    private sealed partial class JeuDemo
    {
        public void CreerProjets()
        {
            foreach (var d in ProjetsSeed)
            {
                var projet = new Projet
                {
                    Nom = d.Nom,
                    Client = d.Client,
                    Couleur = d.Couleur,
                    ChefDeProjetId = Pers(d.Chef),
                    Statut = d.Statut,
                    DateDebut = Lun(d.Debut),
                    DateFin = Ven(d.Fin),
                    TypeBudget = d.TypeBudget,
                    Budget = d.Budget,
                    Facturable = d.Facturable,
                    Description = d.Description,
                };
                Projets.Add(projet);
                _projetId[d.Cle] = projet.Id;
                _couleurProjet[d.Cle] = d.Couleur;
            }
        }

        public void CreerPhasesJalonsTaches()
        {
            foreach (var (p, nom, a, b, heures) in PhasesSeed)
            {
                Phases.Add(new Phase
                {
                    ProjetId = _projetId[p],
                    Nom = nom,
                    DateDebut = Lun(a),
                    DateFin = Ven(b),
                    Couleur = _couleurProjet[p],
                    BudgetHeures = heures,
                });
            }

            // Jalons : projet, nom, date, statut.
            (string P, string Nom, DateOnly Date, StatutJalon Statut)[] jalons =
            [
                ("p1", "Cadrage validé", Ven(-6), StatutJalon.Atteint), ("p1", "Maquettes validées par le client", Ven(-3), StatutJalon.Atteint),
                ("p1", "Mise en recette", Lun(6), StatutJalon.AVenir), ("p1", "Mise en production", Ven(9), StatutJalon.AVenir),
                ("p2", "Prototype cliquable validé", Ven(-1), StatutJalon.Atteint), ("p2", "Version bêta", Ven(6), StatutJalon.AVenir), ("p2", "Publication sur les stores", Ven(12), StatutJalon.AVenir),
                ("p3", "Spécifications signées", Ven(-6), StatutJalon.Atteint), ("p3", "Reprise de données validée", Ven(-1), StatutJalon.Manque), ("p3", "Bascule en production", Ven(4), StatutJalon.AVenir),
                ("p4", "Cadrage validé", Ven(1), StatutJalon.AVenir), ("p4", "Maquettes validées", Ven(4), StatutJalon.AVenir), ("p4", "Livraison en recette", Ven(11), StatutJalon.AVenir),
                ("p5", "Contrat d'interface figé", Ven(-2), StatutJalon.Atteint), ("p5", "Pré-audit de sécurité", Ven(3), StatutJalon.AVenir), ("p5", "Mise en production", Ven(5), StatutJalon.AVenir),
                ("p6", "Décision go / no-go", Ven(3), StatutJalon.AVenir),
            ];
            foreach (var (p, nom, date, statut) in jalons)
            {
                Jalons.Add(new Jalon { ProjetId = _projetId[p], Nom = nom, Date = date, Statut = statut });
            }

            foreach (var d in TachesSeed) _tacheId[d.Cle] = Guid.NewGuid();
            foreach (var d in TachesSeed)
            {
                Taches.Add(new Tache
                {
                    Id = _tacheId[d.Cle],
                    ProjetId = _projetId[d.P],
                    PhaseId = PhaseId(d.P, d.Phase),
                    Nom = d.Nom,
                    PersonneId = Pers(d.Pers),
                    DateDebut = Lun(d.A),
                    DateFin = Ven(d.B),
                    HeuresEstimees = d.Heures,
                    Statut = d.Statut,
                    PredecesseurIds = [.. d.Preds.Select(x => _tacheId[x])],
                });
            }
        }

        // Baseline du projet 1, prise après le cadrage (la phase de développement a depuis glissé d'une semaine).
        public void CreerBaselineEtRapports()
        {
            var p1 = Projets[0];
            (string Nom, int A, int B, decimal Heures)[] phases =
                [("Cadrage", -8, -6, 120), ("Conception", -5, -3, 240), ("Développement", -2, 4, 740), ("Recette", 5, 8, 200)];
            Baselines.Add(new Baseline
            {
                ProjetId = p1.Id,
                DateCreation = Ven(-6),
                Projet = new BaselineProjet { DateDebut = Lun(-8), DateFin = Ven(8), Heures = 1300 },
                Phases =
                [
                    .. phases.Select(d => new BaselinePhase
                    {
                        PhaseId = PhaseId("p1", d.Nom), Nom = d.Nom, DateDebut = Lun(d.A), DateFin = Ven(d.B), Heures = d.Heures,
                    }),
                ],
                Taches =
                [
                    .. TachesSeed.Where(t => t.P == "p1").Select(t => new BaselineTache
                    {
                        TacheId = _tacheId[t.Cle], Nom = t.Nom, DateDebut = Lun(t.A), DateFin = Ven(Math.Min(t.B, 4)), Heures = t.Heures,
                    }),
                ],
            });

            RapportsHebdo.Add(new RapportHebdo
            {
                ProjetId = p1.Id,
                Semaine = Lun(-1),
                Risques = "L'environnement de test du prestataire de paiement n'est pas encore livré : risque de décalage de deux jours sur le tunnel de commande.",
                Actions = "Relancer le prestataire cette semaine. Prévoir un simulateur de paiement pour ne pas bloquer l'équipe.",
            });
            RapportsHebdo.Add(new RapportHebdo
            {
                ProjetId = Projets[2].Id,
                Semaine = Lun(-1),
                Risques = "La reprise de données révèle des écarts sur environ 3 % des dossiers salariés (dates d'ancienneté).",
                Actions = "Atelier de correction avec les RH jeudi. Décaler la validation de la reprise d'une semaine.",
            });
        }
    }
}
