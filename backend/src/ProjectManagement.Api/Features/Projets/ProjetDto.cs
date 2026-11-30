using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Projets;

/// <summary>Projet tel que transporté par l'API (forme du modèle front). <c>Budget</c> est null quand il est masqué.</summary>
public sealed class ProjetDto
{
    public Guid Id { get; set; }
    public string Nom { get; set; } = "";
    public string Client { get; set; } = "";
    public string Couleur { get; set; } = "";
    public Guid? ChefDeProjetId { get; set; }
    public StatutProjet Statut { get; set; }
    public DateOnly DateDebut { get; set; }
    public DateOnly DateFin { get; set; }
    public TypeBudget TypeBudget { get; set; }
    public decimal? Budget { get; set; }
    public bool Facturable { get; set; }
    public string Description { get; set; } = "";

    public static ProjetDto Depuis(Projet p, bool montantsVisibles) => new()
    {
        Id = p.Id,
        Nom = p.Nom,
        Client = p.Client,
        Couleur = p.Couleur,
        ChefDeProjetId = p.ChefDeProjetId,
        Statut = p.Statut,
        DateDebut = p.DateDebut,
        DateFin = p.DateFin,
        TypeBudget = p.TypeBudget,
        Budget = p.TypeBudget == TypeBudget.Montant && !montantsVisibles ? null : p.Budget,
        Facturable = p.Facturable,
        Description = p.Description,
    };

    public void Appliquer(Projet p)
    {
        p.Nom = Nom.Trim();
        p.Client = Client;
        p.Couleur = Couleur;
        p.ChefDeProjetId = ChefDeProjetId;
        p.Statut = Statut;
        p.DateDebut = DateDebut;
        p.DateFin = DateFin;
        p.TypeBudget = TypeBudget;
        p.Budget = ProjetsRegles.BudgetEffectif(TypeBudget, Budget ?? 0m);
        p.Facturable = Facturable;
        p.Description = Description;
    }
}
