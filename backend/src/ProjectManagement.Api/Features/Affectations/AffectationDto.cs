using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Affectations;

public sealed record AffectationDto(
    Guid Id,
    Guid PersonneId,
    Guid ProjetId,
    Guid? PhaseId,
    Guid? TacheId,
    string? Libelle,
    DateOnly DateDebut,
    DateOnly DateFin,
    decimal HeuresParJour,
    StatutAffectation Statut,
    string? Note)
{
    public static AffectationDto Depuis(Affectation a) => new(
        a.Id, a.PersonneId, a.ProjetId, a.PhaseId, a.TacheId, a.Libelle, a.DateDebut, a.DateFin, a.HeuresParJour, a.Statut, a.Note);

    public void Appliquer(Affectation a)
    {
        a.PersonneId = PersonneId;
        a.ProjetId = ProjetId;
        a.PhaseId = PhaseId;
        a.TacheId = TacheId;
        a.Libelle = Libelle;
        a.DateDebut = DateDebut;
        a.DateFin = DateFin;
        a.HeuresParJour = HeuresParJour;
        a.Statut = Statut;
        a.Note = Note ?? "";
    }
}
