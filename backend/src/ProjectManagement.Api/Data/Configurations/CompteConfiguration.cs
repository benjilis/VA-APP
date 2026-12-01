using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Configurations;

internal sealed class CompteConfiguration : IEntityTypeConfiguration<Compte>
{
    public void Configure(EntityTypeBuilder<Compte> e)
    {
        e.ToTable("comptes");
        e.HasKey(x => x.Id);
        e.Property(x => x.Id).ValueGeneratedNever();
        e.Property(x => x.Identifiant).HasMaxLength(100).IsRequired();
        e.Property(x => x.HashMotDePasse).IsRequired();
        e.Property(x => x.Role).HasMaxLength(30).IsRequired();
        e.Property(x => x.SecurityStamp).IsRequired();
        e.HasOne<Personne>().WithMany().HasForeignKey(x => x.PersonneId).OnDelete(DeleteBehavior.Restrict);
        // L'unicité insensible à la casse (index sur lower(identifiant)) est créée en SQL dans la migration Comptes.
    }
}
