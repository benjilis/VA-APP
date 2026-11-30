using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Seed;

/// <summary>
/// Jeu de données de démonstration (port du jeu du front, frontend/src/app/core/mock/seed/jeu-demo.ts).
/// Les semaines sont désignées par leur décalage par rapport au lundi de la semaine courante.
/// </summary>
public static partial class DonneesDemo
{
    /// <summary>Charge le jeu si la table des personnes est vide ; tout ou rien. Renvoie vrai si le jeu a été chargé.</summary>
    public static async Task<bool> ChargerSiVideAsync(AppDbContext db, DateOnly aujourdhui, CancellationToken annulation = default)
    {
        if (await db.Personnes.AnyAsync(annulation)) return false;

        var jeu = new JeuDemo(aujourdhui);
        jeu.CreerReferentiels();
        jeu.CreerPersonnes();
        jeu.CreerProjets();
        jeu.CreerPhasesJalonsTaches();
        jeu.CreerBaselineEtRapports();
        jeu.CreerAffectations();
        jeu.CreerConges();
        jeu.CreerSaisiesTemps();

        await using var transaction = await db.Database.BeginTransactionAsync(annulation);
        db.AddRange(jeu.Competences);
        db.AddRange(jeu.Profils);
        db.AddRange(jeu.Equipes);
        db.AddRange(jeu.Lieux);
        db.AddRange(jeu.JoursFeries);
        db.AddRange(jeu.Personnes);
        db.AddRange(jeu.Projets);
        db.AddRange(jeu.Phases);
        db.AddRange(jeu.Jalons);
        db.AddRange(jeu.Taches);
        db.AddRange(jeu.Baselines);
        db.AddRange(jeu.RapportsHebdo);
        db.AddRange(jeu.Affectations);
        db.AddRange(jeu.Conges);
        db.AddRange(jeu.SaisiesTemps);
        db.AddRange(ModelesDemo());
        if (!await db.Parametres.AnyAsync(annulation)) db.Parametres.Add(new Parametres());
        await db.SaveChangesAsync(annulation);
        await transaction.CommitAsync(annulation);
        return true;
    }

    private sealed partial class JeuDemo(DateOnly aujourdhui)
    {
        private readonly DateOnly _aujourdhui = aujourdhui;
        private readonly DateOnly _lundi0 = aujourdhui.AddDays(-(((int)aujourdhui.DayOfWeek + 6) % 7));

        public List<Competence> Competences { get; } = [];
        public List<Profil> Profils { get; } = [];
        public List<Equipe> Equipes { get; } = [];
        public List<Lieu> Lieux { get; } = [];
        public List<JourFerie> JoursFeries { get; } = [];
        public List<Personne> Personnes { get; } = [];
        public List<Projet> Projets { get; } = [];
        public List<Phase> Phases { get; } = [];
        public List<Jalon> Jalons { get; } = [];
        public List<Tache> Taches { get; } = [];
        public List<Baseline> Baselines { get; } = [];
        public List<RapportHebdo> RapportsHebdo { get; } = [];
        public List<Affectation> Affectations { get; } = [];
        public List<Conge> Conges { get; } = [];
        public List<SaisieTemps> SaisiesTemps { get; } = [];

        private readonly Dictionary<string, Guid> _competenceId = [];
        private readonly Dictionary<string, Guid> _profilId = [];
        private readonly Dictionary<string, Guid> _equipeId = [];
        private readonly Dictionary<string, Guid> _lieuId = [];
        private readonly Dictionary<string, Guid> _personneId = [];
        private readonly Dictionary<string, Guid> _projetId = [];
        private readonly Dictionary<string, string> _couleurProjet = [];
        private readonly Dictionary<string, Guid> _tacheId = [];

        /// <summary>Lundi de la semaine de décalage <paramref name="w"/>.</summary>
        private DateOnly Lun(int w) => _lundi0.AddDays(7 * w);

        /// <summary>Vendredi de la semaine de décalage <paramref name="w"/>.</summary>
        private DateOnly Ven(int w) => _lundi0.AddDays((7 * w) + 4);

        private Guid Pers(string cle) => _personneId[cle];

        private Guid PhaseId(string projet, string nom) =>
            Phases.First(ph => ph.ProjetId == _projetId[projet] && ph.Nom == nom).Id;
    }
}
