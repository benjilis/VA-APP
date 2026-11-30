namespace ProjectManagement.Api.Domain;

public sealed class Affectation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PersonneId { get; set; }
    public Guid ProjetId { get; set; }
    public Guid? PhaseId { get; set; }
    public Guid? TacheId { get; set; }
    public string? Libelle { get; set; }
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public decimal HeuresParJour { get; set; }
    public StatutAffectation Statut { get; set; }
    public string Note { get; set; } = "";
}

public sealed class Conge
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PersonneId { get; set; }
    public TypeConge Type { get; set; }
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }

    /// <summary>Null = journée entière.</summary>
    public decimal? HeuresParJour { get; set; }
    public StatutConge Statut { get; set; }
    public string Note { get; set; } = "";
    public string? MotifRefus { get; set; }
}

public sealed class SaisieTemps
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid PersonneId { get; set; }
    public Guid ProjetId { get; set; }
    public Guid? AffectationId { get; set; }
    public DateOnly Date { get; set; }
    public decimal Heures { get; set; }
}
