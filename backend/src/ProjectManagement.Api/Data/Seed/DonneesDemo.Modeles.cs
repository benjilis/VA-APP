using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Seed;

public static partial class DonneesDemo
{
    // Palette des projets du front (PALETTE_PROJETS) : les phases d'un modèle y prennent leur couleur dans l'ordre.
    private static readonly string[] PaletteProjets =
        ["#0B7A75", "#2F5FD0", "#7A3FB5", "#B8337A", "#C2410C", "#996300", "#3F7D20", "#F0746E", "#F2B632", "#7CC6A4"];

    private static ModeleProjet ModeleDemo(string nom, string description, int dureeJours,
        (string Nom, int Decalage, int Duree, decimal Budget)[] phases,
        (string Nom, int Decalage)[] jalons,
        (string Cle, string Nom, string Phase, int Decalage, int Duree, decimal Heures, string[] Preds)[] taches) => new()
        {
            Nom = nom,
            Description = description,
            DureeJours = dureeJours,
            Phases =
            [
                .. phases.Select((p, i) => new ModelePhase
                {
                    Cle = $"ph{i + 1}", Nom = p.Nom, Couleur = PaletteProjets[i % PaletteProjets.Length], DecalageJours = p.Decalage, DureeJours = p.Duree, BudgetHeures = p.Budget,
                }),
            ],
            Jalons = [.. jalons.Select(j => new ModeleJalon { Nom = j.Nom, DecalageJours = j.Decalage })],
            Taches =
            [
                .. taches.Select(t => new ModeleTache
                {
                    Cle = t.Cle, Nom = t.Nom, PhaseCle = t.Phase, DecalageJours = t.Decalage, DureeJours = t.Duree, HeuresEstimees = t.Heures, PredecesseurCles = [.. t.Preds],
                }),
            ],
        };

    /// <summary>Modèles de projet de démonstration (F29-C5).</summary>
    private static ModeleProjet[] ModelesDemo() =>
    [
        ModeleDemo("Site web", "Création ou refonte d'un site vitrine ou institutionnel.", 90,
            [("Cadrage", 0, 14, 40), ("Conception", 14, 21, 120), ("Réalisation", 35, 35, 320), ("Recette et mise en ligne", 70, 20, 80)],
            [("Validation des maquettes", 34), ("Mise en recette", 69), ("Mise en ligne", 89)],
            [
                ("t1", "Atelier de cadrage", "ph1", 0, 5, 24, []),
                ("t2", "Rédaction du cahier des charges", "ph1", 5, 9, 16, ["t1"]),
                ("t3", "Maquettes des pages", "ph2", 14, 14, 80, ["t2"]),
                ("t4", "Charte graphique", "ph2", 28, 7, 40, ["t3"]),
                ("t5", "Intégration des pages", "ph3", 35, 21, 160, ["t4"]),
                ("t6", "Gestion des contenus", "ph3", 56, 14, 160, ["t5"]),
                ("t7", "Recette", "ph4", 70, 12, 48, ["t6"]),
                ("t8", "Mise en ligne", "ph4", 82, 8, 32, ["t7"]),
            ]),
        ModeleDemo("Application mobile", "Application iOS et Android, du cadrage à la publication sur les stores.", 120,
            [("Cadrage", 0, 14, 40), ("Design", 14, 28, 160), ("Développement", 42, 49, 560), ("Tests et publication", 91, 29, 160)],
            [("Validation du design", 41), ("Version bêta", 90), ("Publication sur les stores", 119)],
            [
                ("t1", "Étude des besoins utilisateurs", "ph1", 0, 14, 40, []),
                ("t2", "Parcours et maquettes", "ph2", 14, 21, 100, ["t1"]),
                ("t3", "Design system mobile", "ph2", 35, 7, 60, ["t2"]),
                ("t4", "API et authentification", "ph3", 42, 21, 240, ["t3"]),
                ("t5", "Écrans et navigation", "ph3", 63, 28, 320, ["t3"]),
                ("t6", "Tests sur appareils", "ph4", 91, 14, 80, ["t4", "t5"]),
                ("t7", "Correction des anomalies", "ph4", 105, 7, 40, ["t6"]),
                ("t8", "Soumission aux stores", "ph4", 112, 8, 40, ["t7"]),
            ]),
    ];
}
