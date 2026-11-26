using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();

// Base de données : SQLite (migration PostgreSQL prévue -> UseNpgsql).
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("Default")));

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

// Création du schéma au démarrage tant qu'il n'y a pas de migrations.
using (var scope = app.Services.CreateScope())
{
    scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.EnsureCreated();
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors(FrontendCors);
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));
app.MapControllers();

app.Run();

public partial class Program;
