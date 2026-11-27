import { IsoDate } from '../../core/domain/commun.model';
import { MODELE_NOM_MAX } from '../../core/domain/constantes';
import { ModeleJalon, ModelePhase, ModeleProjet, ModeleTache } from '../../core/domain/modele.model';
import { Jalon, Phase, Projet, Tache } from '../../core/domain/projet.model';
import { ajouterJours, joursEntre } from '../../core/utils/dates';
import { normaliser } from '../../core/utils/texte';

/** Structure d'un projet créé à partir d'un modèle, avec les clés locales du modèle (F29-C3). */
export interface ProjetGenere {
  dateFin: IsoDate;
  phases: (Omit<Phase, 'id' | 'projetId'> & { cle: string })[];
  jalons: Omit<Jalon, 'id' | 'projetId'>[];
  taches: {
    cle: string;
    phaseCle: string | null;
    predecesseurCles: string[];
    nom: string;
    personneId: null;
    dateDebut: IsoDate;
    dateFin: IsoDate;
    heuresEstimees: number;
    statut: 'a_faire';
  }[];
}

/** Nombre de jours calendaires, bornes incluses (au moins 1). */
const duree = (debut: IsoDate, fin: IsoDate): number => Math.max(1, joursEntre(debut, fin).length);

/** Jours calendaires écoulés depuis `origine` (0 = même jour). */
const decalage = (origine: IsoDate, date: IsoDate): number => Math.max(0, joursEntre(origine, date).length - 1);

/** Construit un modèle à partir de la structure d'un projet : décalages et durées, sans date ni personne (F29-C2). */
export function modeleDepuisProjet(
  projet: Projet, phases: Phase[], jalons: Jalon[], taches: Tache[], nom: string, description: string,
): Omit<ModeleProjet, 'id'> {
  const debut = projet.dateDebut;
  const clePhase = new Map(phases.map((p, i) => [p.id, `ph${i + 1}`]));
  const cleTache = new Map(taches.map((t, i) => [t.id, `t${i + 1}`]));
  return {
    nom,
    description,
    dureeJours: duree(debut, projet.dateFin),
    phases: phases.map((p): ModelePhase => ({
      cle: clePhase.get(p.id)!, nom: p.nom, couleur: p.couleur, budgetHeures: p.budgetHeures,
      decalageJours: decalage(debut, p.dateDebut), dureeJours: duree(p.dateDebut, p.dateFin),
    })),
    jalons: jalons.map((j): ModeleJalon => ({ nom: j.nom, decalageJours: decalage(debut, j.date) })),
    taches: taches.map((t): ModeleTache => ({
      cle: cleTache.get(t.id)!, nom: t.nom, phaseCle: (t.phaseId && clePhase.get(t.phaseId)) || null,
      decalageJours: decalage(debut, t.dateDebut), dureeJours: duree(t.dateDebut, t.dateFin),
      heuresEstimees: t.heuresEstimees,
      predecesseurCles: t.predecesseurIds.map((id) => cleTache.get(id)).filter((c): c is string => !!c),
    })),
  };
}

/** Calcule les dates d'un projet démarrant à `dateDebut` d'après le modèle (F29-C3). */
export function projetDepuisModele(modele: ModeleProjet, dateDebut: IsoDate): ProjetGenere {
  const fin = (decalageJours: number, dureeJours: number): IsoDate => ajouterJours(dateDebut, decalageJours + dureeJours - 1);
  return {
    dateFin: fin(0, modele.dureeJours),
    phases: modele.phases.map((p) => ({
      cle: p.cle, nom: p.nom, couleur: p.couleur, budgetHeures: p.budgetHeures,
      dateDebut: ajouterJours(dateDebut, p.decalageJours), dateFin: fin(p.decalageJours, p.dureeJours),
    })),
    jalons: modele.jalons.map((j) => ({ nom: j.nom, date: ajouterJours(dateDebut, j.decalageJours), statut: 'a_venir' })),
    taches: modele.taches.map((t) => ({
      cle: t.cle, phaseCle: t.phaseCle, predecesseurCles: [...t.predecesseurCles], nom: t.nom, personneId: null,
      dateDebut: ajouterJours(dateDebut, t.decalageJours), dateFin: fin(t.decalageJours, t.dureeJours),
      heuresEstimees: t.heuresEstimees, statut: 'a_faire',
    })),
  };
}

/** Un autre modèle porte déjà ce nom (casse, accents et espaces de bord ignorés). */
export function nomModeleEnDouble(nom: string, modeles: ModeleProjet[], idExclu?: string): boolean {
  const n = normaliser(nom);
  return modeles.some((m) => m.id !== idExclu && normaliser(m.nom) === n);
}

export function nomModeleValide(nom: string): boolean {
  const t = nom.trim();
  return t.length > 0 && t.length <= MODELE_NOM_MAX;
}
