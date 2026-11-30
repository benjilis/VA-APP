using System.Net;
using System.Net.Http.Json;
using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Features.Auth;
using ProjectManagement.Api.IntegrationTests.Auth;

namespace ProjectManagement.Api.IntegrationTests.Securite;

/// <summary>B3-C5 / E2 (limites de taille, limiteur borné) et E3 (limitation par IP, verrou atomique, en-têtes transférés).</summary>
public sealed class LimitesConnexionTests(PostgresFixture postgres) : IClassFixture<PostgresFixture>
{
    private const string MessageEchec = "Identifiant ou mot de passe incorrect.";
    private const string MessageTrop = "Trop de tentatives. Réessayez dans quelques minutes.";

    // ---------- E2 : tailles ----------

    [Fact]
    public async Task B3_C5_E2_identifiant_de_plus_de_100_caracteres_401_generique_sans_compter_d_echec()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();
        var trop = new string('a', 101);

        for (var i = 0; i < 8; i++)
        {
            var reponse = await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = trop, motDePasse = "x" });
            Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
            Assert.Contains(MessageEchec, await reponse.LireTexteAsync());
        }

        // Aucun échec n'a été compté : ce même identifiant tronqué n'est pas verrouillé.
        var bon = await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = HoteAuth.IdentifiantAdmin, motDePasse = HoteAuth.MotDePasseAdmin });
        Assert.Equal(HttpStatusCode.OK, bon.StatusCode);
    }

    [Fact]
    public async Task B3_C5_E2_mot_de_passe_de_plus_de_256_caracteres_401_generique_et_aucun_echec_compte()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        for (var i = 0; i < 8; i++)
        {
            var reponse = await client.PostAsJsonAsync("/api/auth/connexion",
                new { identifiant = HoteAuth.IdentifiantAdmin, motDePasse = new string('b', 257) });
            Assert.Equal(HttpStatusCode.Unauthorized, reponse.StatusCode);
            Assert.Contains(MessageEchec, await reponse.LireTexteAsync());
        }

        var bon = await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = HoteAuth.IdentifiantAdmin, motDePasse = HoteAuth.MotDePasseAdmin });
        Assert.Equal(HttpStatusCode.OK, bon.StatusCode);
    }

    [Fact]
    public async Task B3_C5_E2_limites_de_corps_kestrel_1_Mo_et_connexion_4096_octets()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);

        var kestrel = hote.Factory.Services.GetRequiredService<IOptions<KestrelServerOptions>>().Value;
        Assert.Equal(1_000_000, kestrel.Limits.MaxRequestBodySize);

        var methode = typeof(AuthController).GetMethod(nameof(AuthController.Connexion))!;
        var attribut = methode.GetCustomAttribute<RequestSizeLimitAttribute>();
        Assert.NotNull(attribut);
        Assert.Equal(4096L, (long)typeof(RequestSizeLimitAttribute).GetField("_bytes", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(attribut)!);
    }

    // ---------- E2 : limiteur borné et atomique (unitaires) ----------

    [Fact]
    public void B3_C5_E2_limiteur_reserve_la_tentative_de_facon_atomique_5_au_plus_passent()
    {
        var limiteur = new LimiteurConnexion(new HorlogeTest());
        var passes = 0;

        Parallel.For(0, 200, _ =>
        {
            if (limiteur.TenterReserver("cible")) Interlocked.Increment(ref passes);
        });

        Assert.Equal(LimiteurConnexion.EchecsMax, passes);
        Assert.False(limiteur.TenterReserver("CIBLE"));
    }

    [Fact]
    public void B3_C5_E2_limiteur_reinitialiser_apres_succes_libere_l_identifiant()
    {
        var limiteur = new LimiteurConnexion(new HorlogeTest());
        for (var i = 0; i < 4; i++) Assert.True(limiteur.TenterReserver("alice"));

        limiteur.Reinitialiser("alice");

        for (var i = 0; i < 5; i++) Assert.True(limiteur.TenterReserver("alice"));
        Assert.False(limiteur.TenterReserver("alice"));
    }

    [Fact]
    public void B3_C5_E2_limiteur_purge_les_entrees_expirees_de_toutes_les_cles()
    {
        var horloge = new HorlogeTest();
        var limiteur = new LimiteurConnexion(horloge);
        for (var i = 0; i < 500; i++) limiteur.TenterReserver($"cle-{i}");
        Assert.Equal(500, limiteur.NombreDeCles);

        horloge.Avancer(LimiteurConnexion.Fenetre + TimeSpan.FromMinutes(1));
        limiteur.TenterReserver("nouvelle");

        Assert.Equal(1, limiteur.NombreDeCles);
        Assert.False(limiteur.EstBloque("cle-0"));
    }

    [Fact]
    public void B3_C5_E2_limiteur_ne_depasse_jamais_son_plafond_de_cles()
    {
        var limiteur = new LimiteurConnexion(new HorlogeTest(), plafondDeCles: 100);

        for (var i = 0; i < 1000; i++) limiteur.TenterReserver($"cle-{i}");

        Assert.True(limiteur.NombreDeCles <= 100);
        // L'identifiant le plus récent reste suivi.
        for (var i = 0; i < LimiteurConnexion.EchecsMax - 1; i++) limiteur.TenterReserver("cle-999");
        Assert.True(limiteur.EstBloque("cle-999"));
    }

    // ---------- E3 : verrou par identifiant (atomique) ----------

    [Fact]
    public async Task B3_C5_E3_verrou_par_identifiant_requetes_simultanees_au_plus_5_tentatives_verifiees()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString);
        using var client = hote.ClientCookie();

        var reponses = await Task.WhenAll(Enumerable.Range(0, 30).Select(_ =>
            client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = HoteAuth.IdentifiantAdmin, motDePasse = "mauvais-mot-de-passe" })));

        Assert.Equal(5, reponses.Count(r => r.StatusCode == HttpStatusCode.Unauthorized));
        Assert.Equal(25, reponses.Count(r => r.StatusCode == HttpStatusCode.TooManyRequests));
    }

    // ---------- E3 : limitation par IP ----------

    [Fact]
    public async Task B3_C5_E3_plus_de_10_connexions_par_minute_depuis_une_meme_ip_429_problem_json()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString, reglages: new() { ["Securite:ConnexionsParMinuteParIp"] = "10" });
        using var client = hote.ClientCookie();

        for (var i = 0; i < 10; i++)
        {
            var ok = await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = $"inconnu-{i}", motDePasse = "x" });
            Assert.Equal(HttpStatusCode.Unauthorized, ok.StatusCode);
        }

        var refuse = await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = "inconnu-final", motDePasse = "x" });
        Assert.Equal(HttpStatusCode.TooManyRequests, refuse.StatusCode);
        Assert.Equal("application/problem+json", refuse.Content.Headers.ContentType?.MediaType);
        Assert.Contains(MessageTrop, await refuse.LireTexteAsync());
    }

    [Fact]
    public async Task B3_C5_E3_la_limite_par_ip_est_reglable_et_ne_concerne_que_la_connexion()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString, reglages: new() { ["Securite:ConnexionsParMinuteParIp"] = "3" });
        using var client = hote.ClientCookie();

        for (var i = 0; i < 3; i++) await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = $"a-{i}", motDePasse = "x" });

        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.PostAsJsonAsync("/api/auth/connexion", new { identifiant = "a", motDePasse = "x" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/health")).StatusCode);
    }

    [Fact]
    public async Task B3_C5_E3_les_ip_transferees_par_un_proxy_prive_ont_chacune_leur_compteur()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString, reglages: new() { ["Securite:ConnexionsParMinuteParIp"] = "2" });
        using var client = hote.ClientCookie();

        async Task<HttpStatusCode> Tenter(string ip, int n)
        {
            var requete = new HttpRequestMessage(HttpMethod.Post, "/api/auth/connexion") { Content = JsonContent.Create(new { identifiant = $"x-{ip}-{n}", motDePasse = "x" }) };
            requete.Headers.Add("X-Forwarded-For", ip);
            return (await client.SendAsync(requete)).StatusCode;
        }

        Assert.Equal(HttpStatusCode.Unauthorized, await Tenter("203.0.113.5", 1));
        Assert.Equal(HttpStatusCode.Unauthorized, await Tenter("203.0.113.5", 2));
        Assert.Equal(HttpStatusCode.TooManyRequests, await Tenter("203.0.113.5", 3));
        Assert.Equal(HttpStatusCode.Unauthorized, await Tenter("203.0.113.6", 1));
    }

    [Fact]
    public async Task B3_C5_E3_en_tete_transfere_ignore_quand_le_pair_n_est_pas_un_reseau_prive()
    {
        await using var hote = await HoteSecurite.DemarrerAsync(postgres.ConnectionString, ipDistante: "198.51.100.7",
            reglages: new() { ["Securite:ConnexionsParMinuteParIp"] = "2" });
        using var client = hote.ClientCookie();

        async Task<HttpStatusCode> Tenter(string ipUsurpee, int n)
        {
            var requete = new HttpRequestMessage(HttpMethod.Post, "/api/auth/connexion") { Content = JsonContent.Create(new { identifiant = $"y-{n}", motDePasse = "x" }) };
            requete.Headers.Add("X-Forwarded-For", ipUsurpee);
            return (await client.SendAsync(requete)).StatusCode;
        }

        Assert.Equal(HttpStatusCode.Unauthorized, await Tenter("1.1.1.1", 1));
        Assert.Equal(HttpStatusCode.Unauthorized, await Tenter("2.2.2.2", 2));
        Assert.Equal(HttpStatusCode.TooManyRequests, await Tenter("3.3.3.3", 3));
    }
}
