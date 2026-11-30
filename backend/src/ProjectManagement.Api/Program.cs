using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Migrations;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();

// Base de données : PostgreSQL (chaîne ConnectionStrings:Default), noms en snake_case.
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Default"))
        .UseSnakeCaseNamingConvention()
        .ReplaceService<IHistoryRepository, HistoriqueMigrationsRepository>());

// Authentification Entra ID simulée (remplacée plus tard par Microsoft.Identity.Web).
builder.Services.Configure<FakeEntraIdOptions>(builder.Configuration.GetSection(FakeEntraIdOptions.SectionName));
builder.Services
    .AddAuthentication(FakeEntraIdAuthenticationHandler.SchemeName)
    .AddScheme<AuthenticationSchemeOptions, FakeEntraIdAuthenticationHandler>(FakeEntraIdAuthenticationHandler.SchemeName, null);
builder.Services.AddAuthorization();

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
});

if (app.Environment.IsEnvironment("Testing"))
{
    // Sert uniquement aux tests du gestionnaire d'erreurs.
    app.MapGet("/api/test/erreur", () => { throw new InvalidOperationException("Erreur de test"); });
}

app.MapControllers();

app.Run();

public partial class Program;
