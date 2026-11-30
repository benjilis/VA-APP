using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Competences;

public sealed record CompetenceEntree(Guid? Id, string? Nom);

public sealed record CompetenceDto(Guid Id, string Nom)
{
    public static CompetenceDto Depuis(Competence c) => new(c.Id, c.Nom);
}
