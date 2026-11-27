import { Injectable, inject, signal } from '@angular/core';
import { BehaviorSubject, Observable, defer, map, throwError, timer } from 'rxjs';
import { MOCK_CLE_STOCKAGE } from '../domain/constantes';
import { Parametres } from '../domain/parametres.model';
import { Personne } from '../domain/personne.model';
import { Affectation, Conge, SaisieTemps } from '../domain/planning.model';
import { Baseline, Jalon, Phase, Projet, RapportHebdo, Tache } from '../domain/projet.model';
import { Competence, Equipe, JourFerie, Lieu, Profil } from '../domain/referentiel.model';
import { ModeleProjet } from '../domain/modele.model';
import { MOCK_ERREUR, MOCK_LATENCE_MS } from './mock-tokens';
import { creerJeuDemo } from './seed/jeu-demo';

/** Contenu complet de la base mock : une collection par entité + les paramètres. */
export interface EtatDb {
  competences: Competence[];
  profils: Profil[];
  equipes: Equipe[];
  lieux: Lieu[];
  joursFeries: JourFerie[];
  personnes: Personne[];
  projets: Projet[];
  phases: Phase[];
  jalons: Jalon[];
  taches: Tache[];
  baselines: Baseline[];
  rapportsHebdo: RapportHebdo[];
  affectations: Affectation[];
  conges: Conge[];
  saisiesTemps: SaisieTemps[];
  modeles: ModeleProjet[];
  parametres: Parametres;
}

export type CleCollection = Exclude<keyof EtatDb, 'parametres'>;

const CLES_COLLECTIONS: CleCollection[] = [
  'competences', 'profils', 'equipes', 'lieux', 'joursFeries', 'personnes', 'projets', 'phases',
  'jalons', 'taches', 'baselines', 'rapportsHebdo', 'affectations', 'conges', 'saisiesTemps', 'modeles',
];

function estEtatValide(valeur: unknown): valeur is EtatDb {
  if (typeof valeur !== 'object' || valeur === null) return false;
  const etat = valeur as Record<string, unknown>;
  const parametres = etat['parametres'] as Record<string, unknown> | null | undefined;
  return (
    CLES_COLLECTIONS.every((cle) => Array.isArray(etat[cle])) &&
    typeof parametres === 'object' &&
    parametres !== null &&
    Array.isArray(parametres['joursOuvres'])
  );
}

/**
 * Base en mémoire unique, persistée en localStorage sous MOCK_CLE_STOCKAGE.
 * localStorage indisponible : les données restent en mémoire et `persistanceDisponible` passe à false.
 */
@Injectable()
export class MockDb {
  private readonly latenceMs = inject(MOCK_LATENCE_MS);
  private readonly erreurActive = inject(MOCK_ERREUR);

  readonly persistanceDisponible = signal(true);

  private readonly etat$ = new BehaviorSubject<EtatDb>(this.charger());

  etat(): EtatDb {
    return this.etat$.value;
  }

  observer(): Observable<EtatDb> {
    return this.etat$.asObservable();
  }

  /** Exécute `operation` après la latence simulée, ou échoue si le mode erreur est actif. Renvoie une copie. */
  appeler<T>(operation: () => T): Observable<T> {
    return defer(() =>
      this.erreurActive()
        ? throwError(() => new Error('MOCK_ERREUR'))
        : timer(this.latenceMs).pipe(map(() => structuredClone(operation()))),
    );
  }

  /** Remplace l'état par `fabrique(état courant)` puis le persiste. */
  ecrire(fabrique: (etat: EtatDb) => EtatDb): void {
    const suivant = fabrique(this.etat$.value);
    this.etat$.next(suivant);
    this.persister(suivant);
  }

  reinitialiser(): void {
    this.ecrire(() => creerJeuDemo(new Date()));
  }

  private charger(): EtatDb {
    try {
      const brut = localStorage.getItem(MOCK_CLE_STOCKAGE);
      if (brut !== null) {
        const lu: unknown = JSON.parse(brut);
        // Migration lot 2 : un état enregistré avant F29 n'a pas de collection « modeles ».
        if (typeof lu === 'object' && lu !== null && !Array.isArray((lu as Record<string, unknown>)['modeles'])) {
          (lu as Record<string, unknown>)['modeles'] = [];
        }
        if (estEtatValide(lu)) return lu;
      }
    } catch (erreur) {
      // JSON illisible : jeu initial. Autre erreur : stockage indisponible.
      if (!(erreur instanceof SyntaxError)) this.persistanceDisponible.set(false);
    }
    // Le jeu initial est persisté immédiatement : sinon chaque rechargement régénérerait
    // de nouveaux identifiants et casserait les liens directs (ex. /projets/<id>).
    const jeu = creerJeuDemo(new Date());
    if (this.persistanceDisponible()) this.persister(jeu);
    return jeu;
  }

  private persister(etat: EtatDb): void {
    try {
      localStorage.setItem(MOCK_CLE_STOCKAGE, JSON.stringify(etat));
    } catch {
      this.persistanceDisponible.set(false);
    }
  }
}
