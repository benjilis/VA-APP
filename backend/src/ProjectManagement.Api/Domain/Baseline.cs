namespace ProjectManagement.Api.Domain;

public sealed class Baseline
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProjetId { get; set; }
    public DateOnly DateCreation { get; set; }

    // Colonnes jsonb, mêmes formes que le front.
    public BaselineProjet Projet { get; set; } = new();
    public List<BaselinePhase> Phases { get; set; } = [];
    public List<BaselineTache> Taches { get; set; } = [];
}

public sealed class BaselineProjet
{
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public decimal Heures { get; set; }
}

public sealed class BaselinePhase
{
    public Guid PhaseId { get; set; }
    public string Nom { get; set; } = "";
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public decimal Heures { get; set; }
}

public sealed class BaselineTache
{
    public Guid TacheId { get; set; }
    public string Nom { get; set; } = "";
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public decimal Heures { get; set; }
}
