using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data;

/// <summary>
/// Contexte EF Core (fournisseur PostgreSQL configuré dans Program.cs). Les configurations par entité
/// sont dans <c>Data/Configurations</c>.
/// </summary>
public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Competence> Competences => Set<Competence>();
    public DbSet<Profil> Profils => Set<Profil>();
    public DbSet<Equipe> Equipes => Set<Equipe>();
    public DbSet<Lieu> Lieux => Set<Lieu>();
    public DbSet<JourFerie> JoursFeries => Set<JourFerie>();
    public DbSet<Personne> Personnes => Set<Personne>();
    public DbSet<Projet> Projets => Set<Projet>();
    public DbSet<Phase> Phases => Set<Phase>();
    public DbSet<Jalon> Jalons => Set<Jalon>();
    public DbSet<Tache> Taches => Set<Tache>();
    public DbSet<Baseline> Baselines => Set<Baseline>();
    public DbSet<RapportHebdo> RapportsHebdo => Set<RapportHebdo>();
    public DbSet<Affectation> Affectations => Set<Affectation>();
    public DbSet<Conge> Conges => Set<Conge>();
    public DbSet<SaisieTemps> SaisiesTemps => Set<SaisieTemps>();
    public DbSet<ModeleProjet> ModelesProjet => Set<ModeleProjet>();
    public DbSet<Parametres> Parametres => Set<Parametres>();
    public DbSet<Compte> Comptes => Set<Compte>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Montants et heures : numeric(10,2).
        configurationBuilder.Properties<decimal>().HavePrecision(10, 2);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
}
