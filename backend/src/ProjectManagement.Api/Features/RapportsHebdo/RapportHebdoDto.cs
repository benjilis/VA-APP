using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.RapportsHebdo;

public sealed class RapportHebdoDto
{
    public Guid Id { get; set; }
    public Guid ProjetId { get; set; }
    public DateOnly Semaine { get; set; }
    public string Risques { get; set; } = "";
    public string Actions { get; set; } = "";

    public static RapportHebdoDto Depuis(RapportHebdo r) => new()
    {
        Id = r.Id,
        ProjetId = r.ProjetId,
        Semaine = r.Semaine,
        Risques = r.Risques,
        Actions = r.Actions,
    };

    public void Appliquer(RapportHebdo r)
    {
        r.ProjetId = ProjetId;
        r.Semaine = Semaine;
        r.Risques = Risques;
        r.Actions = Actions;
    }
}
