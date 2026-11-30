using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Conges;

public sealed record CongeDto(
    Guid Id,
    Guid PersonneId,
    TypeConge Type,
    DateOnly DateDebut,
    DateOnly DateFin,
    decimal? HeuresParJour,
    StatutConge Statut,
    string? Note,
    string? MotifRefus)
{
    public static CongeDto Depuis(Conge c) => new(
        c.Id, c.PersonneId, c.Type, c.DateDebut, c.DateFin, c.HeuresParJour, c.Statut, c.Note, c.MotifRefus);

    /// <summary>Applique le corps ; le statut et le motif de refus ne changent jamais ici.</summary>
    public void Appliquer(Conge c)
    {
        c.PersonneId = PersonneId;
        c.Type = Type;
        c.DateDebut = DateDebut;
        c.DateFin = DateFin;
        c.HeuresParJour = HeuresParJour;
        c.Note = Note ?? "";
    }
}

public sealed record RefusCongeDto(string? Motif);
