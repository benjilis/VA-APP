namespace ProjectManagement.Api.Domain;

public sealed class Competence
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Nom { get; set; } = "";
}

public sealed class Profil
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Nom { get; set; } = "";

    /// <summary>Lignes de la table de liaison profil_competences (chargées automatiquement).</summary>
    public List<ProfilCompetence> Liaisons { get; set; } = [];

    /// <summary>Vue en identifiants des compétences ; l'affectation remplace toutes les liaisons.</summary>
    public List<Guid> CompetenceIds
    {
        get => [.. Liaisons.Select(l => l.CompetenceId)];
        set => Liaisons = [.. value.Select(id => new ProfilCompetence { CompetenceId = id })];
    }
}

public sealed class ProfilCompetence
{
    public Guid ProfilId { get; set; }
    public Guid CompetenceId { get; set; }
}

public sealed class Equipe
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Nom { get; set; } = "";
}

public sealed class Lieu
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Nom { get; set; } = "";
}

public sealed class JourFerie
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid LieuId { get; set; }
    public DateOnly Date { get; set; }
    public string Libelle { get; set; } = "";
}
