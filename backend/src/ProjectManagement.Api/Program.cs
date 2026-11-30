using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Migrations;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;
using ProjectManagement.Api.Data.Seed;

var builder = WebApplication.CreateBuilder(args);

// JSON en camelCase (par défaut) ; énumérations en texte avec les valeurs du front (AVenir -> "a_venir").
builder.Services.AddControllers().AddJsonOptions(o =>
    o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseLower)));
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();

// Base de données : PostgreSQL (chaîne ConnectionStrings:Default), noms en snake_case.
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Default"))
        .UseSnakeCaseNamingConvention()
        .ReplaceService<IHistoryRepository, HistoriqueMigrationsRepository>());

// Authentification locale par cookie + identité de test en environnement Testing (socle B1).
builder.Services.AjouterAuthentificationPlanif(builder.Configuration, builder.Environment);

const string FrontendCors = "Frontend";
builder.Services.AddCors(o => o.AddPolicy(FrontendCors, p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? ["http://localhost:4200"])
    .AllowAnyHeader()
    .AllowAnyMethod()));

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

// Les exceptions non gérées et les réponses vides (404...) sortent en ProblemDetails, sans pile d'appels.
app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors(FrontendCors);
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
