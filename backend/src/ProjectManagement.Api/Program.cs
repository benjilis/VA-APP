using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using ProjectManagement.Api.Auth;
using ProjectManagement.Api.Data;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();

// Base de données : PostgreSQL (chaîne ConnectionStrings:Default), noms en snake_case.
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Default"))
        .UseSnakeCaseNamingConvention());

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
