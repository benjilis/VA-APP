using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Configurations;

internal sealed class ProjetConfiguration : IEntityTypeConfiguration<Projet>
{
    public void Configure(EntityTypeBuilder<Projet> e)
    {
        e.ToTable("projets");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Property(x => x.Client).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Property(x => x.Couleur).HasMaxLength(Longueurs.Couleur).IsRequired();
        e.Property(x => x.Description).HasMaxLength(Longueurs.Note).IsRequired();
        e.Property(x => x.Statut).StockeEnTexte();
        e.Property(x => x.TypeBudget).StockeEnTexte();
        e.HasOne<Personne>().WithMany().HasForeignKey(x => x.ChefDeProjetId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class PhaseConfiguration : IEntityTypeConfiguration<Phase>
{
    public void Configure(EntityTypeBuilder<Phase> e)
    {
        e.ToTable("phases");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Property(x => x.Couleur).HasMaxLength(Longueurs.Couleur).IsRequired();
        e.HasOne<Projet>().WithMany().HasForeignKey(x => x.ProjetId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class JalonConfiguration : IEntityTypeConfiguration<Jalon>
{
    public void Configure(EntityTypeBuilder<Jalon> e)
    {
        e.ToTable("jalons");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Property(x => x.Statut).StockeEnTexte();
        e.HasOne<Projet>().WithMany().HasForeignKey(x => x.ProjetId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class TacheConfiguration : IEntityTypeConfiguration<Tache>
{
    public void Configure(EntityTypeBuilder<Tache> e)
    {
        e.ToTable("taches");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Property(x => x.Statut).StockeEnTexte();
        e.Ignore(x => x.PredecesseurIds);
        e.HasOne<Projet>().WithMany().HasForeignKey(x => x.ProjetId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Phase>().WithMany().HasForeignKey(x => x.PhaseId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Personne>().WithMany().HasForeignKey(x => x.PersonneId).OnDelete(DeleteBehavior.Restrict);
        e.HasMany(x => x.Dependances).WithOne().HasForeignKey(d => d.TacheId).OnDelete(DeleteBehavior.Restrict);
        e.Navigation(x => x.Dependances).AutoInclude();
    }
}

internal sealed class TacheDependanceConfiguration : IEntityTypeConfiguration<TacheDependance>
{
    public void Configure(EntityTypeBuilder<TacheDependance> e)
    {
        e.ToTable("tache_dependances");
        e.HasKey(x => new { x.TacheId, x.PredecesseurId });
        e.HasOne<Tache>().WithMany().HasForeignKey(x => x.PredecesseurId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class BaselineConfiguration : IEntityTypeConfiguration<Baseline>
{
    public void Configure(EntityTypeBuilder<Baseline> e)
    {
        e.ToTable("baselines");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Projet).StockeEnJsonb();
        e.Property(x => x.Phases).StockeEnJsonb();
        e.Property(x => x.Taches).StockeEnJsonb();
        e.HasOne<Projet>().WithMany().HasForeignKey(x => x.ProjetId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class RapportHebdoConfiguration : IEntityTypeConfiguration<RapportHebdo>
{
    public void Configure(EntityTypeBuilder<RapportHebdo> e)
    {
        e.ToTable("rapports_hebdo");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Risques).HasMaxLength(Longueurs.Note).IsRequired();
        e.Property(x => x.Actions).HasMaxLength(Longueurs.Note).IsRequired();
        e.HasOne<Projet>().WithMany().HasForeignKey(x => x.ProjetId).OnDelete(DeleteBehavior.Restrict);
        e.HasIndex(x => new { x.ProjetId, x.Semaine }).IsUnique();
    }
}
