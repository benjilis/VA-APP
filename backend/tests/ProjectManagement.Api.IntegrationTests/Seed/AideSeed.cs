using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.IntegrationTests.Auth;

namespace ProjectManagement.Api.IntegrationTests.Seed;

/// <summary>Nombres imposés par le jeu de démonstration du front (frontend/src/app/core/mock/seed/jeu-demo.ts).</summary>
internal static class AttendusDemo
{
    public const int Competences = 18; // 15 issues des 4 profils (5+5+5, le full stack n'en ajoute pas) + 3 supplémentaires
    public const int Profils = 4;
    public const int Equipes = 3;
    public const int Lieux = 2;
    public const int JoursFeries = 42; // (11 France + 10 Belgique) x 2 années
    public const int Personnes = 12;
    public const int Projets = 6;
    public const int Phases = 22; // 4+4+4+4+3+3
    public const int Jalons = 17; // 4+3+3+3+3+1
    public const int Taches = 23; // 6+4+4+3+4+2
    public const int Baselines = 1;
    public const int RapportsHebdo = 2;
    public const int Affectations = 38;
    public const int Conges = 8;
    public const int SaisiesTemps = 165; // dérivé de la règle du front sur les 35 affectations confirmées
    public const int Modeles = 2;
    public const string MotDePasseComptes = "MotDePasse-Demo-123456";
}

/// <summary>Outils des tests du jeu de démonstration : une base neuve par scénario, hôtes successifs sur la même base.</summary>
internal static class AideSeed
{
    public static Task<string> NouvelleBaseAsync(string serveur) => HoteAuth.CreerBaseAsync(serveur);

    public static Task<HoteAuth> DemarrerAsync(string cs, string environnement = "Testing", string? donneesDemo = "true", string? motDePasseComptesDemo = null)
    {
        var reglages = new Dictionary<string, string>();
        if (donneesDemo is not null) reglages["Seed:DonneesDemo"] = donneesDemo;
        if (motDePasseComptesDemo is not null) reglages["Seed:MotDePasseComptesDemo"] = motDePasseComptesDemo;
        return HoteAuth.DemarrerSurAsync(cs, environnement, reglages);
    }

    public static async Task<T> AvecDbAsync<T>(HoteAuth hote, Func<AppDbContext, Task<T>> action)
    {
        using var scope = hote.Factory.Services.CreateScope();
        return await action(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    public static Task<Dictionary<string, int>> ComptesAsync(HoteAuth hote) => AvecDbAsync(hote, async db => new Dictionary<string, int>
    {
        ["competences"] = await db.Competences.CountAsync(),
        ["profils"] = await db.Profils.CountAsync(),
        ["equipes"] = await db.Equipes.CountAsync(),
        ["lieux"] = await db.Lieux.CountAsync(),
        ["joursFeries"] = await db.JoursFeries.CountAsync(),
        ["personnes"] = await db.Personnes.CountAsync(),
        ["projets"] = await db.Projets.CountAsync(),
        ["phases"] = await db.Phases.CountAsync(),
        ["jalons"] = await db.Jalons.CountAsync(),
        ["taches"] = await db.Taches.CountAsync(),
        ["baselines"] = await db.Baselines.CountAsync(),
        ["rapportsHebdo"] = await db.RapportsHebdo.CountAsync(),
        ["affectations"] = await db.Affectations.CountAsync(),
        ["conges"] = await db.Conges.CountAsync(),
        ["saisiesTemps"] = await db.SaisiesTemps.CountAsync(),
        ["modeles"] = await db.ModelesProjet.CountAsync(),
        ["parametres"] = await db.Parametres.CountAsync(),
    });

    public static async Task AssertToutVideAsync(HoteAuth hote)
    {
        foreach (var (table, n) in await ComptesAsync(hote)) Assert.True(n == 0, $"La table {table} devrait être vide (contient {n}).");
    }
}
