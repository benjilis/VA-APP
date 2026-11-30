using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Lieux;

public sealed record LieuEntree(Guid? Id, string? Nom);

public sealed record LieuDto(Guid Id, string Nom)
{
    public static LieuDto Depuis(Lieu l) => new(l.Id, l.Nom);
}
