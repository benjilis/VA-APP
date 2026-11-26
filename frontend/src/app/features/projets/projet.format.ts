import { DEVISE } from '../../core/domain/constantes';
import { Projet, StatutProjet } from '../../core/domain/projet.model';

export const LIBELLES_STATUT: Record<StatutProjet, string> = {
  provisoire: 'Provisoire',
  confirme: 'Confirmé',
  termine: 'Terminé',
  archive: 'Archivé',
};

export const STATUTS: StatutProjet[] = ['provisoire', 'confirme', 'termine', 'archive'];

/** Noms des couleurs de PALETTE_PROJETS (docs/DESIGN.md), dans le même ordre. */
export const NOMS_COULEURS: readonly string[] = [
  'Sarcelle', 'Cobalt', 'Violet', 'Prune', 'Brique', 'Ocre', 'Vert', 'Corail', 'Ambre', 'Menthe', 'Ciel', 'Lavande',
];

const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const montant = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: DEVISE, maximumFractionDigits: 0 });

/** « 1 400 h », « 96 000 € » ou « — » quand le projet n'a pas de budget. */
export function formaterBudget(projet: Pick<Projet, 'typeBudget' | 'budget'>): string {
  if (projet.typeBudget === 'aucun') return '—';
  return projet.typeBudget === 'heures' ? `${nombre.format(projet.budget)} h` : montant.format(projet.budget);
}
