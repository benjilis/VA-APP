using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Data.Seed;

/// <summary>
/// Chargement au démarrage du jeu de démonstration (après les migrations et le compte administrateur par défaut) :
/// réglage <c>Seed:DonneesDemo</c> (défaut : vrai, sauf en environnement Testing) et comptes facultatifs
/// <c>camille</c> / <c>bob</c> si <c>Seed:MotDePasseComptesDemo</c> fait au moins 12 caractères.
/// </summary>
public static class ChargementDonneesDemo
{
    public const string CleDonneesDemo = "Seed:DonneesDemo";
    public const string CleMotDePasseComptes = "Seed:MotDePasseComptesDemo";
    public const int LongueurMinimaleMotDePasse = 12;

    public static async Task ExecuterAsync(IServiceProvider services, CancellationToken annulation = default)
    {
        var configuration = services.GetRequiredService<IConfiguration>();
        var environnement = services.GetRequiredService<IHostEnvironment>();
        var journal = services.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(ChargementDonneesDemo));

        var actif = configuration.GetValue(CleDonneesDemo, !environnement.IsEnvironment("Testing"));
        if (!actif) return;

        var db = services.GetRequiredService<AppDbContext>();
        try
        {
            var tableExiste = await db.Database
                .SqlQueryRaw<bool>("SELECT to_regclass('personnes') IS NOT NULL AS \"Value\"")
                .SingleAsync(annulation);
            if (!tableExiste)
            {
                journal.LogWarning("Table personnes absente : jeu de données de démonstration non chargé.");
                return;
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            journal.LogWarning(ex, "Base injoignable : jeu de données de démonstration non chargé.");
            return;
        }

        var horloge = services.GetRequiredService<TimeProvider>();
        var aujourdhui = DateOnly.FromDateTime(horloge.GetLocalNow().DateTime);
        if (!await DonneesDemo.ChargerSiVideAsync(db, aujourdhui, annulation)) return;

        var personnes = await db.Personnes.CountAsync(annulation);
        var projets = await db.Projets.CountAsync(annulation);
        journal.LogInformation("Jeu de données de démonstration chargé ({Personnes} personnes, {Projets} projets).", personnes, projets);

        await CreerComptesAsync(services, db, configuration[CleMotDePasseComptes], horloge, journal, annulation);
    }

    private static async Task CreerComptesAsync(IServiceProvider services, AppDbContext db, string? motDePasse, TimeProvider horloge,
        ILogger journal, CancellationToken annulation)
    {
        if (string.IsNullOrEmpty(motDePasse)) return;
        if (motDePasse.Length < LongueurMinimaleMotDePasse)
        {
            journal.LogWarning("{Cle} fait moins de {Longueur} caractères : comptes de démonstration non créés.", CleMotDePasseComptes, LongueurMinimaleMotDePasse);
            return;
        }

        var hachage = services.GetRequiredService<HachageMotDePasse>();
        foreach (var (identifiant, role, nomPersonne) in new[]
        {
            ("camille", Roles.ChefDeProjet, "Camille Lefèvre"),
            ("bob", Roles.Membre, "Bob Membre"),
        })
        {
            if (await db.Comptes.AnyAsync(c => c.Identifiant == identifiant, annulation)) continue;
            var personne = await db.Personnes.SingleAsync(p => p.Nom == nomPersonne, annulation);
            db.Comptes.Add(new Compte
            {
                Identifiant = identifiant,
                Role = role,
                PersonneId = personne.Id,
                Actif = true,
                DoitChangerMotDePasse = false,
                HashMotDePasse = hachage.Hacher(motDePasse),
                CreeLe = horloge.GetUtcNow(),
            });
        }

        await db.SaveChangesAsync(annulation);
        journal.LogInformation("Comptes de démonstration « camille » et « bob » créés.");
    }
}
