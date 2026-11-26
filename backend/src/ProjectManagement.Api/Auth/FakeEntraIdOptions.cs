namespace ProjectManagement.Api.Auth;

/// <summary>
/// Configuration de l'authentification Entra ID simulée.
/// À remplacer par Microsoft.Identity.Web (AddMicrosoftIdentityWebApi) lors de la vraie intégration.
/// </summary>
public sealed class FakeEntraIdOptions
{
    public const string SectionName = "FakeEntraId";

    public string TenantId { get; set; } = "00000000-0000-0000-0000-000000000000";
    public string DefaultUserId { get; set; } = string.Empty;
    public List<FakeEntraIdUser> Users { get; set; } = [];
}

public sealed class FakeEntraIdUser
{
    public string ObjectId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public List<string> Roles { get; set; } = [];
}
