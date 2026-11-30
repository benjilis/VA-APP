using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.JoursFeries;

public sealed record JourFerieEntree(Guid? Id, Guid? LieuId, DateOnly? Date, string? Libelle);

public sealed record JourFerieDto(Guid Id, Guid LieuId, DateOnly Date, string Libelle)
{
    public static JourFerieDto Depuis(JourFerie j) => new(j.Id, j.LieuId, j.Date, j.Libelle);
}
