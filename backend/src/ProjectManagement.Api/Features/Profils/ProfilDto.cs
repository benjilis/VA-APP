using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Profils;

public sealed record ProfilEntree(Guid? Id, string? Nom, List<Guid>? CompetenceIds);

public sealed record ProfilDto(Guid Id, string Nom, List<Guid> CompetenceIds)
{
    public static ProfilDto Depuis(Profil p) => new(p.Id, p.Nom, p.CompetenceIds);
}
