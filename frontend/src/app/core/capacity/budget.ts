/* eslint-disable @typescript-eslint/no-unused-vars -- squelette de contrat, à retirer à l'implémentation (vague 1) */
import { Id } from '../domain/commun.model';
import { Personne } from '../domain/personne.model';
import { Projet } from '../domain/projet.model';
import { ContexteCapacite } from './capacite';

/** Contrat F05-C4 / F21 (docs/CONTRATS.md §6). Squelette : implémenté en vague 1. */
export function heuresPlanifieesProjet(_projetId: Id, _personnes: Personne[], _ctx: ContexteCapacite): number {
  throw new Error('non implémenté');
}
export function montantPlanifieProjet(_projetId: Id, _personnes: Personne[], _ctx: ContexteCapacite): number {
  throw new Error('non implémenté');
}
export function pourcentageBudgetPlanifie(_projet: Projet, _personnes: Personne[], _ctx: ContexteCapacite): number | null {
  throw new Error('non implémenté');
}
