using Microsoft.AspNetCore.Identity;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Auth;

/// <summary>Hachage et vérification des mots de passe (PasswordHasher d'ASP.NET Core Identity).</summary>
public sealed class HachageMotDePasse
{
    private readonly PasswordHasher<Compte> _hasher = new();
    private readonly string _hashFactice;

    public HachageMotDePasse()
    {
        _hashFactice = _hasher.HashPassword(new Compte(), Guid.NewGuid().ToString("N"));
    }

    public string Hacher(string motDePasse) => _hasher.HashPassword(new Compte(), motDePasse);

    public bool Verifier(Compte compte, string motDePasse) =>
        _hasher.VerifyHashedPassword(compte, compte.HashMotDePasse, motDePasse) != PasswordVerificationResult.Failed;

    /// <summary>Dépense le même temps qu'une vérification réelle (identifiant inconnu) pour ne pas révéler l'existence du compte.</summary>
    public void VerifierFactice(string motDePasse) =>
        _hasher.VerifyHashedPassword(new Compte(), _hashFactice, motDePasse);
}
