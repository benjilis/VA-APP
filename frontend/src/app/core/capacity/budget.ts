import { Id } from '../domain/commun.model';
import { Personne } from '../domain/personne.model';
import { Projet } from '../domain/projet.model';
import { ContexteCapacite, heuresAffectation } from './capacite';

/** Contrat F05-C4 / F21 (docs/CONTRATS.md §6) : seules les affectations confirmées comptent. */

interface HeuresPersonne {
  heures: number;
  personne: Personne;
}

function heuresParPersonne(projetId: Id, personnes: Personne[], ctx: ContexteCapacite): HeuresPersonne[] {
  const parId = new Map(personnes.map((p) => [p.id, p]));
  return ctx.affectations
    .filter((a) => a.projetId === projetId && a.statut === 'confirmee')
    .flatMap((a) => {
      const personne = parId.get(a.personneId);
      return personne ? [{ personne, heures: heuresAffectation(a, personne, ctx) }] : [];
    });
}

export function heuresPlanifieesProjet(projetId: Id, personnes: Personne[], ctx: ContexteCapacite): number {
  return heuresParPersonne(projetId, personnes, ctx).reduce((total, h) => total + h.heures, 0);
}

export function montantPlanifieProjet(projetId: Id, personnes: Personne[], ctx: ContexteCapacite): number {
  return heuresParPersonne(projetId, personnes, ctx).reduce(
    (total, h) => total + h.heures * (h.personne.tauxHoraire ?? 0),
    0,
  );
}

export function pourcentageBudgetPlanifie(
  projet: Projet,
  personnes: Personne[],
  ctx: ContexteCapacite,
): number | null {
  if (projet.typeBudget === 'aucun' || projet.budget === 0) return null;
  const planifie =
    projet.typeBudget === 'heures'
      ? heuresPlanifieesProjet(projet.id, personnes, ctx)
      : montantPlanifieProjet(projet.id, personnes, ctx);
  return Math.round((planifie / projet.budget) * 100);
}
