# Contrats d'interface — front Planif

Réservé à l'orchestrateur. Tous les agents respectent ces contrats à la lettre. Un changement passe par l'orchestrateur.
Références : [CAHIER_DES_CHARGES.md](../CAHIER_DES_CHARGES.md) (IDs Fxx-Cy), skill `stack-angular-planif`.

## 1. Modèles du domaine — `src/app/core/domain/`

```ts
// core/domain/commun.model.ts
export type Id = string;        // UUID v4
export type IsoDate = string;   // 'AAAA-MM-JJ'

// core/domain/referentiel.model.ts
export interface Competence { id: Id; nom: string; }
export interface Profil { id: Id; nom: string; competenceIds: Id[]; }
export interface Equipe { id: Id; nom: string; }            // référentiel fixe du jeu de démo, sans écran de gestion
export interface Lieu { id: Id; nom: string; }
export interface JourFerie { id: Id; lieuId: Id; date: IsoDate; libelle: string; }

// core/domain/personne.model.ts
export type TypePersonne = 'salarie' | 'freelance';
export interface Personne {
  id: Id; nom: string; email: string;
  profilId: Id; competenceIds: Id[];
  equipeId: Id | null; lieuId: Id | null;
  heuresParJour: number;          // 0,5 à 24
  tauxHoraire: number | null;     // en DEVISE
  type: TypePersonne;
  archive: boolean;
}

// core/domain/projet.model.ts
export type StatutProjet = 'provisoire' | 'confirme' | 'termine' | 'archive';
export type TypeBudget = 'aucun' | 'heures' | 'montant';
export interface Projet {
  id: Id; nom: string; client: string;
  couleur: string;                // une valeur de PALETTE_PROJETS
  chefDeProjetId: Id | null;
  statut: StatutProjet;
  dateDebut: IsoDate; dateFin: IsoDate;
  typeBudget: TypeBudget; budget: number;   // heures ou montant selon typeBudget, 0 si 'aucun'
  facturable: boolean; description: string;
}
export interface Phase { id: Id; projetId: Id; nom: string; dateDebut: IsoDate; dateFin: IsoDate; couleur: string; budgetHeures: number | null; }
export type StatutJalon = 'a_venir' | 'atteint' | 'manque';
export interface Jalon { id: Id; projetId: Id; nom: string; date: IsoDate; statut: StatutJalon; }
export type StatutTache = 'a_faire' | 'en_cours' | 'terminee';
export interface Tache {
  id: Id; projetId: Id; phaseId: Id | null; nom: string; personneId: Id | null;
  dateDebut: IsoDate; dateFin: IsoDate; heuresEstimees: number; statut: StatutTache;
  predecesseurIds: Id[];          // dépendances fin -> début, même projet
}
export interface Baseline {
  id: Id; projetId: Id; dateCreation: IsoDate;
  projet: { dateDebut: IsoDate; dateFin: IsoDate; heures: number };
  phases: { phaseId: Id; nom: string; dateDebut: IsoDate; dateFin: IsoDate; heures: number }[];
  taches: { tacheId: Id; nom: string; dateDebut: IsoDate; dateFin: IsoDate; heures: number }[];
}
export interface RapportHebdo { id: Id; projetId: Id; semaine: IsoDate /* lundi */; risques: string; actions: string; }

// core/domain/planning.model.ts
export type StatutAffectation = 'confirmee' | 'provisoire';
export interface Affectation {
  id: Id; personneId: Id; projetId: Id;
  phaseId: Id | null; tacheId: Id | null; libelle: string | null;
  dateDebut: IsoDate; dateFin: IsoDate;
  heuresParJour: number;          // HEURES_AFFECTATION_MIN à HEURES_AFFECTATION_MAX
  statut: StatutAffectation; note: string;
}
export type TypeConge = 'conges_payes' | 'maladie' | 'autre';
export type StatutConge = 'en_attente' | 'approuve' | 'refuse';
export interface Conge {
  id: Id; personneId: Id; type: TypeConge;
  dateDebut: IsoDate; dateFin: IsoDate;
  heuresParJour: number | null;   // null = journée entière
  statut: StatutConge; note: string; motifRefus: string | null;
}
export interface SaisieTemps { id: Id; personneId: Id; projetId: Id; affectationId: Id | null; date: IsoDate; heures: number; }

// core/domain/parametres.model.ts
export interface Parametres {
  joursOuvres: number[];          // 1 = lundi ... 7 = dimanche
  heuresParJourDefaut: number;
  tauxUtilisationCible: number;   // 1 à 100
}
```

## 2. Constantes — `src/app/core/domain/constantes.ts`

Une constante exportée par ligne de la section 4 du CDC, même nom, même valeur (ex. `export const HEURES_JOUR_DEFAUT = 7;`).
`JOURS_OUVRES = [1, 2, 3, 4, 5]`. `PALETTE_PROJETS: readonly string[]` de longueur `NB_COULEURS_PROJET` (12 couleurs choisies par le design de la vague 0, contraste AA du texte blanc ou sombre documenté).

## 3. Contrats de service — `src/app/core/services/`

```ts
// core/services/crud.service.ts
export abstract class CrudService<T extends { id: Id }> {
  /** Lecture ponctuelle (avec latence mock). */
  abstract list(): Observable<T[]>;
  abstract get(id: Id): Observable<T | undefined>;
  /** Flux vivant : émet l'état courant immédiatement puis après chaque écriture. */
  abstract watchAll(): Observable<T[]>;
  abstract create(data: Omit<T, 'id'>): Observable<T>;
  abstract update(entity: T): Observable<T>;
  abstract delete(id: Id): Observable<void>;
}
```

Une classe abstraite par entité, qui étend `CrudService<Entité>` sans rien ajouter sauf mention :
`CompetenceService`, `ProfilService`, `EquipeService`, `LieuService`, `JourFerieService`, `PersonneService`, `ProjetService`, `PhaseService`, `JalonService`, `TacheService`, `BaselineService`, `RapportHebdoService`, `AffectationService`, `CongeService`, `SaisieTempsService`.

```ts
// core/services/parametres.service.ts
export abstract class ParametresService {
  abstract get(): Observable<Parametres>;
  abstract watch(): Observable<Parametres>;
  abstract update(p: Parametres): Observable<Parametres>;
}

// core/services/donnees-demo.service.ts
export abstract class DonneesDemoService {
  /** Remplace toutes les données par le jeu initial (F02-C5). */
  abstract reinitialiser(): Observable<void>;
  /** false si localStorage indisponible : afficher le bandeau de F02. */
  abstract readonly persistanceDisponible: Signal<boolean>;
}
```

Règles : les règles métier de validation (unicité, bornes, cycles…) sont des fonctions pures dans la feature concernée, utilisées par les formulaires. Les services mock ne valident que l'existence de l'id (`update`/`delete` d'un id inconnu → erreur).

## 4. Mock — `src/app/core/mock/`

- `MockDb` : une seule base en mémoire, persistée sous `MOCK_CLE_STOCKAGE` (toutes les collections + paramètres). Contenu illisible → jeu initial. localStorage indisponible → mémoire seule + `persistanceDisponible = false`.
- Tokens : `MOCK_LATENCE_MS` (défaut `MOCK_LATENCE_MS` de la section 4, 0 dans les tests), `MOCK_ERREUR` (`InjectionToken<() => boolean>`, défaut `() => false` ; quand il renvoie true, l'appel échoue avec `new Error('MOCK_ERREUR')`).
- `seed/jeu-demo.ts` : `creerJeuDemo(aujourdhui: Date): EtatDb`. Données fictives cohérentes, relatives à la date du jour. Contraintes : F02-C3, F03-C5, F06-C3, F23-C3.
- `provideMockServices()` dans `core/mock/provide-mock-services.ts` : fournit tous les contrats avec leurs implémentations mock. C'est la seule chose qu'importe `app.config.ts`.

## 5. Transverse — `src/app/core/`

```ts
// core/notifications/notification.service.ts
@Injectable({ providedIn: 'root' })
export class NotificationService {
  succes(message: string, action?: { libelle: string; executer: () => void; dureeMs?: number }): void; // 3 s par défaut
  erreur(message?: string): void; // défaut : 'Une erreur est survenue. Réessayez.'
}

// core/utils/dates.ts  (fonctions pures)
export function parseIso(d: IsoDate): Date;
export function versIso(d: Date): IsoDate;
export function ajouterJours(d: IsoDate, n: number): IsoDate;
export function joursEntre(debut: IsoDate, fin: IsoDate): IsoDate[]; // inclusif
export function lundiDe(d: IsoDate): IsoDate;
export function formatFr(d: IsoDate): string; // 'JJ/MM/AAAA'

// core/utils/texte.ts
export function normaliser(s: string): string; // minuscules, sans accents, trim
```

## 6. Moteur de capacité — `src/app/core/capacity/` (F08, vague 1)

```ts
export interface ContexteCapacite {
  parametres: Parametres;
  joursFeries: JourFerie[];
  conges: Conge[];                 // seuls les 'approuve' réduisent la capacité
  affectations: Affectation[];
}
export type StatutCharge = 'surallocation' | 'sous_utilisation' | 'normal';
export interface CapaciteJour { date: IsoDate; capaciteBrute: number; planifieConfirme: number; planifieProvisoire: number; surallocation: boolean; }
export interface CapacitePeriode {
  personneId: Id; jours: CapaciteJour[];
  capaciteBrute: number; capaciteNette: number;
  planifieConfirme: number; planifieProvisoire: number;
  heuresConge: number;
  tauxUtilisation: number | null;  // null quand capacité 0 (affiché '—')
  statut: StatutCharge;
}
export function capaciteJour(personne: Personne, date: IsoDate, ctx: ContexteCapacite): CapaciteJour;
export function capacitePeriode(personne: Personne, debut: IsoDate, fin: IsoDate, ctx: ContexteCapacite): CapacitePeriode;
export function heuresAffectation(a: Affectation, personne: Personne, ctx: ContexteCapacite): number; // total sur la période de l'affectation

// core/capacity/budget.ts (F05-C4, F21) — seules les affectations 'confirmee' comptent
export function heuresPlanifieesProjet(projetId: Id, personnes: Personne[], ctx: ContexteCapacite): number;
export function montantPlanifieProjet(projetId: Id, personnes: Personne[], ctx: ContexteCapacite): number; // Σ heures × tauxHoraire (null → 0)
export function pourcentageBudgetPlanifie(projet: Projet, personnes: Personne[], ctx: ContexteCapacite): number | null; // entier arrondi ; null si typeBudget 'aucun' ou budget 0
```
Fichiers : `core/capacity/capacite.ts` (capaciteJour, capacitePeriode, heuresAffectation, types) et `core/capacity/budget.ts`, réexportés par `core/capacity/index.ts`. Les composants importent depuis `core/capacity` (index).

## 6 bis. Précisions tranchées en vague 0 (s'imposent à tous)

- **Chemins** : tokens dans `core/mock/mock-tokens.ts` (`MOCK_LATENCE_MS` token d'injection, distinct de la constante du même nom dans `constantes.ts` ; `MOCK_ERREUR`). Contrats en kebab-case : `core/services/{crud,competence,profil,equipe,lieu,jour-ferie,personne,projet,phase,jalon,tache,baseline,rapport-hebdo,affectation,conge,saisie-temps,parametres,donnees-demo}.service.ts`.
- **`EtatDb`** (exporté par `core/mock/mock-db.ts`) : `{ competences, profils, equipes, lieux, joursFeries, personnes, projets, phases, jalons, taches, baselines, rapportsHebdo, affectations, conges, saisiesTemps }` (tableaux) + `parametres: Parametres`.
- **Vocabulaire** : congé « confirmé » du CDC = `approuve`, « provisoire » / « en attente » = `en_attente`.
- **Notifications** : `NotificationService` s'appuie sur `MatSnackBar`.
- **Confirmation** : composant partagé `shared/ui/confirmation-dialog.ts` (MatDialog) avec un message et deux boutons « Annuler » et « Confirmer » (libellé du bouton de confirmation paramétrable, « Confirmer » par défaut). Fonction utilitaire `confirmer(dialog, message, libelle?) : Observable<boolean>`.
- **Bandeau de persistance** : affiché dans le shell quand `persistanceDisponible()` est false, avec le texte exact de F02.
- **Dates** : `parseIso` / `versIso` en heure locale (pas UTC) ; `joursEntre(debut, fin)` renvoie `[]` si `debut > fin`.
- **Navigation** : les liens de la barre latérale sont des `<a>` dans un élément `<nav>`, libellé dans le texte du lien ; `aria-current="page"` sur le lien actif.
- **Jeu de démo** : lieux « France » (fériés FR) et au moins un second lieu ; équipes libres mais cohérentes avec les profils (ex. « Produit », « Delivery »). Semaine de référence pour surallocation / sous-utilisation : lundi à vendredi de la semaine de `aujourdhui`.

## 6 ter. Planning (vague 2)

Tout le planning vit sous `features/planning/`. `PlanningPage` (`planning.ts`) charge les données (via `watchAll()`), gère la période, la vue et les filtres, et passe tout à la grille.

```ts
// features/planning/planning.model.ts (créé par le duo Grille, lu par tous)
export type VuePlanning = 'semaine' | 'mois';
export interface DonneesPlanning {
  personnes: Personne[]; projets: Projet[]; profils: Profil[]; competences: Competence[];
  affectations: Affectation[]; conges: Conge[]; joursFeries: JourFerie[]; parametres: Parametres;
}
export interface CelluleCible { personneId: Id; date: IsoDate; }

// features/planning/grille/planning-grille.ts — composant présentation (duo Grille)
@Component({ selector: 'app-planning-grille' })
export class PlanningGrille {
  donnees = input.required<DonneesPlanning>();
  jours = input.required<IsoDate[]>();            // colonnes visibles
  afficherProvisoires = input<boolean>(true);
  selection = input<Id[]>([]);                     // ids d'affectations sélectionnées (F11)
  celluleClic = output<CelluleCible>();            // clic sur une cellule vide (F09-C1)
  affectationClic = output<{ affectation: Affectation; ctrl: boolean }>(); // clic sur un bloc (F09-C4, F11-C3)
  confirmerProvisoire = output<Affectation>();     // menu contextuel « Confirmer » (F10-C2)
  ajouterConge = output<CelluleCible>();           // menu contextuel cellule « Ajouter un congé » (F17-C5, vague 3)
  deplacement = output<{ affectation: Affectation; jours: number; personneId: Id | null }>(); // glisser-déposer (F11, branché en 2b)
  redimensionnement = output<{ affectation: Affectation; nouvelleFin: IsoDate }>();          // poignée (F11-C4, branché en 2b)
}

// features/planning/affectation/affectation-formulaire.ts — dialogue (duo Affectation)
export interface DonneesFormulaireAffectation {
  affectation: Affectation | null;                 // null = création
  personneId?: Id; date?: IsoDate; projetId?: Id;  // préremplissage
}
export type ResultatFormulaireAffectation =
  | { action: 'enregistree'; affectation: Affectation }
  | { action: 'supprimee'; id: Id }
  | undefined;                                     // annulé
// Classe AffectationFormulaire, ouverte par MatDialog.open(AffectationFormulaire, { data }).
// Le dialogue fait lui-même create/update/delete via AffectationService et la notification de F09-C5.
```

Fonctions pures du duo Déplacement/Filtres (vague 2, 3ᵉ duo) : `features/planning/deplacement/deplacement.ts` (`decalerAffectation(a, jours, personneId?)`, `redimensionner(a, nouvelleFin)`) et `features/planning/filtres/` (critères, `filtrerPlanning`, lecture/écriture des paramètres d'URL).

## 7. Routes (créées en vague 0)

`/login`, `/planning`, `/projets`, `/projets/:id` (onglets enfants `plan`, `taches`, `budget`, `baseline`, `rapport`), `/personnes`, `/conges`, `/temps`, `/rapports`, `/parametres` (onglets `general`, `lieux`, `profils`, `donnees`). Chaque page et chaque onglet a son composant dans son propre fichier, créé vide en vague 0, pour que les duos suivants travaillent sur des fichiers distincts.

## 8. Lot 2 (CDC v0.2) — socle posé par l'orchestrateur

### Droits (F24) — `core/auth/droits.ts` et `core/auth/droits.service.ts`
- Fonctions pures : `rolePrincipal(user)`, `peut(user, action, { projet?, moi? })`, `estChefDe(projet, moi)`, `ficheDe(user, personnes)`, `peutSaisirPour(user, moi, personneId)`, `LIBELLE_ROLE`.
- Actions : `voir_montants`, `modifier_projet`, `creer_projet`, `saisir_pour_autrui`, `approuver_conges`, `gerer_referentiels`, `acceder_parametres`, `gerer_modeles`, `creer_affectation`, `voir_donnees_equipe` (matrice H8 du CDC) ; `devientChefALaCreation(user)`. Aucun littéral de rôle hors de `core/auth/`.
- `DroitsService` (providedIn root) : signals `role`, `libelleRole`, `moi`, `voirMontants`, `creerProjet`, `approuverConges`, `gererReferentiels`, `accederParametres`, `gererModeles` ; méthodes `peut(action, projet?)`, `modifierProjet(projet)`, `saisirPour(personneId)`. **Les composants n'écrivent aucune règle d'accès eux-mêmes : ils passent par DroitsService.**
- Comptes simulés (`core/auth/mock-users.ts`, ordre stable) : [0] Alice Admin (Admin, ProjectManager), [1] Bob Membre (Member), [2] Camille Lefèvre (ProjectManager, cheffe des projets p2, p3 et p5 du jeu de démo). En test : `TestBed.inject(AuthService).login(MOCK_USERS[i].objectId)` avec `MockEntraIdAuthService` fourni pour `AuthService`.

### Modèles de projet (F29) — `core/domain/modele.model.ts`, `core/services/modele.service.ts`
- `ModeleProjet { id, nom, description, dureeJours, phases: ModelePhase[], jalons: ModeleJalon[], taches: ModeleTache[] }` : uniquement des décalages et durées en jours calendaires (voir le fichier).
- `ModeleService extends CrudService<ModeleProjet>`, mock fourni par `provideMockServices()`, collection `modeles` dans `EtatDb` (vide dans le jeu de démo : le duo F29 y ajoutera les 2 modèles exigés par F29-C5).

### Routes ajoutées
- `/projets/:id/gantt` → `features/projets/fiche/onglets/gantt/projet-gantt.ts` (`ProjetGantt`), onglet « Gantt » entre « Tâches » et « Budget ».
- `/modeles` → `features/modeles/modeles.ts` (`ModelesPage`).
