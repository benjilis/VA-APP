using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Taches;

public sealed class TacheDto
{
    public Guid Id { get; set; }
    public Guid ProjetId { get; set; }
    public Guid? PhaseId { get; set; }
    public string Nom { get; set; } = "";
    public Guid? PersonneId { get; set; }
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public decimal HeuresEstimees { get; set; }
    public StatutTache Statut { get; set; }
    public List<Guid> PredecesseurIds { get; set; } = [];

    public static TacheDto Depuis(Tache t) => new()
    {
        Id = t.Id,
        ProjetId = t.ProjetId,
        PhaseId = t.PhaseId,
        Nom = t.Nom,
        PersonneId = t.PersonneId,
        DateDebut = t.DateDebut,
        DateFin = t.DateFin,
        HeuresEstimees = t.HeuresEstimees,
        Statut = t.Statut,
        PredecesseurIds = t.PredecesseurIds,
    };

    /// <summary>Copie les champs sur la tâche (les dépendances sont synchronisées par le contrôleur).</summary>
    public void Appliquer(Tache t)
    {
        t.ProjetId = ProjetId;
        t.PhaseId = PhaseId;
        t.Nom = Nom.Trim();
        t.PersonneId = PersonneId;
        t.DateDebut = DateDebut;
        t.DateFin = DateFin;
        t.HeuresEstimees = HeuresEstimees;
        t.Statut = Statut;
    }
}
