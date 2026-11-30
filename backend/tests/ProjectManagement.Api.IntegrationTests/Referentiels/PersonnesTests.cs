using System.Net;
using System.Text.Json;
using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.IntegrationTests.Referentiels;

/// <summary>B1-C5 / B1-C8 : /api/personnes (§2.4), archivées, montants masqués pour un membre (§2.2, F24-C4).</summary>
public sealed class PersonnesTests(PostgresFixture postgres) : ReferentielBase(postgres)
{
    private const string Route = "/api/personnes";
    private const string MessageEmail = "Cet e-mail est déjà utilisé.";
    private const string MessageHeures = "Saisissez une valeur entre 0,5 et 24.";

    private static readonly string[] Proprietes =
        ["id", "nom", "email", "profilId", "competenceIds", "equipeId", "lieuId", "heuresParJour", "tauxHoraire", "type", "archive"];

    private static string EmailUnique() => $"{Aide.Unique("p")}@exemple.test";

    private static object CorpsPour(
        Guid profilId,
        string? nom = null,
        string? email = null,
        decimal heures = 7.5m,
        decimal? taux = null,
        Guid[]? competences = null,
        Guid? equipeId = null,
        Guid? lieuId = null,
        string type = "salarie",
        bool archive = false,
        Guid? id = null) => new
        {
            id,
            nom = nom ?? Aide.Unique("pers"),
            email = email ?? EmailUnique(),
            profilId,
            competenceIds = competences ?? [],
            equipeId,
            lieuId,
            heuresParJour = heures,
            tauxHoraire = taux,
            type,
            archive,
        };

    private static List<Guid> Competences(JsonElement e) =>
        [.. e.GetProperty("competenceIds").EnumerateArray().Select(x => Guid.Parse(x.GetString()!))];

    private async Task<JsonElement> CreerAsync(Guid profilId, string? email = null, decimal? taux = null, Guid[]? competences = null)
    {
        using var c = Admin();
        var reponse = await PostAsync(c, Route, CorpsPour(profilId, email: email, taux: taux, competences: competences));
        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        return await LireAsync(reponse);
    }

    // ---------- Nominal ----------

    [Fact]
    public async Task B1_C5_Creer_renvoie_201_Location_et_corps_conforme_au_modele_du_front()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var equipe = await Graine.EquipeAsync(Factory);
        var lieu = await Graine.LieuAsync(Factory);
        var email = EmailUnique();
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(profil.Id, "Alice Martin", email, 7.5m, 55.5m, equipeId: equipe.Id, lieuId: lieu.Id, type: "freelance"));

        Assert.Equal(HttpStatusCode.Created, reponse.StatusCode);
        var corps = await LireAsync(reponse);
        AssertForme(corps, Proprietes);
        Assert.Equal("Alice Martin", Chaine(corps, "nom"));
        Assert.Equal(email, Chaine(corps, "email"));
        Assert.Equal(profil.Id, Guid.Parse(Chaine(corps, "profilId")));
        Assert.Equal(equipe.Id, Guid.Parse(Chaine(corps, "equipeId")));
        Assert.Equal(lieu.Id, Guid.Parse(Chaine(corps, "lieuId")));
        Assert.Equal(7.5m, corps.GetProperty("heuresParJour").GetDecimal());
        Assert.Equal(55.5m, corps.GetProperty("tauxHoraire").GetDecimal());
        Assert.Equal("freelance", Chaine(corps, "type"));
        Assert.False(corps.GetProperty("archive").GetBoolean());
        AssertLocation(reponse, Route, IdDe(corps));
    }

    [Fact]
    public async Task B1_C5_Creer_sans_equipe_ni_lieu_ni_taux_restitue_des_null()
    {
        var profil = await Graine.ProfilAsync(Factory);

        var corps = await CreerAsync(profil.Id);

        Assert.Equal(JsonValueKind.Null, corps.GetProperty("equipeId").ValueKind);
        Assert.Equal(JsonValueKind.Null, corps.GetProperty("lieuId").ValueKind);
        Assert.Equal(JsonValueKind.Null, corps.GetProperty("tauxHoraire").ValueKind);
        Assert.Equal(0, corps.GetProperty("competenceIds").GetArrayLength());
    }

    [Fact]
    public async Task B1_C8_Creer_puis_lire_par_id_et_dans_la_liste()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var cree = await CreerAsync(profil.Id, taux: 40m);
        var id = IdDe(cree);
        using var c = Admin();

        var lu = await LireAsync(await c.GetAsync($"{Route}/{id}"));
        var liste = await LireAsync(await c.GetAsync(Route));

        AssertForme(lu, Proprietes);
        Assert.Equal(Chaine(cree, "email"), Chaine(lu, "email"));
        var dansListe = Assert.Single(liste.EnumerateArray(), e => IdDe(e) == id);
        AssertForme(dansListe, Proprietes);
    }

    [Fact]
    public async Task B1_C5_Les_competenceIds_sont_restitues_a_la_creation_au_detail_et_dans_la_liste()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var a = await Graine.CompetenceAsync(Factory);
        var b = await Graine.CompetenceAsync(Factory);
        var cree = await CreerAsync(profil.Id, competences: [a.Id, b.Id]);
        var id = IdDe(cree);
        using var c = Admin();

        var attendu = new[] { a.Id, b.Id }.Order().ToList();
        Assert.Equal(attendu, Competences(cree).Order());
        Assert.Equal(attendu, Competences(await LireAsync(await c.GetAsync($"{Route}/{id}"))).Order());
        var liste = await LireAsync(await c.GetAsync(Route));
        Assert.Equal(attendu, Competences(Assert.Single(liste.EnumerateArray(), e => IdDe(e) == id)).Order());
    }

    [Fact]
    public async Task B1_C5_Modifier_renvoie_200_remplace_les_competences_et_persiste()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var a = await Graine.CompetenceAsync(Factory);
        var b = await Graine.CompetenceAsync(Factory);
        var cree = await CreerAsync(profil.Id, competences: [a.Id]);
        var id = IdDe(cree);
        var email = Chaine(cree, "email");
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(profil.Id, "Nouveau Nom", email, 6m, 61m, [b.Id], type: "freelance", archive: false, id: id));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        var relu = await LireAsync(await c.GetAsync($"{Route}/{id}"));
        Assert.Equal("Nouveau Nom", Chaine(relu, "nom"));
        Assert.Equal(6m, relu.GetProperty("heuresParJour").GetDecimal());
        Assert.Equal(61m, relu.GetProperty("tauxHoraire").GetDecimal());
        Assert.Equal("freelance", Chaine(relu, "type"));
        Assert.Equal([b.Id], Competences(relu));
    }

    [Fact]
    public async Task B1_C5_Modifier_en_archivant_retire_la_personne_de_la_liste_par_defaut()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var cree = await CreerAsync(profil.Id);
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(profil.Id, Chaine(cree, "nom"), Chaine(cree, "email"), archive: true, id: id));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        Assert.True((await LireAsync(reponse)).GetProperty("archive").GetBoolean());
        var defaut = await LireAsync(await c.GetAsync(Route));
        Assert.DoesNotContain(defaut.EnumerateArray(), e => IdDe(e) == id);
    }

    [Fact]
    public async Task B1_C5_Supprimer_renvoie_204_puis_404()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var id = IdDe(await CreerAsync(profil.Id));
        using var c = Admin();

        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync($"{Route}/{id}")).StatusCode);
        await AssertNonTrouveAsync(await c.GetAsync($"{Route}/{id}"));
    }

    [Fact]
    public async Task B1_C5_Supprimer_une_personne_chef_d_un_projet_409()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var personne = Graine.NouvellePersonne(profil.Id);
        var projet = Graine.NouveauProjet();
        projet.ChefDeProjetId = personne.Id;
        await Aide.SauverAsync(Factory, personne, projet);
        using var c = Admin();

        await AssertConflitAsync(await c.DeleteAsync($"{Route}/{personne.Id}"), MessageUtilise);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"{Route}/{personne.Id}")).StatusCode);
    }

    // ---------- Archivées ----------

    [Fact]
    public async Task B1_C5_Liste_par_defaut_exclut_les_archivees_et_archives_true_les_inclut()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var active = Graine.NouvellePersonne(profil.Id);
        var archivee = Graine.NouvellePersonne(profil.Id);
        archivee.Archive = true;
        await Aide.SauverAsync(Factory, active, archivee);
        using var c = Admin();

        var defaut = (await LireAsync(await c.GetAsync(Route))).EnumerateArray().Select(IdDe).ToList();
        var explicite = (await LireAsync(await c.GetAsync($"{Route}?archives=false"))).EnumerateArray().Select(IdDe).ToList();
        var toutes = (await LireAsync(await c.GetAsync($"{Route}?archives=true"))).EnumerateArray().Select(IdDe).ToList();

        Assert.Contains(active.Id, defaut);
        Assert.DoesNotContain(archivee.Id, defaut);
        Assert.Contains(active.Id, explicite);
        Assert.DoesNotContain(archivee.Id, explicite);
        Assert.Contains(active.Id, toutes);
        Assert.Contains(archivee.Id, toutes);
    }

    [Fact]
    public async Task B1_C5_Le_detail_d_une_personne_archivee_reste_accessible()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var archivee = Graine.NouvellePersonne(profil.Id);
        archivee.Archive = true;
        await Aide.SauverAsync(Factory, archivee);
        using var c = Admin();

        var reponse = await c.GetAsync($"{Route}/{archivee.Id}");

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
        Assert.True((await LireAsync(reponse)).GetProperty("archive").GetBoolean());
    }

    // ---------- Montants masqués (F24-C4) ----------

    [Fact]
    public async Task B1_C5_Membre_ne_voit_pas_le_tauxHoraire_dans_la_liste_ni_le_detail()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var personne = Graine.NouvellePersonne(profil.Id);
        personne.TauxHoraire = 55m;
        await Aide.SauverAsync(Factory, personne);
        using var membre = Membre();

        var detail = await LireAsync(await membre.GetAsync($"{Route}/{personne.Id}"));
        var liste = await LireAsync(await membre.GetAsync(Route));

        Assert.Equal(JsonValueKind.Null, detail.GetProperty("tauxHoraire").ValueKind);
        var dansListe = Assert.Single(liste.EnumerateArray(), e => IdDe(e) == personne.Id);
        Assert.Equal(JsonValueKind.Null, dansListe.GetProperty("tauxHoraire").ValueKind);
        AssertForme(dansListe, Proprietes);
        Assert.Equal(personne.Email, Chaine(detail, "email"));
    }

    [Fact]
    public async Task B1_C5_Membre_connecte_ne_voit_pas_non_plus_son_propre_taux()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var personne = Graine.NouvellePersonne(profil.Id);
        personne.TauxHoraire = 70m;
        await Aide.SauverAsync(Factory, personne);
        using var membre = Factory.ClientMembre(personne.Id);

        var detail = await LireAsync(await membre.GetAsync($"{Route}/{personne.Id}"));

        Assert.Equal(JsonValueKind.Null, detail.GetProperty("tauxHoraire").ValueKind);
    }

    [Fact]
    public async Task B1_C5_Chef_et_admin_voient_le_tauxHoraire()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var personne = Graine.NouvellePersonne(profil.Id);
        personne.TauxHoraire = 55m;
        await Aide.SauverAsync(Factory, personne);

        foreach (var client in new[] { Admin(), Chef() })
        {
            using (client)
            {
                var detail = await LireAsync(await client.GetAsync($"{Route}/{personne.Id}"));
                Assert.Equal(55m, detail.GetProperty("tauxHoraire").GetDecimal());
                var liste = await LireAsync(await client.GetAsync(Route));
                var dansListe = Assert.Single(liste.EnumerateArray(), e => IdDe(e) == personne.Id);
                Assert.Equal(55m, dansListe.GetProperty("tauxHoraire").GetDecimal());
            }
        }
    }

    [Fact]
    public async Task B1_C5_Le_masquage_ne_modifie_pas_la_valeur_stockee()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var personne = Graine.NouvellePersonne(profil.Id);
        personne.TauxHoraire = 48m;
        await Aide.SauverAsync(Factory, personne);
        using var membre = Membre();
        await membre.GetAsync($"{Route}/{personne.Id}");
        await membre.GetAsync(Route);

        var stocke = await Aide.LireAsync<Personne>(Factory, personne.Id);

        Assert.Equal(48m, stocke.TauxHoraire);
    }

    // ---------- Limites ----------

    [Theory]
    [InlineData(0.5)]
    [InlineData(24)]
    public async Task B1_C5_Heures_par_jour_aux_bornes_acceptees(double heures)
    {
        var profil = await Graine.ProfilAsync(Factory);
        using var c = Admin();

        Assert.Equal(HttpStatusCode.Created, (await PostAsync(c, Route, CorpsPour(profil.Id, heures: (decimal)heures))).StatusCode);
    }

    [Theory]
    [InlineData(0.4)]
    [InlineData(0)]
    [InlineData(24.1)]
    public async Task B1_C5_Heures_par_jour_hors_bornes_400_avec_le_message_du_contrat(double heures)
    {
        var profil = await Graine.ProfilAsync(Factory);
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(profil.Id, heures: (decimal)heures));

        await AssertErreurChampAsync(reponse, "heuresParJour", MessageHeures);
    }

    [Fact]
    public async Task B1_C5_Taux_horaire_zero_accepte_et_negatif_400()
    {
        var profil = await Graine.ProfilAsync(Factory);
        using var c = Admin();

        Assert.Equal(HttpStatusCode.Created, (await PostAsync(c, Route, CorpsPour(profil.Id, taux: 0m))).StatusCode);
        await AssertErreurChampAsync(await PostAsync(c, Route, CorpsPour(profil.Id, taux: -1m)), "tauxHoraire");
    }

    [Fact]
    public async Task B1_C5_Nom_de_200_caracteres_accepte_et_201_rejete()
    {
        var profil = await Graine.ProfilAsync(Factory);
        using var c = Admin();

        Assert.Equal(HttpStatusCode.Created, (await PostAsync(c, Route, CorpsPour(profil.Id, nom: new string('n', 200)))).StatusCode);
        await AssertErreurChampAsync(await PostAsync(c, Route, CorpsPour(profil.Id, nom: new string('n', 201))), "nom");
    }

    // ---------- Erreurs de validation ----------

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task B1_C5_Nom_obligatoire_400(string nom)
    {
        var profil = await Graine.ProfilAsync(Factory);
        using var c = Admin();

        await AssertErreurChampAsync(await PostAsync(c, Route, CorpsPour(profil.Id, nom: nom)), "nom");
    }

    [Theory]
    [InlineData("pas-un-email")]
    [InlineData("sans-arobase.exemple.test")]
    [InlineData("a@")]
    [InlineData("")]
    public async Task B1_C5_Email_invalide_ou_vide_400(string email)
    {
        var profil = await Graine.ProfilAsync(Factory);
        using var c = Admin();

        await AssertErreurChampAsync(await PostAsync(c, Route, CorpsPour(profil.Id, email: email)), "email");
    }

    [Fact]
    public async Task B1_C5_Profil_inexistant_400_sur_creation_et_modification()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var cree = await CreerAsync(profil.Id);
        var id = IdDe(cree);
        using var c = Admin();

        await AssertErreurChampAsync(await PostAsync(c, Route, CorpsPour(Guid.NewGuid())), "profilId");
        await AssertErreurChampAsync(
            await PutAsync(c, $"{Route}/{id}", CorpsPour(Guid.NewGuid(), Chaine(cree, "nom"), Chaine(cree, "email"), id: id)),
            "profilId");
    }

    [Fact]
    public async Task B1_C5_Competence_inconnue_400_sans_rien_creer()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var email = EmailUnique();
        using var c = Admin();

        await AssertErreurChampAsync(await PostAsync(c, Route, CorpsPour(profil.Id, email: email, competences: [Guid.NewGuid()])), "competenceIds");

        Assert.Equal(0L, await Aide.ScalaireAsync(Cs, "SELECT count(*) FROM personnes WHERE lower(email) = @e", ("e", email)));
    }

    [Fact]
    public async Task B1_C5_Plusieurs_erreurs_sont_toutes_listees_dans_errors()
    {
        var profil = await Graine.ProfilAsync(Factory);
        using var c = Admin();

        var reponse = await PostAsync(c, Route, CorpsPour(profil.Id, nom: "", email: "invalide", heures: 30m));

        var p = await AssertProblemeAsync(reponse, HttpStatusCode.BadRequest);
        var errors = p.GetProperty("errors");
        Assert.True(errors.TryGetProperty("nom", out _));
        Assert.True(errors.TryGetProperty("email", out _));
        Assert.True(errors.TryGetProperty("heuresParJour", out _));
    }

    // ---------- Unicité de l'e-mail ----------

    [Fact]
    public async Task B1_C5_Email_en_double_409_casse_ignoree()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var email = $"Dup.{Guid.NewGuid():N}@Exemple.Test";
        await CreerAsync(profil.Id, email);
        using var c = Admin();

        await AssertConflitAsync(await PostAsync(c, Route, CorpsPour(profil.Id, email: email)), MessageEmail);
        await AssertConflitAsync(await PostAsync(c, Route, CorpsPour(profil.Id, email: email.ToUpperInvariant())), MessageEmail);
        await AssertConflitAsync(await PostAsync(c, Route, CorpsPour(profil.Id, email: email.ToLowerInvariant())), MessageEmail);
    }

    [Fact]
    public async Task B1_C5_Modifier_vers_l_email_d_une_autre_personne_409()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var autre = await CreerAsync(profil.Id);
        var cree = await CreerAsync(profil.Id);
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(profil.Id, Chaine(cree, "nom"), Chaine(autre, "email").ToUpperInvariant(), id: id));

        await AssertConflitAsync(reponse, MessageEmail);
    }

    [Fact]
    public async Task B1_C5_Modifier_en_gardant_son_propre_email_n_est_pas_un_doublon()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var cree = await CreerAsync(profil.Id);
        var id = IdDe(cree);
        using var c = Admin();

        var reponse = await PutAsync(c, $"{Route}/{id}", CorpsPour(profil.Id, "Autre nom", Chaine(cree, "email").ToUpperInvariant(), id: id));

        Assert.Equal(HttpStatusCode.OK, reponse.StatusCode);
    }

    // ---------- Conventions ----------

    [Fact]
    public async Task B1_C8_Id_inconnu_404_en_ProblemDetails_sur_GET_PUT_DELETE()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var inconnu = Guid.NewGuid();
        using var c = Admin();

        await AssertNonTrouveAsync(await c.GetAsync($"{Route}/{inconnu}"));
        await AssertNonTrouveAsync(await PutAsync(c, $"{Route}/{inconnu}", CorpsPour(profil.Id, id: inconnu)));
        await AssertNonTrouveAsync(await c.DeleteAsync($"{Route}/{inconnu}"));
    }

    [Fact]
    public async Task B1_C8_Modifier_avec_id_du_corps_different_de_l_url_400()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var cree = await CreerAsync(profil.Id);

        using var c = Admin();
        var reponse = await PutAsync(c, $"{Route}/{IdDe(cree)}", CorpsPour(profil.Id, id: Guid.NewGuid()));

        await AssertProblemeAsync(reponse, HttpStatusCode.BadRequest);
    }

    // ---------- Droits ----------

    [Fact]
    public async Task B1_C5_Lecture_autorisee_pour_admin_chef_et_membre()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var id = IdDe(await CreerAsync(profil.Id));

        foreach (var client in new[] { Admin(), Chef(), Membre() })
        {
            using (client)
            {
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(Route)).StatusCode);
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"{Route}?archives=true")).StatusCode);
                Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"{Route}/{id}")).StatusCode);
            }
        }
    }

    [Fact]
    public async Task B1_C5_Ecriture_refusee_403_au_chef_de_projet_et_au_membre()
    {
        var profil = await Graine.ProfilAsync(Factory);
        var cree = await CreerAsync(profil.Id);
        var id = IdDe(cree);

        foreach (var client in new[] { Chef(), Membre() })
        {
            using (client)
            {
                await AssertInterditAsync(await PostAsync(client, Route, CorpsPour(profil.Id)));
                await AssertInterditAsync(await PutAsync(client, $"{Route}/{id}", CorpsPour(profil.Id, "Piraté", Chaine(cree, "email"), id: id)));
                await AssertInterditAsync(await client.DeleteAsync($"{Route}/{id}"));
            }
        }

        using var admin = Admin();
        Assert.Equal(Chaine(cree, "nom"), Chaine(await LireAsync(await admin.GetAsync($"{Route}/{id}")), "nom"));
    }

    [Fact]
    public async Task B1_C8_Sans_connexion_401_sur_toutes_les_routes()
    {
        var id = Guid.NewGuid();
        var profilId = Guid.NewGuid();
        using var c = Anonyme();

        AssertNonConnecte(await c.GetAsync(Route));
        AssertNonConnecte(await c.GetAsync($"{Route}?archives=true"));
        AssertNonConnecte(await c.GetAsync($"{Route}/{id}"));
        AssertNonConnecte(await PostAsync(c, Route, CorpsPour(profilId)));
        AssertNonConnecte(await PutAsync(c, $"{Route}/{id}", CorpsPour(profilId, id: id)));
        AssertNonConnecte(await c.DeleteAsync($"{Route}/{id}"));
    }
}
