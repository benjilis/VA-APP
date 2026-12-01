using ProjectManagement.Api.Features.Planning;
using ProjectManagement.Api.Features.Projets;

namespace ProjectManagement.Api.Features.Jalons;

public static class JalonsRegles
{
    public static Dictionary<string, string> Valider(JalonDto j)
    {
        var erreurs = new Dictionary<string, string>();
        ProjetsRegles.ValiderNom(j.Nom, erreurs);
        if (j.Date is null) erreurs["date"] = "La date est obligatoire.";
        else if (!PlanningRegles.DateDansBornes(j.Date.Value)) erreurs["date"] = PlanningRegles.MessageDateHorsBornes;
        if (!PlanningRegles.EnumDefinie(j.Statut)) erreurs["statut"] = PlanningRegles.MessageValeurInconnue;
        return erreurs;
    }
}
