namespace ProjectManagement.Api.Domain;

/// <summary>Compte de connexion. Le rôle est stocké en texte (<c>admin</c>, <c>chef_de_projet</c>, <c>membre</c>).</summary>
public sealed class Compte
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Identifiant { get; set; } = "";
    public string HashMotDePasse { get; set; } = "";
    public string Role { get; set; } = "membre";
    public Guid? PersonneId { get; set; }
    public bool Actif { get; set; } = true;
    public bool DoitChangerMotDePasse { get; set; }
    public DateTimeOffset CreeLe { get; set; } = DateTimeOffset.UtcNow;
}
