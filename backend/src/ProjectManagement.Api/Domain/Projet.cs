namespace ProjectManagement.Api.Domain;

public sealed class Projet
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Nom { get; set; } = "";
    public string Client { get; set; } = "";
    public string Couleur { get; set; } = "";
    public Guid? ChefDeProjetId { get; set; }
    public StatutProjet Statut { get; set; }
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public TypeBudget TypeBudget { get; set; }
    public decimal Budget { get; set; }
    public bool Facturable { get; set; }
    public string Description { get; set; } = "";
}

public sealed class Phase
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjetId { get; set; }
    public string Nom { get; set; } = "";
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public string Couleur { get; set; } = "";
    public decimal? BudgetHeures { get; set; }
}

public sealed class Jalon
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjetId { get; set; }
    public string Nom { get; set; } = "";
    public DateOnly Date { get; set; }
    public StatutJalon Statut { get; set; }
}

public sealed class Tache
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjetId { get; set; }
    public Guid? PhaseId { get; set; }
    public string Nom { get; set; } = "";
    public Guid? PersonneId { get; set; }
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public decimal HeuresEstimees { get; set; }
    public StatutTache Statut { get; set; }

    /// <summary>Lignes de la table de liaison tache_dependances (chargées automatiquement).</summary>
    public List<TacheDependance> Dependances { get; set; } = [];

    /// <summary>Vue en identifiants des prédécesseurs ; l'affectation remplace toutes les dépendances.</summary>
    public List<Guid> PredecesseurIds
    {
        get => [.. Dependances.Select(d => d.PredecesseurId)];
        set => Dependances = [.. value.Select(id => new TacheDependance { PredecesseurId = id })];
    }
}

public sealed class TacheDependance
{
    public Guid TacheId { get; set; }
    public Guid PredecesseurId { get; set; }
}

public sealed class RapportHebdo
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjetId { get; set; }
    public DateOnly Semaine { get; set; }
    public string Risques { get; set; } = "";
    public string Actions { get; set; } = "";
}
