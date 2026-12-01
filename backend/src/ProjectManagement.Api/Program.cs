using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Migrations;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Data.Seed;
using ProjectManagement.Api.Features.Auth;

var builder = WebApplication.CreateBuilder(args);

// JSON en camelCase (par défaut) ; énumérations en texte avec les valeurs du front (AVenir -> "a_venir"), jamais en entier.
builder.Services.AddControllers().AddJsonOptions(o =>
    o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseLower, allowIntegerValues: false)));
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();

// Base de données : PostgreSQL (chaîne ConnectionStrings:Default), noms en snake_case.
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Default"))
        .UseSnakeCaseNamingConvention()
        .ReplaceService<IHistoryRepository, HistoriqueMigrationsRepository>());

// Authentification locale par cookie + identité de test en environnement Testing (socle B1).
builder.Services.AjouterAuthentificationPlanif(builder.Configuration, builder.Environment);

// CORS : uniquement en développement (le front est alors servi par `ng serve` sur une autre origine) ;
// en production, Nginx sert le front et relaie /api/ sur la même origine.
const string FrontendCors = "Frontend";
if (builder.Environment.IsDevelopment())
{
    builder.Services.AddCors(o => o.AddPolicy(FrontendCors, p => p
        .WithOrigins(builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? ["http://localhost:4200"])
        .AllowAnyHeader()
        .AllowAnyMethod()));
}

// Taille maximale d'un corps de requête : 1 Mo (la connexion est plus stricte : 4 Ko).
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 1_000_000);

// Derrière Nginx (réseau privé Docker) : adresse du client et schéma d'origine viennent de X-Forwarded-For / -Proto.
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("10.0.0.0"), 8));
    o.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("172.16.0.0"), 12));
    o.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("192.168.0.0"), 16));
});

// Limitation de la connexion par adresse IP : fenêtre fixe, 10 requêtes par minute par défaut (Securite:ConnexionsParMinuteParIp).
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddPolicy(AuthController.PolitiqueLimiteConnexion, contexte =>
    {
        var limite = contexte.RequestServices.GetRequiredService<IConfiguration>().GetValue("Securite:ConnexionsParMinuteParIp", 10);
        return RateLimitPartition.GetFixedWindowLimiter(JournalSecurite.Ip(contexte), _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = limite,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
        });
    });
    o.OnRejected = async (contexte, _) =>
    {
        contexte.HttpContext.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("Securite")
            .LogWarning("Limite de connexions par minute dépassée depuis {Ip}.", JournalSecurite.Ip(contexte.HttpContext));
        await Results.Problem(detail: "Trop de tentatives. Réessayez dans quelques minutes.",
            statusCode: StatusCodes.Status429TooManyRequests, title: "Trop de tentatives").ExecuteAsync(contexte.HttpContext);
    };
});

var app = builder.Build();

if (app.Configuration.GetValue<bool>("Database:MigrerAuDemarrage"))
{
    using var scope = app.Services.CreateScope();
    scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
}

// Compte administrateur par défaut (si aucun compte), même quand la migration au démarrage est désactivée.
using (var scope = app.Services.CreateScope())
{
    await scope.ServiceProvider.GetRequiredService<ComptesParDefaut>().AssurerAsync();
    await ChargementDonneesDemo.ExecuterAsync(scope.ServiceProvider);
}

// En premier : adresse du client et schéma réels derrière le proxy.
app.UseForwardedHeaders();

// Réponses d'API : jamais interprétées autrement (nosniff) ni mises en cache (no-store).
app.Use(async (contexte, suivant) =>
{
    if (contexte.Request.Path.StartsWithSegments("/api"))
    {
        contexte.Response.OnStarting(() =>
        {
            contexte.Response.Headers.XContentTypeOptions = "nosniff";
            contexte.Response.Headers.CacheControl = "no-store";
            return Task.CompletedTask;
        });
    }

    await suivant();
});

// Les exceptions non gérées et les réponses vides (404...) sortent en ProblemDetails, sans pile d'appels.
app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

if (app.Environment.IsDevelopment())
{
    app.UseCors(FrontendCors);
}

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<ChangementObligatoireMiddleware>();

app.MapGet("/api/health", async (AppDbContext db, ILogger<Program> journal, CancellationToken annulation) =>
{
    using var delai = CancellationTokenSource.CreateLinkedTokenSource(annulation);
    delai.CancelAfter(TimeSpan.FromSeconds(5));
    try
    {
        await db.Database.ExecuteSqlRawAsync("SELECT 1", delai.Token);
        return Results.Ok(new { status = "ok", @base = "ok" });
    }
    catch (Exception ex) when (!annulation.IsCancellationRequested)
    {
        journal.LogWarning(ex, "Base de données injoignable");
        return Results.Json(
            new { status = "degrade", @base = "injoignable" },
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }
}).AllowAnonymous();

if (app.Environment.IsEnvironment("Testing"))
{
    // Sert uniquement aux tests du gestionnaire d'erreurs.
    app.MapGet("/api/test/erreur", () => { throw new InvalidOperationException("Erreur de test"); }).AllowAnonymous();
}

// Tous les contrôleurs exigent un utilisateur connecté, sauf [AllowAnonymous] (ex. connexion).
app.MapControllers().RequireAuthorization();

app.Run();

public partial class Program;
