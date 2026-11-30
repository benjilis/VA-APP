using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Phases;

public sealed class PhaseDto
{
    public Guid Id { get; set; }
    public Guid ProjetId { get; set; }
    public string Nom { get; set; } = "";
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public string Couleur { get; set; } = "";
    public decimal? BudgetHeures { get; set; }

    public static PhaseDto Depuis(Phase p) => new()
    {
        Id = p.Id,
        ProjetId = p.ProjetId,
        Nom = p.Nom,
        DateDebut = p.DateDebut,
        DateFin = p.DateFin,
        Couleur = p.Couleur,
        BudgetHeures = p.BudgetHeures,
    };

    public void Appliquer(Phase p)
    {
        p.ProjetId = ProjetId;
        p.Nom = Nom.Trim();
        p.DateDebut = DateDebut;
        p.DateFin = DateFin;
        p.Couleur = Couleur;
        p.BudgetHeures = BudgetHeures;
    }
}
