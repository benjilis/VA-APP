using ProjectManagement.Api.Features.Planning;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Taches;

public static class TachesRegles
{
    public const string MessageBoucle = "Cette dépendance créerait une boucle.";

    public static Dictionary<string, string> Valider(TacheDto t)
    {
        var erreurs = new Dictionary<string, string>();
        ProjetsRegles.ValiderNom(t.Nom, erreurs);
        ProjetsRegles.ValiderDates(t.DateDebut, t.DateFin, erreurs);
        if (t.HeuresEstimees < 0) erreurs["heuresEstimees"] = "Les heures estimées ne peuvent pas être négatives.";
        else if (t.HeuresEstimees > PlanningRegles.MontantMax) erreurs["heuresEstimees"] = PlanningRegles.MessageMontantMax;
        if (!PlanningRegles.EnumDefinie(t.Statut)) erreurs["statut"] = PlanningRegles.MessageValeurInconnue;
        return erreurs;
    }

    /// <summary>
    /// Vrai si donner à <paramref name="tacheId"/> les prédécesseurs <paramref name="predecesseurs"/> crée une boucle :
    /// une tâche est son propre prédécesseur, ou elle est atteignable en remontant les prédécesseurs de l'un d'eux.
    /// <paramref name="graphe"/> associe chaque tâche à ses prédécesseurs actuels (l'entrée de <paramref name="tacheId"/> est ignorée).
    /// </summary>
    public static bool CreeBoucle(Guid tacheId, IEnumerable<Guid> predecesseurs, IReadOnlyDictionary<Guid, IReadOnlyCollection<Guid>> graphe)
    {
        var vus = new HashSet<Guid>();
        var pile = new Stack<Guid>(predecesseurs);
        while (pile.Count > 0)
        {
            var courant = pile.Pop();
            if (courant == tacheId) return true;
            if (!vus.Add(courant)) continue;
            if (!graphe.TryGetValue(courant, out var suivants)) continue;
            foreach (var s in suivants) pile.Push(s);
        }

        return false;
    }
}
