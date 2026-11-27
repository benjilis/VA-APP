import { Id, IsoDate } from '../../../../../core/domain/commun.model';
import { Tache } from '../../../../../core/domain/projet.model';
import { ajouterJours, parseIso } from '../../../../../core/utils/dates';

const MS_PAR_JOUR = 86_400_000;

export function messageCascade(n: number): string {
  return `Décaler ${n} tâche(s) dépendante(s) pour respecter les dépendances ?`;
}

function ecartJours(de: IsoDate, a: IsoDate): number {
  return Math.round((parseIso(a).getTime() - parseIso(de).getTime()) / MS_PAR_JOUR);
}

/** Tâches qui dépendent, directement ou non, de `racine` (hors `racine`), par ordre de découverte. */
function descendants(racine: Id, taches: Tache[]): Id[] {
  const trouves: Id[] = [];
  const vus = new Set<Id>([racine]);
  const file = [racine];
  while (file.length > 0) {
    const courant = file.shift()!;
    for (const t of taches) {
      if (!vus.has(t.id) && t.predecesseurIds.includes(courant)) {
        vus.add(t.id);
        trouves.push(t.id);
        file.push(t.id);
      }
    }
  }
  return trouves;
}

/** Ordre de traitement : prédécesseurs avant successeurs ; les tâches en cycle suivent, une fois chacune. */
function ordreTraitement(ids: Id[], courantes: Map<Id, Tache>): Id[] {
  const concernes = new Set(ids);
  const attente = new Map(
    ids.map((id) => [id, new Set(courantes.get(id)!.predecesseurIds.filter((p) => concernes.has(p) && p !== id))]),
  );
  const ordre: Id[] = [];
  let progres = true;
  while (progres) {
    progres = false;
    for (const id of ids) {
      if (ordre.includes(id) || attente.get(id)!.size > 0) continue;
      ordre.push(id);
      attente.forEach((a) => a.delete(id));
      progres = true;
    }
  }
  return [...ordre, ...ids.filter((id) => !ordre.includes(id))];
}

/**
 * Tâches à décaler (copies, seules les dates changent) quand la fin de `tacheModifiee` est retardée.
 * Un successeur en conflit (début <= fin de son prédécesseur) commence le lendemain, durée calendaire conservée.
 */
export function planCascade(tacheModifiee: Tache, avant: Tache, taches: Tache[]): Tache[] {
  if (tacheModifiee.dateFin <= avant.dateFin) return [];

  const courantes = new Map(taches.map((t) => [t.id, t]));
  courantes.set(tacheModifiee.id, tacheModifiee);
  const concernes = descendants(tacheModifiee.id, [...courantes.values()]);
  const deplacees = new Map<Id, Tache>();

  for (const id of ordreTraitement(concernes, courantes)) {
    const tache = courantes.get(id)!;
    const finsPredecesseurs = tache.predecesseurIds.filter((p) => courantes.has(p)).map((p) => courantes.get(p)!.dateFin);
    const finMax = finsPredecesseurs.reduce((max, f) => (f > max ? f : max));
    if (tache.dateDebut > finMax) continue;

    const nouveauDebut = ajouterJours(finMax, 1);
    const decalage = ecartJours(tache.dateDebut, nouveauDebut);
    const copie = { ...tache, dateDebut: nouveauDebut, dateFin: ajouterJours(tache.dateFin, decalage) };
    courantes.set(id, copie);
    deplacees.set(id, copie);
  }
  return [...deplacees.values()];
}
