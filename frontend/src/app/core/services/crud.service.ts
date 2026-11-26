import { Observable } from 'rxjs';
import { Id } from '../domain/commun.model';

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
