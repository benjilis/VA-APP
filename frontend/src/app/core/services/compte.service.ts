import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';
import { Compte, ModificationCompte, NouveauCompte } from '../domain/compte.model';

/**
 * Contrat de gestion des comptes (admin). Fourni uniquement en mode api :
 * en mode mocks, les écrans qui l'injectent ne sont pas atteignables.
 */
export abstract class CompteService {
  /** Flux vivant : la liste est relue après chaque écriture. */
  abstract watchAll(): Observable<Compte[]>;
  abstract create(donnees: NouveauCompte): Observable<Compte>;
  abstract update(id: Id, donnees: ModificationCompte): Observable<Compte>;
  /** Définit un mot de passe provisoire : le compte devra le changer à la prochaine connexion. */
  abstract reinitialiser(id: Id, nouveau: string): Observable<unknown>;
}
