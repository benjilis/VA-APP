using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Configurations;

internal sealed class AffectationConfiguration : IEntityTypeConfiguration<Affectation>
{
    public void Configure(EntityTypeBuilder<Affectation> e)
    {
        e.ToTable("affectations");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Libelle).HasMaxLength(Longueurs.Nom);
        e.Property(x => x.Note).HasMaxLength(Longueurs.Note).IsRequired();
        e.Property(x => x.Statut).StockeEnTexte();
        e.HasOne<Personne>().WithMany().HasForeignKey(x => x.PersonneId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Projet>().WithMany().HasForeignKey(x => x.ProjetId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Phase>().WithMany().HasForeignKey(x => x.PhaseId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Tache>().WithMany().HasForeignKey(x => x.TacheId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class CongeConfiguration : IEntityTypeConfiguration<Conge>
{
    public void Configure(EntityTypeBuilder<Conge> e)
    {
        e.ToTable("conges");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Note).HasMaxLength(Longueurs.Note).IsRequired();
        e.Property(x => x.MotifRefus).HasMaxLength(Longueurs.Note);
        e.Property(x => x.Type).StockeEnTexte();
        e.Property(x => x.Statut).StockeEnTexte();
        e.HasOne<Personne>().WithMany().HasForeignKey(x => x.PersonneId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class SaisieTempsConfiguration : IEntityTypeConfiguration<SaisieTemps>
{
    public void Configure(EntityTypeBuilder<SaisieTemps> e)
    {
        e.ToTable("saisies_temps");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.HasOne<Personne>().WithMany().HasForeignKey(x => x.PersonneId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Projet>().WithMany().HasForeignKey(x => x.ProjetId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Affectation>().WithMany().HasForeignKey(x => x.AffectationId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ModeleProjetConfiguration : IEntityTypeConfiguration<ModeleProjet>
{
    public void Configure(EntityTypeBuilder<ModeleProjet> e)
    {
        e.ToTable("modeles_projet");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Property(x => x.Description).HasMaxLength(Longueurs.Note).IsRequired();
        e.Property(x => x.Phases).StockeEnJsonb();
        e.Property(x => x.Jalons).StockeEnJsonb();
        e.Property(x => x.Taches).StockeEnJsonb();
        e.HasIndex(x => x.Nom).IsUnique();
    }
}

internal sealed class ParametresConfiguration : IEntityTypeConfiguration<Parametres>
{
    public void Configure(EntityTypeBuilder<Parametres> e)
    {
        e.ToTable("parametres");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.JoursOuvres).HasColumnType("integer[]");
    }
}
