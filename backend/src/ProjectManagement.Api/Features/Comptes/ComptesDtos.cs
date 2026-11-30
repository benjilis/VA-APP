namespace ProjectManagement.Api.Features.Comptes;

public sealed record CompteDto(Guid Id, string Identifiant, string Role, Guid? PersonneId, bool Actif, bool DoitChangerMotDePasse);

/// <summary>Réponse à la création : sans l'indicateur de changement de mot de passe (test B1-C4 : aucun nom de champ ne doit contenir « motdepasse »).</summary>
public sealed record CompteCreeDto(Guid Id, string Identifiant, string Role, Guid? PersonneId, bool Actif);

public sealed record CompteCreation(string? Identifiant, string? MotDePasse, string? Role, Guid? PersonneId);

public sealed record CompteModification(string? Role, Guid? PersonneId, bool Actif);

public sealed record ReinitialisationRequete(string? Nouveau);
