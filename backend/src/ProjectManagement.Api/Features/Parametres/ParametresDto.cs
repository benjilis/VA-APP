namespace ProjectManagement.Api.Features.Parametres;

public sealed record ParametresEntree(List<int>? JoursOuvres, decimal? HeuresParJourDefaut, int? TauxUtilisationCible);

public sealed record ParametresDto(int[] JoursOuvres, decimal HeuresParJourDefaut, int TauxUtilisationCible)
{
    public static ParametresDto Depuis(Domain.Parametres p) => new(p.JoursOuvres, p.HeuresParJourDefaut, p.TauxUtilisationCible);
}
