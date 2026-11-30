using System.Net;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>B1-C5 / B1-C8 : /api/competences (§2.4). Les tests communs viennent de <see cref="ReferentielNomBase"/>.</summary>
public sealed class CompetencesTests(PostgresFixture postgres) : ReferentielNomBase(postgres)
{
    protected override string Route => "/api/competences";

    protected override string[] Proprietes => ["id", "nom"];

    protected override string? MessageDoublon => "Cette compétence existe déjà.";

    protected override object CorpsPour(string nom, Guid? id = null) => new { id, nom };

    [Fact]
    public async Task B1_C5_Supprimer_une_competence_referencee_par_un_profil_409()
    {
        var competence = await Graine.CompetenceAsync(Factory);
        await Graine.ProfilAsync(Factory, competence.Id);
        using var c = Admin();

        var reponse = await c.DeleteAsync($"{Route}/{competence.Id}");

        await AssertConflitAsync(reponse, MessageUtilise);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"{Route}/{competence.Id}")).StatusCode);
    }

    [Fact]
    public async Task B1_C5_Supprimer_une_competence_portee_par_une_personne_409()
    {
        var competence = await Graine.CompetenceAsync(Factory);
        var profil = await Graine.ProfilAsync(Factory);
        var personne = Graine.NouvellePersonne(profil.Id);
        personne.CompetenceIds = [competence.Id];
        await Aide.SauverAsync(Factory, personne);
        using var c = Admin();

        await AssertConflitAsync(await c.DeleteAsync($"{Route}/{competence.Id}"), MessageUtilise);
    }
}
