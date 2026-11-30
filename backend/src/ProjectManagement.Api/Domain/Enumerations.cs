namespace ProjectManagement.Api.Domain;

// Chaque valeur est stockée en texte snake_case (ex. AVenir -> "a_venir"), identique au front.
public enum StatutProjet { Provisoire, Confirme, Termine, Archive }

public enum TypeBudget { Aucun, Heures, Montant }

public enum StatutJalon { AVenir, Atteint, Manque }

public enum StatutTache { AFaire, EnCours, Terminee }

public enum StatutAffectation { Confirmee, Provisoire }

public enum TypeConge { CongesPayes, Maladie, Autre }

public enum StatutConge { EnAttente, Approuve, Refuse }

public enum TypePersonne { Salarie, Freelance }
