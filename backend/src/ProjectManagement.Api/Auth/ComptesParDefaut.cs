using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Auth;

/// <summary>Crée au démarrage le compte administrateur par défaut quand aucun compte n'existe (R2 : changement obligatoire).</summary>
public sealed class ComptesParDefaut(AppDbContext db, IConfiguration configuration, IHostEnvironment environnement, HachageMotDePasse hachage,
    TimeProvider horloge, ILogger<ComptesParDefaut> journal)
{
    public const string CleMotDePasse = "ComptesParDefaut:Admin:MotDePasse";

    public async Task AssurerAsync(CancellationToken annulation = default)
    {
        bool tableExiste;
        try
        {
            tableExiste = await db.Database
                .SqlQueryRaw<bool>("SELECT to_regclass('comptes') IS NOT NULL AS \"Value\"")
                .SingleAsync(annulation);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // Base injoignable : le démarrage reste possible (la santé répond « dégradé »).
            journal.LogWarning(ex, "Base injoignable : compte administrateur par défaut non vérifié.");
            return;
        }

        if (!tableExiste)
        {
            journal.LogWarning("Table comptes absente : compte administrateur par défaut non créé.");
            return;
        }

        if (await db.Comptes.AnyAsync(annulation)) return;

        var motDePasse = configuration[CleMotDePasse];
        if (string.IsNullOrWhiteSpace(motDePasse))
        {
            if (!environnement.IsDevelopment() && !environnement.IsEnvironment("Testing"))
            {
                throw new InvalidOperationException($"Le mot de passe du compte administrateur par défaut est obligatoire : renseignez « {CleMotDePasse} ».");
            }

            journal.LogWarning("{Cle} absent : aucun compte administrateur par défaut n'est créé.", CleMotDePasse);
            return;
        }

        // Hors développement et tests, le mot de passe initial respecte la même règle que les autres (12 à 128 caractères).
        if (!environnement.IsDevelopment() && !environnement.IsEnvironment("Testing")
            && Features.Comptes.ComptesRegles.ErreurMotDePasse(motDePasse) is not null)
        {
            throw new InvalidOperationException($"Le mot de passe du compte administrateur par défaut (« {CleMotDePasse} ») doit contenir au moins 12 caractères et au plus 128.");
        }

        var identifiant = configuration["ComptesParDefaut:Admin:Identifiant"];
        var compte = new Compte
        {
            Identifiant = string.IsNullOrWhiteSpace(identifiant) ? "admin" : identifiant.Trim(),
            Role = Roles.Admin,
            Actif = true,
            DoitChangerMotDePasse = true,
            CreeLe = horloge.GetUtcNow(),
        };
        compte.HashMotDePasse = hachage.Hacher(motDePasse);
        db.Comptes.Add(compte);
        await db.SaveChangesAsync(annulation);
        journal.LogInformation("Compte administrateur par défaut « {Identifiant} » créé.", compte.Identifiant);
    }
}
