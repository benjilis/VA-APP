using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests;

/// <summary>Construit et persiste les lignes parentes nécessaires aux clés étrangères.</summary>
internal static class Graine
{
    public static async Task<Competence> CompetenceAsync(ApiFactory f)
    {
        var c = new Competence { Id = Aide.Id(), Nom = Aide.Unique("comp") };
        await Aide.SauverAsync(f, c);
        return c;
    }

    public static async Task<Profil> ProfilAsync(ApiFactory f, params Guid[] competenceIds)
    {
        var p = new Profil { Id = Aide.Id(), Nom = Aide.Unique("profil"), CompetenceIds = [.. competenceIds] };
        await Aide.SauverAsync(f, p);
        return p;
    }

    public static async Task<Lieu> LieuAsync(ApiFactory f)
    {
        var l = new Lieu { Id = Aide.Id(), Nom = Aide.Unique("lieu") };
        await Aide.SauverAsync(f, l);
        return l;
    }

    public static async Task<Equipe> EquipeAsync(ApiFactory f)
    {
        var e = new Equipe { Id = Aide.Id(), Nom = Aide.Unique("equipe") };
        await Aide.SauverAsync(f, e);
        return e;
    }

    public static Personne NouvellePersonne(Guid profilId, string? email = null) => new()
    {
        Id = Aide.Id(),
        Nom = Aide.Unique("pers"),
        Email = email ?? $"{Aide.Unique("p")}@exemple.test",
        ProfilId = profilId,
        CompetenceIds = [],
        EquipeId = null,
        LieuId = null,
        HeuresParJour = 7.5m,
        TauxHoraire = null,
        Type = TypePersonne.Salarie,
        Archive = false,
    };

    public static async Task<Personne> PersonneAsync(ApiFactory f)
    {
        var profil = await ProfilAsync(f);
        var p = NouvellePersonne(profil.Id);
        await Aide.SauverAsync(f, p);
        return p;
    }

    public static Projet NouveauProjet() => new()
    {
        Id = Aide.Id(),
        Nom = Aide.Unique("projet"),
        Client = "Client",
        Couleur = "#1976d2",
        ChefDeProjetId = null,
        Statut = StatutProjet.Provisoire,
        DateDebut = new DateOnly(2026, 1, 5),
        DateFin = new DateOnly(2026, 6, 30),
        TypeBudget = TypeBudget.Aucun,
        Budget = 0m,
        Facturable = false,
        Description = "",
    };

    public static async Task<Projet> ProjetAsync(ApiFactory f)
    {
        var p = NouveauProjet();
        await Aide.SauverAsync(f, p);
        return p;
    }
}
