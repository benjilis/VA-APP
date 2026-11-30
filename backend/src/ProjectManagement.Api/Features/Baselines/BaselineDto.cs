using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Baselines;

/// <summary>Baseline : les parties <c>projet</c>, <c>phases</c> et <c>taches</c> (jsonb) reprennent les formes du front.</summary>
public sealed class BaselineDto
{
    public Guid Id { get; set; }
    public Guid ProjetId { get; set; }
    public DateOnly DateCreation { get; set; }
    public BaselineProjet Projet { get; set; } = new();
    public List<BaselinePhase> Phases { get; set; } = [];
    public List<BaselineTache> Taches { get; set; } = [];

    public static BaselineDto Depuis(Baseline b) => new()
    {
        Id = b.Id,
        ProjetId = b.ProjetId,
        DateCreation = b.DateCreation,
        Projet = b.Projet,
        Phases = b.Phases,
        Taches = b.Taches,
    };

    public void Appliquer(Baseline b)
    {
        b.ProjetId = ProjetId;
        b.DateCreation = DateCreation;
        b.Projet = Projet;
        b.Phases = Phases;
        b.Taches = Taches;
    }
}
