using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Configurations;

internal sealed class CompetenceConfiguration : IEntityTypeConfiguration<Competence>
{
    public void Configure(EntityTypeBuilder<Competence> e)
    {
        e.ToTable("competences");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
        // L'unicité insensible à la casse (index sur lower(nom)) est créée en SQL dans la migration Initial.
    }
}

internal sealed class ProfilConfiguration : IEntityTypeConfiguration<Profil>
{
    public void Configure(EntityTypeBuilder<Profil> e)
    {
        e.ToTable("profils");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Ignore(x => x.CompetenceIds);
        e.HasMany(x => x.Liaisons).WithOne().HasForeignKey(l => l.ProfilId).OnDelete(DeleteBehavior.Restrict);
        e.Navigation(x => x.Liaisons).AutoInclude();
    }
}

internal sealed class ProfilCompetenceConfiguration : IEntityTypeConfiguration<ProfilCompetence>
{
    public void Configure(EntityTypeBuilder<ProfilCompetence> e)
    {
        e.ToTable("profil_competences");
        e.HasKey(x => new { x.ProfilId, x.CompetenceId });
        e.HasOne<Competence>().WithMany().HasForeignKey(x => x.CompetenceId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class EquipeConfiguration : IEntityTypeConfiguration<Equipe>
{
    public void Configure(EntityTypeBuilder<Equipe> e)
    {
        e.ToTable("equipes");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
    }
}

internal sealed class LieuConfiguration : IEntityTypeConfiguration<Lieu>
{
    public void Configure(EntityTypeBuilder<Lieu> e)
    {
        e.ToTable("lieux");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
    }
}

internal sealed class JourFerieConfiguration : IEntityTypeConfiguration<JourFerie>
{
    public void Configure(EntityTypeBuilder<JourFerie> e)
    {
        e.ToTable("jours_feries");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Libelle).HasMaxLength(Longueurs.Nom).IsRequired();
        e.HasOne<Lieu>().WithMany().HasForeignKey(x => x.LieuId).OnDelete(DeleteBehavior.Restrict);
        e.HasIndex(x => new { x.LieuId, x.Date }).IsUnique();
    }
}

internal sealed class PersonneConfiguration : IEntityTypeConfiguration<Personne>
{
    public void Configure(EntityTypeBuilder<Personne> e)
    {
        e.ToTable("personnes");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Nom).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Property(x => x.Email).HasMaxLength(Longueurs.Nom).IsRequired();
        e.Property(x => x.Type).StockeEnTexte();
        e.Ignore(x => x.CompetenceIds);
        e.HasOne<Profil>().WithMany().HasForeignKey(x => x.ProfilId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Equipe>().WithMany().HasForeignKey(x => x.EquipeId).OnDelete(DeleteBehavior.Restrict);
        e.HasOne<Lieu>().WithMany().HasForeignKey(x => x.LieuId).OnDelete(DeleteBehavior.Restrict);
        e.HasMany(x => x.Liaisons).WithOne().HasForeignKey(l => l.PersonneId).OnDelete(DeleteBehavior.Restrict);
        e.Navigation(x => x.Liaisons).AutoInclude();
        // L'unicité de lower(email) est créée en SQL dans la migration Initial.
    }
}

internal sealed class PersonneCompetenceConfiguration : IEntityTypeConfiguration<PersonneCompetence>
{
    public void Configure(EntityTypeBuilder<PersonneCompetence> e)
    {
        e.ToTable("personne_competences");
        e.HasKey(x => new { x.PersonneId, x.CompetenceId });
        e.HasOne<Competence>().WithMany().HasForeignKey(x => x.CompetenceId).OnDelete(DeleteBehavior.Restrict);
    }
}
