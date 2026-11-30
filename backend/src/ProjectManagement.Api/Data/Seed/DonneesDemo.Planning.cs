using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Seed;

public static partial class DonneesDemo
{
    // Affectations : personne, projet, semaine de début, semaine de fin, heures par jour, statut, phase, tâche.
    private sealed record DefAffectation(string Pers, string P, int A, int B, decimal Heures, StatutAffectation Statut, string? Phase, string? Tache);

    private static DefAffectation C(string pers, string p, int a, int b, decimal heures, string? phase = null, string? tache = null) =>
        new(pers, p, a, b, heures, StatutAffectation.Confirmee, phase, tache);

    private static DefAffectation P(string pers, string p, int a, int b, decimal heures, string? phase = null, string? tache = null) =>
        new(pers, p, a, b, heures, StatutAffectation.Provisoire, phase, tache);

    private static readonly DefAffectation[] AffectationsSeed =
    [
        C("alice", "p1", -2, 4, 2), C("alice", "p4", -1, 1, 2, "Cadrage", "t4a"), C("alice", "p4", 2, 4, 2, "Conception"),
        C("alice", "p5", -2, 3, 1.5m), P("alice", "p6", 2, 4, 1, "Cadrage", "t6a"),
        C("camille", "p2", -2, 4, 3), C("camille", "p3", -2, 4, 2.5m), C("camille", "p5", -1, 3, 1.5m),
        C("bob", "p3", -2, 0, 3, "Développement"), C("bob", "p1", -2, 4, 4, "Développement"), C("bob", "p5", 1, 3, 3, "Développement"),
        C("ines", "p1", -2, 4, 6, "Développement", "t1c"),
        C("hugo", "p1", -2, -1, 6, "Développement", "t1c"), C("hugo", "p1", 0, 0, 1.5m, "Développement"),
        C("hugo", "p4", 1, 1, 5, "Cadrage"), C("hugo", "p4", 2, 3, 5, "Conception", "t4b"), P("hugo", "p6", 2, 3, 2, "Cadrage"),
        C("nadia", "p1", -2, -1, 4, "Développement"), C("nadia", "p2", 0, 3, 3, "Développement"), C("nadia", "p4", 1, 3, 1),
        C("mathieu", "p1", -2, 3, 5, "Développement", "t1d"), C("mathieu", "p5", -1, 3, 2, "Développement"),
        C("sofia", "p3", -2, -1, 6, "Développement", "t3b"), C("sofia", "p3", 0, 1, 2), C("sofia", "p2", 0, 4, 5, "Développement", "t2b"),
        C("sofia", "p5", 2, 4, 2),
        C("thomas", "p3", -2, 2, 1), C("thomas", "p5", -1, 3, 6, "Développement", "t5c"),
        C("yanis", "p1", -2, 3, 4, "Développement"), C("yanis", "p5", -2, -2, 3, "Conception", "t5a"), C("yanis", "p5", -1, -1, 3, "Développement"),
        C("yanis", "p5", 0, 1, 4, "Développement"), C("yanis", "p5", 2, 3, 3, "Développement"),
        C("julien", "p3", -2, 0, 6, "Développement", "t3c"), C("julien", "p2", 1, 4, 6, "Développement", "t2c"),
        C("maelle", "p3", -2, -2, 5, "Développement"), C("maelle", "p5", -1, 3, 5, "Développement", "t5b"), P("maelle", "p4", 1, 3, 2),
    ];

    // Congés : personne, type, début, fin, heures par jour (null = journée entière), statut, note, motif de refus.
    // Les dates sont exprimées en (semaine, jour de la semaine : 0 = lundi ... 4 = vendredi).
    private sealed record DefConge(string Pers, TypeConge Type, (int W, int J) Debut, (int W, int J) Fin, decimal? Heures, StatutConge Statut, string Note, string? Motif);

    private static readonly DefConge[] CongesSeed =
    [
        new("hugo", TypeConge.CongesPayes, (-5, 0), (-5, 4), null, StatutConge.Approuve, "Vacances", null),
        new("alice", TypeConge.Maladie, (-3, 1), (-3, 2), null, StatutConge.Approuve, "", null),
        new("ines", TypeConge.CongesPayes, (5, 0), (6, 4), null, StatutConge.Approuve, "Vacances de fin de projet", null),
        new("bob", TypeConge.CongesPayes, (6, 4), (6, 4), 3.5m, StatutConge.Approuve, "Après-midi", null),
        new("thomas", TypeConge.CongesPayes, (8, 4), (8, 4), null, StatutConge.Approuve, "Pont", null),
        new("yanis", TypeConge.CongesPayes, (4, 4), (5, 0), null, StatutConge.EnAttente, "Long week-end", null),
        new("camille", TypeConge.Autre, (5, 2), (5, 2), 3.5m, StatutConge.EnAttente, "Rendez-vous médical", null),
        new("nadia", TypeConge.CongesPayes, (3, 0), (3, 4), null, StatutConge.Refuse, "Vacances", "Semaine de la pré-recette du portail : merci de décaler."),
    ];

    private sealed partial class JeuDemo
    {
        public void CreerAffectations()
        {
            foreach (var d in AffectationsSeed)
            {
                var pilotage = d.Phase is null && d.Tache is null && (d.P == "p6" || d.Pers is "alice" or "camille");
                Affectations.Add(new Affectation
                {
                    PersonneId = Pers(d.Pers),
                    ProjetId = _projetId[d.P],
                    PhaseId = d.Phase is null ? null : PhaseId(d.P, d.Phase),
                    TacheId = d.Tache is null ? null : _tacheId[d.Tache],
                    Libelle = pilotage ? "Pilotage du projet" : null,
                    DateDebut = Lun(d.A),
                    DateFin = Ven(d.B),
                    HeuresParJour = d.Heures,
                    Statut = d.Statut,
                    Note = d.Statut == StatutAffectation.Provisoire ? "En attente de confirmation du client." : "",
                });
            }
        }

        public void CreerConges()
        {
            foreach (var d in CongesSeed)
            {
                Conges.Add(new Conge
                {
                    PersonneId = Pers(d.Pers),
                    Type = d.Type,
                    DateDebut = Lun(d.Debut.W).AddDays(d.Debut.J),
                    DateFin = Lun(d.Fin.W).AddDays(d.Fin.J),
                    HeuresParJour = d.Heures,
                    Statut = d.Statut,
                    Note = d.Note,
                    MotifRefus = d.Motif,
                });
            }
        }

        /// <summary>Temps passés sur les deux semaines écoulées, d'après les affectations confirmées.</summary>
        public void CreerSaisiesTemps()
        {
            var jours = new List<DateOnly>();
            foreach (var semaine in new[] { -2, -1 })
            {
                for (var j = 0; j < 5; j++) jours.Add(Lun(semaine).AddDays(j));
            }

            var confirmees = Affectations.Where(a => a.Statut == StatutAffectation.Confirmee).ToList();
            for (var i = 0; i < confirmees.Count; i++)
            {
                var a = confirmees[i];
                for (var k = 0; k < jours.Count; k++)
                {
                    var jour = jours[k];
                    if (jour < a.DateDebut || jour > a.DateFin || (i + k) % 13 == 0) continue;
                    var heures = (i + k) % 7 == 3 ? Math.Max(0.5m, a.HeuresParJour - 0.5m) : a.HeuresParJour;
                    SaisiesTemps.Add(new SaisieTemps { PersonneId = a.PersonneId, ProjetId = a.ProjetId, AffectationId = a.Id, Date = jour, Heures = heures });
                }
            }
        }
    }
}
