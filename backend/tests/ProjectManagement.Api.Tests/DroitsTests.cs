using ProjectManagement.Api.Auth;

namespace ProjectManagement.Api.Tests;

/// <summary>Matrice des droits côté serveur (miroir de frontend/src/app/core/auth/droits.ts, F24).</summary>
public sealed class DroitsTests
{
    private static readonly Guid Camille = Guid.NewGuid();
    private static readonly UtilisateurCourant Admin = new(Guid.NewGuid(), Role.Admin, null);
    private static readonly UtilisateurCourant Chef = new(Guid.NewGuid(), Role.ChefDeProjet, Camille);
    private static readonly UtilisateurCourant Membre = new(Guid.NewGuid(), Role.Membre, Guid.NewGuid());

    [Fact]
    public void B1_Admin_peut_tout()
    {
        foreach (var action in Enum.GetValues<ActionDroit>())
            Assert.True(Droits.Peut(Admin, action, Guid.NewGuid()));
    }

    [Fact]
    public void B1_Chef_ne_modifie_que_ses_projets()
    {
        Assert.True(Droits.Peut(Chef, ActionDroit.ModifierProjet, Camille));
        Assert.False(Droits.Peut(Chef, ActionDroit.ModifierProjet, Guid.NewGuid()));
        Assert.False(Droits.Peut(Chef, ActionDroit.ModifierProjet, null));
        Assert.False(Droits.Peut(Chef with { PersonneId = null }, ActionDroit.ModifierProjet, null));
    }

    [Fact]
    public void B1_Chef_droits_globaux()
    {
        Assert.True(Droits.Peut(Chef, ActionDroit.VoirMontants));
        Assert.True(Droits.Peut(Chef, ActionDroit.CreerProjet));
        Assert.True(Droits.Peut(Chef, ActionDroit.ApprouverConges));
        Assert.True(Droits.Peut(Chef, ActionDroit.GererModeles));
        Assert.True(Droits.Peut(Chef, ActionDroit.CreerAffectation));
        Assert.True(Droits.Peut(Chef, ActionDroit.VoirDonneesEquipe));
        Assert.False(Droits.Peut(Chef, ActionDroit.GererReferentiels));
        Assert.False(Droits.Peut(Chef, ActionDroit.AccederParametres));
        Assert.False(Droits.Peut(Chef, ActionDroit.SaisirPourAutrui));
        Assert.False(Droits.Peut(Chef, ActionDroit.GererComptes));
    }

    [Fact]
    public void B1_Membre_ne_peut_rien_sauf_saisir_pour_lui()
    {
        foreach (var action in Enum.GetValues<ActionDroit>())
            Assert.False(Droits.Peut(Membre, action, Membre.PersonneId));
        Assert.True(Droits.PeutSaisirPour(Membre, Membre.PersonneId!.Value));
        Assert.False(Droits.PeutSaisirPour(Membre, Guid.NewGuid()));
        Assert.True(Droits.PeutSaisirPour(Admin, Guid.NewGuid()));
    }

    [Fact]
    public void B1_Utilisateur_absent_ne_peut_rien()
    {
        Assert.False(Droits.Peut(null, ActionDroit.VoirMontants));
        Assert.False(Droits.PeutSaisirPour(null, Guid.NewGuid()));
    }

    [Theory]
    [InlineData("admin", Role.Admin)]
    [InlineData("chef_de_projet", Role.ChefDeProjet)]
    [InlineData("membre", Role.Membre)]
    [InlineData("inconnu", Role.Membre)]
    [InlineData(null, Role.Membre)]
    public void B1_Role_depuis_texte(string? texte, Role attendu) => Assert.Equal(attendu, Roles.DepuisTexte(texte));
}
