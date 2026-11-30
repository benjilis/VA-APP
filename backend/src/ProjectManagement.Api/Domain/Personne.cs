namespace ProjectManagement.Api.Domain;

public sealed class Personne
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Nom { get; set; } = "";
    public string Email { get; set; } = "";
    public Guid ProfilId { get; set; }
    public Guid? EquipeId { get; set; }
    public Guid? LieuId { get; set; }
    public decimal HeuresParJour { get; set; }
    public decimal? TauxHoraire { get; set; }
    public TypePersonne Type { get; set; }
    public bool Archive { get; set; }

    /// <summary>Lignes de la table de liaison personne_competences (chargées automatiquement).</summary>
    public List<PersonneCompetence> Liaisons { get; set; } = [];

    /// <summary>Vue en identifiants des compétences ; l'affectation remplace toutes les liaisons.</summary>
    public List<Guid> CompetenceIds
    {
        get => [.. Liaisons.Select(l => l.CompetenceId)];
        set => Liaisons = [.. value.Select(id => new PersonneCompetence { CompetenceId = id })];
    }
}

public sealed class PersonneCompetence
{
    public Guid PersonneId { get; set; }
    public Guid CompetenceId { get; set; }
}
