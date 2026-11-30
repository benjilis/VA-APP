using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Modeles;

/// <summary>Modèle de projet : <c>phases</c>, <c>jalons</c> et <c>taches</c> (jsonb) reprennent les formes du front.</summary>
public sealed class ModeleProjetDto
{
    public Guid Id { get; set; }
    public string Nom { get; set; } = "";
    public string Description { get; set; } = "";
    public int DureeJours { get; set; }
    public List<ModelePhase> Phases { get; set; } = [];
    public List<ModeleJalon> Jalons { get; set; } = [];
    public List<ModeleTache> Taches { get; set; } = [];

    public static ModeleProjetDto Depuis(ModeleProjet m) => new()
    {
        Id = m.Id,
        Nom = m.Nom,
        Description = m.Description,
        DureeJours = m.DureeJours,
        Phases = m.Phases,
        Jalons = m.Jalons,
        Taches = m.Taches,
    };

    public void Appliquer(ModeleProjet m)
    {
        m.Nom = Nom.Trim();
        m.Description = Description;
        m.DureeJours = DureeJours;
        m.Phases = Phases;
        m.Jalons = Jalons;
        m.Taches = Taches;
    }
}
