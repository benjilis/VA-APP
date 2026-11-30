using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Personnes;

public sealed record PersonneEntree(
    Guid? Id,
    string? Nom,
    string? Email,
    Guid? ProfilId,
    List<Guid>? CompetenceIds,
    Guid? EquipeId,
    Guid? LieuId,
    decimal? HeuresParJour,
    decimal? TauxHoraire,
    TypePersonne? Type,
    bool? Archive);

public sealed record PersonneDto(
    Guid Id,
    string Nom,
    string Email,
    Guid ProfilId,
    List<Guid> CompetenceIds,
    Guid? EquipeId,
    Guid? LieuId,
    decimal HeuresParJour,
    decimal? TauxHoraire,
    TypePersonne Type,
    bool Archive)
{
    /// <summary>Le taux horaire n'est restitué qu'aux utilisateurs autorisés à voir les montants (F24-C4).</summary>
    public static PersonneDto Depuis(Personne p, bool voirMontants) => new(
        p.Id, p.Nom, p.Email, p.ProfilId, p.CompetenceIds, p.EquipeId, p.LieuId, p.HeuresParJour,
        voirMontants ? p.TauxHoraire : null, p.Type, p.Archive);
}
