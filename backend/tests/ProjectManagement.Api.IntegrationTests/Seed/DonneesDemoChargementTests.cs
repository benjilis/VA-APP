using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Data.Seed;

namespace ProjectManagement.Api.IntegrationTests.Seed;

/// <summary>B3-C1 : conditions de chargement (base vide, base non vide, réglage, environnement, idempotence) et dates fixes.</summary>
public sealed class DonneesDemoChargementTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task B3_C1_second_demarrage_sur_la_meme_base_ne_cree_aucun_doublon()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        Dictionary<string, int> premier;
        await using (var hote = await AideSeed.DemarrerAsync(cs, "Testing", "true"))
        {
            premier = await AideSeed.ComptesAsync(hote);
        }

        await using var second = await AideSeed.DemarrerAsync(cs, "Testing", "true");
        Assert.Equal(AttendusDemo.Personnes, premier["personnes"]);
        Assert.Equal(premier, await AideSeed.ComptesAsync(second));
    }

    [Fact]
    public async Task B3_C1_base_non_vide_rien_n_est_charge()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using (var preparation = await AideSeed.DemarrerAsync(cs, "Testing", "false"))
        {
            await preparation.CreerPersonneAsync(); // une personne (et son profil) déjà présentes
        }

        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "true");
        var c = await AideSeed.ComptesAsync(hote);
        Assert.Equal(1, c["personnes"]);
        Assert.Equal(1, c["profils"]);
        Assert.Equal(0, c["projets"]);
        Assert.Equal(0, c["affectations"]);
        Assert.Equal(0, c["competences"]);
        Assert.Equal(0, c["parametres"]);
    }

    [Fact]
    public async Task B3_C1_reglage_DonneesDemo_false_en_Development_ne_charge_rien()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Development", "false");
        await AideSeed.AssertToutVideAsync(hote);
    }

    [Fact]
    public async Task B3_C1_environnement_Testing_sans_reglage_ne_charge_rien()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", donneesDemo: null);
        await AideSeed.AssertToutVideAsync(hote);
    }

    [Fact]
    public async Task B3_C1_environnement_Development_sans_reglage_charge_le_jeu_par_defaut()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Development", donneesDemo: null);
        var c = await AideSeed.ComptesAsync(hote);
        Assert.Equal(AttendusDemo.Personnes, c["personnes"]);
        Assert.Equal(AttendusDemo.Projets, c["projets"]);
    }

    [Fact]
    public async Task B3_C1_ChargerSiVideAsync_charge_une_fois_avec_des_dates_relatives_a_la_date_fournie()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "false"); // base migrée et vide
        var aujourdhui = new DateOnly(2026, 11, 26); // jeudi ; lundi de la semaine courante = 2026-11-23

        var charge1 = await AideSeed.AvecDbAsync(hote, async db => await DonneesDemo.ChargerSiVideAsync(db, aujourdhui));
        var charge2 = await AideSeed.AvecDbAsync(hote, async db => await DonneesDemo.ChargerSiVideAsync(db, aujourdhui));

        Assert.True(charge1);
        Assert.False(charge2);
        var c = await AideSeed.ComptesAsync(hote);
        Assert.Equal(AttendusDemo.Personnes, c["personnes"]);
        Assert.Equal(AttendusDemo.Affectations, c["affectations"]);
        Assert.Equal(AttendusDemo.SaisiesTemps, c["saisiesTemps"]);

        await AideSeed.AvecDbAsync(hote, async db =>
        {
            var p1 = await db.Projets.SingleAsync(p => p.Nom == "Refonte du site e-commerce Delorme");
            Assert.Equal(new DateOnly(2026, 9, 28), p1.DateDebut); // lundi - 8 semaines
            Assert.Equal(new DateOnly(2027, 1, 29), p1.DateFin);   // vendredi de la semaine +9
            var p6 = await db.Projets.SingleAsync(p => p.Nom == "Plateforme interne de veille technologique");
            Assert.Equal(new DateOnly(2026, 12, 7), p6.DateDebut); // lundi + 2 semaines
            var jalon = await db.Jalons.SingleAsync(j => j.Nom == "Cadrage validé" && j.ProjetId == p1.Id);
            Assert.Equal(new DateOnly(2026, 10, 16), jalon.Date); // vendredi de la semaine -6
            var rapport = await db.RapportsHebdo.OrderBy(r => r.Semaine).FirstAsync();
            Assert.Equal(new DateOnly(2026, 11, 16), rapport.Semaine); // lundi - 1 semaine
            var paques = await db.JoursFeries.FirstAsync(j => j.Libelle == "Lundi de Pâques" && j.Date == new DateOnly(2026, 4, 6)); // présent en France et en Belgique
            Assert.NotEqual(Guid.Empty, paques.LieuId);
            Assert.True(await db.JoursFeries.AnyAsync(j => j.Libelle == "Ascension" && j.Date == new DateOnly(2027, 5, 6)));
            Assert.True(await db.JoursFeries.AnyAsync(j => j.Libelle == "Fête nationale belge" && j.Date == new DateOnly(2027, 7, 21)));
            return 0;
        });
    }

    [Fact]
    public async Task B3_C1_ChargerSiVideAsync_en_annee_bissextile_charge_le_meme_volume()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "false");

        await AideSeed.AvecDbAsync(hote, async db => await DonneesDemo.ChargerSiVideAsync(db, new DateOnly(2028, 2, 29)));

        var c = await AideSeed.ComptesAsync(hote);
        Assert.Equal(AttendusDemo.JoursFeries, c["joursFeries"]);
        Assert.Equal(AttendusDemo.Phases, c["phases"]);
        Assert.Equal(AttendusDemo.SaisiesTemps, c["saisiesTemps"]);
    }

    [Fact]
    public async Task B3_C1_ChargerSiVideAsync_sur_base_non_vide_renvoie_false_et_ne_change_rien()
    {
        var cs = await AideSeed.NouvelleBaseAsync(postgres.ConnectionString);
        await using var hote = await AideSeed.DemarrerAsync(cs, "Testing", "false");
        await hote.CreerPersonneAsync();

        var charge = await AideSeed.AvecDbAsync(hote, async db => await DonneesDemo.ChargerSiVideAsync(db, new DateOnly(2026, 11, 26)));

        Assert.False(charge);
        var c = await AideSeed.ComptesAsync(hote);
        Assert.Equal(1, c["personnes"]);
        Assert.Equal(0, c["projets"]);
    }
}
