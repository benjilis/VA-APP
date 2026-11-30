using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Equipes;

public sealed record EquipeEntree(Guid? Id, string? Nom);

public sealed record EquipeDto(Guid Id, string Nom)
{
    public static EquipeDto Depuis(Equipe e) => new(e.Id, e.Nom);
}
