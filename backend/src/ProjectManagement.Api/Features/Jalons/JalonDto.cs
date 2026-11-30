using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Jalons;

public sealed class JalonDto
{
    public Guid Id { get; set; }
    public Guid ProjetId { get; set; }
    public string Nom { get; set; } = "";
    public DateOnly? Date { get; set; }
    public StatutJalon Statut { get; set; }

    public static JalonDto Depuis(Jalon j) => new()
    {
        Id = j.Id,
        ProjetId = j.ProjetId,
        Nom = j.Nom,
        Date = j.Date,
        Statut = j.Statut,
    };

    public void Appliquer(Jalon j)
    {
        j.ProjetId = ProjetId;
        j.Nom = Nom.Trim();
        j.Date = Date ?? throw new InvalidOperationException("Date obligatoire (validée en amont).");
        j.Statut = Statut;
    }
}
