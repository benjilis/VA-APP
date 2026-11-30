using System.Net;
using System.Text.Json;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>B1-C5 / B1-C8 : /api/profils (§2.4), avec <c>competenceIds</c>.</summary>
public sealed class ProfilsTests(PostgresFixture postgres) : ReferentielNomBase(postgres)
{
    protected override string Route => "/api/profils";

    protected override string[] Proprietes => ["id", "nom", "competenceIds"];

    protected override string? MessageDoublon => "Ce profil existe déjà.";

    protected override object CorpsPour(string nom, Guid? id = null) => new { id, nom, competenceIds = Array.Empty<Guid>() };

    private static object CorpsAvec(string nom, IEnumerable<Guid> competenceIds, Guid? id = null) => new { id, nom, competenceIds };

    private static List<Guid> Ids(JsonElement e) =>
        [.. e.GetProperty("competenceIds").EnumerateArray().Select(x => Guid.Parse(x.GetString()!))];

    [Fact]
    public async Task B1_C5_Creer_un_profil_restitue_ses_competenceIds()
    {
        var a = await Graine.CompetenceAsync(Factory);
        var b = await Graine.CompetenceAsync(Factory);
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsAvec(Aide.Unique("profil"), [a.Id, b.Id]));

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        var corps = await LireAsync(reponse);
        Assert.Equal(new[] { a.Id, b.Id }.Order(), Ids(corps).Order());
        var relu = await LireAsync(await c.GetAsync($"{Route}/{IdDe(corps)}"));
        Assert.Equal(new[] { a.Id, b.Id }.Order(), Ids(relu).Order());
    }

    [Fact]
    public async Task B1_C5_Modifier_un_profil_remplace_ses_competences()
    {
        var a = await Graine.CompetenceAsync(Factory);
        var b = await Graine.CompetenceAsync(Factory);
        var profil = await Graine.ProfilAsync(Factory, a.Id);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{profil.Id}", CorpsAvec(profil.Nom, [b.Id], profil.Id));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        Assert.Equal([b.Id], Ids(await LireAsync(reponse)));
        Assert.Equal([b.Id], Ids(await LireAsync(await c.GetAsync($"{Route}/{profil.Id}"))));
    }

    [Fact]
    public async Task B1_C5_Competences_inconnues_400_sur_creation_et_modification()
    {
        var profil = await Graine.ProfilAsync(Factory);
        using var c = Admin();

        await AssertErreurChampAsync(await PostAsync(c, Route, CorpsAvec(Aide.Unique("profil"), [Guid.NewGuid()])), "competenceIds");
        await AssertErreurChampAsync(await PutAsync(c, $"{Route}/{profil.Id}", CorpsAvec(profil.Nom, [Guid.NewGuid()], profil.Id)), "competenceIds");
    }

    [Fact]
    public async Task B1_C5_Competence_inconnue_parmi_des_competences_valides_400_sans_rien_creer()
    {
        var a = await Graine.CompetenceAsync(Factory);
        var nom = Aide.Unique("profil");
        using var c = Admin();

        await AssertErreurChampAsync(await PostAsync(c, Route, CorpsAvec(nom, [a.Id, Guid.NewGuid()])), "competenceIds");

        var liste = await LireAsync(await c.GetAsync(Route));
        Assert.DoesNotContain(liste.EnumerateArray(), e => Chaine(e, "nom") == nom);
    }

    [Fact]
    public async Task B1_C5_Supprimer_un_profil_porte_par_des_personnes_409_avec_le_nombre_reel()
    {
        var profil = await Graine.ProfilAsync(Factory);
        await Aide.SauverAsync(Factory, Graine.NouvellePersonne(profil.Id), Graine.NouvellePersonne(profil.Id));
        using var c = Admin();

        var reponse = await c.DeleteAsync($"{Route}/{profil.Id}");

        await AssertConflitAsync(reponse, "Ce profil est utilisé par 2 personne(s).");
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"{Route}/{profil.Id}")).StatusCode);
    }

    [Fact]
    public async Task B1_C5_Supprimer_un_profil_porte_par_une_personne_archivee_409_la_compte()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var archivee = Graine.NouvellePersonne(profil.Id);
        archivee.Archive = true;
        await Aide.SauverAsync(Factory, archivee, Graine.NouvellePersonne(profil.Id));
        using var c = Admin();

        await AssertConflitAsync(await c.DeleteAsync($"{Route}/{profil.Id}"), "Ce profil est utilisé par 2 personne(s).");
    }

    [Fact]
    public async Task B1_C5_Supprimer_un_profil_avec_competences_mais_sans_personne_204()
    {
        var a = await Graine.CompetenceAsync(Factory);
        var profil = await Graine.ProfilAsync(Factory, a.Id);
        using var c = Admin();

        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync($"{Route}/{profil.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"/api/competences/{a.Id}")).StatusCode);
    }
}
