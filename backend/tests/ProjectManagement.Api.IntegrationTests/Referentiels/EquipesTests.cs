using System.Net;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>B1-C5 / B1-C8 : /api/equipes (§2.4). Pas de règle d'unicité : deux équipes peuvent porter le même nom.</summary>
public sealed class EquipesTests(PostgresFixture postgres) : ReferentielNomBase(postgres)
{
    protected override string Route => "/api/equipes";

    protected override string[] Proprietes => ["id", "nom"];

    protected override string? MessageDoublon => null;

    protected override object CorpsPour(string nom, Guid? id = null) => new { id, nom };

    [Fact]
    public async Task B1_C5_Supprimer_une_equipe_portee_par_une_personne_409()
    {
        var equipe = await Graine.EquipeAsync(Factory);
        var profil = await Graine.ProfilAsync(Factory);
        var personne = Graine.NouvellePersonne(profil.Id);
        personne.EquipeId = equipe.Id;
        await Aide.SauverAsync(Factory, personne);
        using var c = Admin();

        await AssertConflitAsync(await c.DeleteAsync($"{Route}/{equipe.Id}"), MessageUtilise);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"{Route}/{equipe.Id}")).StatusCode);
    }
}
