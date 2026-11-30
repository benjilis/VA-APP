using ProjectManagement.Api.Domain;

namespace ProjectManagement.Api.Features.Conges;

public static class CongesRegles
{
    public const string MessageChevauchement = "Un congé existe déjà sur cette période.";
    public const string MessageSansJourOuvre = "Cette période ne contient aucun jour ouvré.";
    public const string MessageHeuresPositives = "Saisissez un nombre d'heures supérieur à 0.";
    public const string MessageHeuresSuperieures = "Les heures par jour ne peuvent pas dépasser celles de la personne.";

    public const string MessageStatutInconnu = "Statut inconnu : en_attente, approuve ou refuse.";

    /// <summary>Statut depuis son texte du front (<c>en_attente</c>, <c>approuve</c>, <c>refuse</c>) ; null si absent ou inconnu.</summary>
    public static StatutConge? StatutDepuisTexte(string? texte) => texte switch
    {
        "en_attente" => StatutConge.EnAttente,
        "approuve" => StatutConge.Approuve,
        "refuse" => StatutConge.Refuse,
        _ => null,
    };

    /// <summary>Message d'erreur sur les heures par jour d'un congé (null = journée entière ou valeur acceptée).</summary>
    public static string? ErreurHeures(decimal? heuresParJour, decimal heuresPersonne)
    {
        if (heuresParJour is null) return null;
        if (heuresParJour <= 0) return MessageHeuresPositives;
        return heuresParJour > heuresPersonne ? MessageHeuresSuperieures : null;
    }
}
