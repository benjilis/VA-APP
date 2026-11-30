namespace ProjectManagement.Api.Features.Auth;

public sealed record ConnexionRequete(string? Identifiant, string? MotDePasse);

public sealed record ChangementMotDePasseRequete(string? Actuel, string? Nouveau);

/// <summary>Utilisateur connecté, tel que renvoyé par la connexion et <c>moi</c> (jamais de hash).</summary>
public sealed record SessionDto(Guid Id, string Identifiant, string Role, Guid? PersonneId, bool DoitChangerMotDePasse);
