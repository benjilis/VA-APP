import { Observable, distinctUntilChanged, map } from 'rxjs';
import { Id } from '../domain/commun.model';
import { nouvelId } from '../utils/uuid';
import { CleCollection, EtatDb, MockDb } from './mock-db';

/** Logique CRUD commune des services mock, déléguée par chaque implémentation de contrat. */
export class MockCrud<T extends { id: Id }> {
  constructor(
    private readonly db: MockDb,
    private readonly cle: CleCollection,
  ) {}

  list(): Observable<T[]> {
    return this.db.appeler(() => this.lire(this.db.etat()));
  }

  get(id: Id): Observable<T | undefined> {
    return this.db.appeler(() => this.lire(this.db.etat()).find((e) => e.id === id));
  }

  watchAll(): Observable<T[]> {
    return this.db.observer().pipe(
      map((etat) => this.lire(etat)),
      distinctUntilChanged(),
      map((liste) => structuredClone(liste)),
    );
  }

  create(data: Omit<T, 'id'>): Observable<T> {
    return this.db.appeler(() => {
      const creee = { ...data, id: nouvelId() } as T;
      this.ecrire((liste) => [...liste, creee]);
      return creee;
    });
  }

  update(entity: T): Observable<T> {
    return this.db.appeler(() => {
      this.verifierExiste(entity.id);
      this.ecrire((liste) => liste.map((e) => (e.id === entity.id ? entity : e)));
      return entity;
    });
  }

  delete(id: Id): Observable<void> {
    return this.db.appeler(() => {
      this.verifierExiste(id);
      this.ecrire((liste) => liste.filter((e) => e.id !== id));
    });
  }

  private lire(etat: EtatDb): T[] {
    return etat[this.cle] as unknown as T[];
  }

  private verifierExiste(id: Id): void {
    if (!this.lire(this.db.etat()).some((e) => e.id === id)) throw new Error(`Élément inconnu : ${id}`);
  }

  private ecrire(transformer: (liste: T[]) => T[]): void {
    this.db.ecrire((etat) => ({ ...etat, [this.cle]: transformer(this.lire(etat)) }));
  }
}
