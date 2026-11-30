# Image de l'API Planif (contexte de build : le dossier backend/).
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ProjectManagement.slnx ./
COPY src/ProjectManagement.Api/ProjectManagement.Api.csproj src/ProjectManagement.Api/
RUN dotnet restore src/ProjectManagement.Api/ProjectManagement.Api.csproj
COPY src/ProjectManagement.Api/ src/ProjectManagement.Api/
RUN dotnet publish src/ProjectManagement.Api/ProjectManagement.Api.csproj -c Release --no-restore -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://+:8080
# Dossier des clés de protection des données (cookie de session) : à persister par un volume.
RUN mkdir -p /home/app/.aspnet/DataProtection-Keys && chown -R app:app /home/app/.aspnet
COPY --from=build --chown=app:app /app/publish ./
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "ProjectManagement.Api.dll"]
