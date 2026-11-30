using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.SaisiesTemps;

public sealed record SaisieTempsDto(Guid Id, Guid PersonneId, Guid ProjetId, Guid? AffectationId, DateOnly Date, decimal Heures)
{
    public static SaisieTempsDto Depuis(SaisieTemps s) => new(s.Id, s.PersonneId, s.ProjetId, s.AffectationId, s.Date, s.Heures);

    public void Appliquer(SaisieTemps s)
    {
        s.PersonneId = PersonneId;
        s.ProjetId = ProjetId;
        s.AffectationId = AffectationId;
        s.Date = Date;
        s.Heures = Heures;
    }
}
