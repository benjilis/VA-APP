namespace ProjectManagement.Api.IntegrationTests;

/// <summary>
/// Clients HTTP authentifiés par l'identité de test (environnement Testing uniquement, voir TestAuthHandler côté API).
/// Rôles : "admin", "chef_de_projet", "membre".
/// </summary>
public static class ClientsTest
{
    public static HttpClient ClientAvec(this ApiFactory factory, string role, Guid? personneId = null, Guid? compteId = null, bool doitChangerMotDePasse = false)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Test-Role", role);
        if (personneId is not null) client.DefaultRequestHeaders.Add("X-Test-Personne", personneId.Value.ToString());
        if (compteId is not null) client.DefaultRequestHeaders.Add("X-Test-Compte", compteId.Value.ToString());
        if (doitChangerMotDePasse) client.DefaultRequestHeaders.Add("X-Test-Doit-Changer", "true");
        return client;
    }

    public static HttpClient ClientAdmin(this ApiFactory factory) => factory.ClientAvec("admin");

    public static HttpClient ClientChef(this ApiFactory factory, Guid personneId) => factory.ClientAvec("chef_de_projet", personneId);

    public static HttpClient ClientMembre(this ApiFactory factory, Guid personneId) => factory.ClientAvec("membre", personneId);
}
