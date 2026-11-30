namespace ProjectManagement.Api.Domain;

public sealed class ModeleProjet
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Nom { get; set; } = "";
    public string Description { get; set; } = "";
    public int DureeJours { get; set; }

    // Colonnes jsonb, mêmes formes que le front.
    public List<ModelePhase> Phases { get; set; } = [];
    public List<ModeleJalon> Jalons { get; set; } = [];
    public List<ModeleTache> Taches { get; set; } = [];
}

public sealed class ModelePhase
{
    public string Cle { get; set; } = "";
    public string Nom { get; set; } = "";
    public string Couleur { get; set; } = "";
    public int DecalageJours { get; set; }
    public int DureeJours { get; set; }
    public decimal? BudgetHeures { get; set; }
}

public sealed class ModeleJalon
{
    public string Nom { get; set; } = "";
    public int DecalageJours { get; set; }
}

public sealed class ModeleTache
{
    public string Cle { get; set; } = "";
    public string Nom { get; set; } = "";
    public string? PhaseCle { get; set; }
    public int DecalageJours { get; set; }
    public int DureeJours { get; set; }
    public decimal HeuresEstimees { get; set; }
    public List<string> PredecesseurCles { get; set; } = [];
}
