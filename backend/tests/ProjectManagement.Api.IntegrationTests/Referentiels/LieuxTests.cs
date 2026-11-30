using System.Net;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>B1-C5 / B1-C8 : /api/lieux (§2.4).</summary>
public sealed class LieuxTests(PostgresFixture postgres) : ReferentielNomBase(postgres)
{
    protected override string Route => "/api/lieux";

    protected override string[] Proprietes => ["id", "nom"];

    protected override string? MessageDoublon => "Ce lieu existe déjà.";

    protected override object CorpsPour(string nom, Guid? id = null) => new { id, nom };

    [Fact]
    public async Task B1_C5_Supprimer_un_lieu_utilise_409_avec_le_nombre_reel_de_personnes()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var profil = await Graine.ProfilAsync(Factory);
        var personnes = Enumerable.Range(0, 3).Select(_ =>
        {
            var p = Graine.NouvellePersonne(profil.Id);
            p.LieuId = lieu.Id;
            return p;
        }).ToArray();
        await Aide.SauverAsync(Factory, [.. personnes]);
        using var c = Admin();

        var reponse = await c.DeleteAsync($"{Route}/{lieu.Id}");

        await AssertConflitAsync(reponse, "Ce lieu est utilisé par 3 personne(s).");
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"{Route}/{lieu.Id}")).StatusCode);
    }

    [Fact]
    public async Task B1_C5_Supprimer_un_lieu_utilise_par_une_seule_personne_cite_1()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var profil = await Graine.ProfilAsync(Factory);
        var p = Graine.NouvellePersonne(profil.Id);
        p.LieuId = lieu.Id;
        await Aide.SauverAsync(Factory, p);
        using var c = Admin();

        await AssertConflitAsync(await c.DeleteAsync($"{Route}/{lieu.Id}"), "Ce lieu est utilisé par 1 personne(s).");
    }

    [Fact]
    public async Task B1_C5_Supprimer_un_lieu_inutilise_204_meme_si_un_autre_lieu_est_utilise()
    {
        var lieu = await Graine.LieuAsync(Factory);
        var autre = await Graine.LieuAsync(Factory);
        var profil = await Graine.ProfilAsync(Factory);
        var p = Graine.NouvellePersonne(profil.Id);
        p.LieuId = autre.Id;
        await Aide.SauverAsync(Factory, p);
        using var c = Admin();

        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync($"{Route}/{lieu.Id}")).StatusCode);
    }
}
